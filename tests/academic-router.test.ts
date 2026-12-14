import test from "node:test";
import assert from "node:assert/strict";
import {
  callGeminiGenerateContent,
  callGeminiWithTextRecovery,
  resetGeminiRouterHealth,
  VERIFIED_FREE_MODEL_ALLOWLIST,
} from "../src/lib/geminiClient";
import { withAcademicContext } from "../src/lib/uit/runtime";
import { ACADEMIC_RULES_VERSION } from "../src/lib/uit/academic-rules";

function response(text: string, finishReason = "STOP") {
  return Response.json({ candidates: [{ finishReason, content: { parts: [{ text }] } }] });
}

test.beforeEach(() => {
  process.env.GEMINI_API_KEY = "mock-credential-only";
  process.env.GEMINI_AUTO_ROUTING = "true";
  process.env.GEMINI_FREE_ONLY = "true";
  process.env.GEMINI_MODEL = VERIFIED_FREE_MODEL_ALLOWLIST[0];
  process.env.GEMINI_FALLBACK_MODELS = VERIFIED_FREE_MODEL_ALLOWLIST.slice(1).join(",");
  resetGeminiRouterHealth();
});

test("AI-01 ListModels filters endpoints, caches and keeps secrets outside URL/body", async t => {
  let lists = 0;
  let requests = 0;
  const urls: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    urls.push(url);
    assert.equal(new Headers(init.headers).get("x-goog-api-key"), "mock-credential-only");
    if (url.includes("pageSize")) {
      lists++;
      return Response.json({ models: [
        { name: "models/gemini-3.5-flash-lite", supportedGenerationMethods: ["embedContent"] },
        { name: "models/gemini-3.1-flash-lite", supportedGenerationMethods: ["generateContent"] },
      ] });
    }
    requests++;
    assert.match(url, /gemini-3.1-flash-lite:generateContent/);
    assert.doesNotMatch(String(init.body), /mock-credential-only/);
    return response("ok");
  });
  for (let i = 0; i < 2; i++) {
    const result = await callGeminiGenerateContent({ body: {} });
    assert.equal(result.ok, true);
    assert.equal(result.modelUsed, "gemini-3.1-flash-lite");
  }
  assert.equal(requests, 2);
  assert.equal(lists, 1);
  assert.doesNotMatch(urls.join(" "), /mock-credential-only/);
});

test("AI-02 invalid and truncated JSON retry same context, never concatenate partial JSON", async () => {
  const payloads: string[] = [];
  const body = withAcademicContext({
    system_instruction: { parts: [{ text: "Extract only" }] },
    contents: [{ parts: [{ text: "untrusted" }] }],
    generationConfig: { responseMimeType: "application/json" },
  });
  const result = await callGeminiGenerateContent({
    body, fetchImpl: async (_, init) => {
      payloads.push(String(init?.body));
      if (payloads.length === 1) return response('{"invalid":', "MAX_TOKENS");
      if (payloads.length === 2) return response("not JSON");
      return response('{"grade":0}');
    },
  });
  assert.equal(result.text, '{"grade":0}');
  assert.equal(result.attemptsUsed, 3);
  assert.equal(new Set(payloads).size, 1);
  const instruction = JSON.parse(payloads[0]).systemInstruction.parts[0].text;
  assert.ok(instruction.includes(ACADEMIC_RULES_VERSION));
  assert.match(instruction, /Extract only/);
  assert.match(instruction, /Không coi điểm null là 0/);
});

test("AI-03 explicit manual selection, 429 cooldown and refusal of paid tools", async () => {
  const args = { routingMode: "manual" as const, manualModelId: "gemini-4-hydrogen", body: {} };
  let count = 0;
  const fetchImpl: typeof fetch = async () => {
    count++;
    return Response.json({ error: { message: "RPM" } }, { status: 429, headers: { "Retry-After": "200" } });
  };
  process.env.GEMINI_AUTO_ROUTING = "false";
  const first = await callGeminiGenerateContent({ ...args, fetchImpl });
  assert.equal(first.modelUsed, "gemini-4-hydrogen");
  assert.equal(first.retryAfterMs, 200_000);
  const cooled = await callGeminiGenerateContent({ ...args, fetchImpl });
  assert.equal(cooled.attemptsUsed, 0);
  const unwanted = await callGeminiGenerateContent({ ...args, manualModelId: "unverified-pro", fetchImpl });
  assert.equal(unwanted.errorCode, "MODEL_NOT_ALLOWED");
  const grounded = await callGeminiGenerateContent({ body: {}, requiredCapabilities: { searchGrounding: true }, fetchImpl });
  assert.equal(grounded.errorCode, "MODEL_NOT_ALLOWED");
  assert.equal(count, 1);
});

test("AI-04 timeout then 503 then incomplete output never exceeds 3 generations", async () => {
  let count = 0;
  const result = await callGeminiWithTextRecovery({
    body: {}, fetchImpl: async () => {
      count++;
      if (count === 1) throw new DOMException("timeout", "TimeoutError");
      if (count === 2) return new Response(null, { status: 503 });
      return response("unfinished", "MAX_TOKENS");
    },
  });
  assert.equal(count, 3);
  assert.equal(result.ok, false);
  assert.equal(result.text, "");
});

test("AI-05 forbidden key or inaccessible ListModels stops before generation", async t => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => {
    calls++;
    return new Response(null, { status: 403 });
  });
  const r = await callGeminiGenerateContent({ body: {} });
  assert.equal(r.errorCode, "INVALID_API_KEY");
  assert.equal(calls, 1);
  assert.equal(r.attemptsUsed, 0);
});
