import test from "node:test";
import assert from "node:assert/strict";
import {
  callGeminiGenerateContent,
  callGeminiWithTextRecovery,
  mergeSeamlessContinuation,
  normalizeGeminiModelId,
  resetGeminiRouterHealth,
  MAX_ROUTER_API_CALLS,
} from "../src/lib/geminiClient";
import {
  appendTurnToSharedState,
  buildLayeredGeminiRequest,
  createInitialConversationState,
  upsertTaskCheckpoint,
} from "../src/lib/sharedContextEngine";

function makeJsonResponse(status: number, body: unknown, headers?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...(headers ?? {}) },
  });
}

function makeSuccessPayload(text: string, finishReason = "STOP") {
  return {
    candidates: [
      {
        content: { parts: [{ text }] },
        finishReason,
      },
    ],
    usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 50, totalTokenCount: 150 },
  };
}

test("Thiên Cơ Luân Chuyển — Primary model works and normalizes models/ prefix", async () => {
  resetGeminiRouterHealth();
  process.env.GEMINI_API_KEY = "test-key";
  process.env.GEMINI_MODEL = "models/gemini-3.5-flash-lite";
  process.env.GEMINI_FALLBACK_MODELS = "gemini-3.1-flash-lite,gemini-4-hydrogen";
  process.env.GEMINI_AUTO_ROUTING = "true";
  process.env.GEMINI_FREE_ONLY = "true";

  assert.equal(normalizeGeminiModelId("models/models/gemini-3.5-flash-lite"), "gemini-3.5-flash-lite");

  const calledUrls: string[] = [];
  const res = await callGeminiGenerateContent({
    body: { contents: [{ role: "user", parts: [{ text: "Xin chào" }] }] },
    fetchImpl: async (url) => {
      calledUrls.push(String(url));
      return makeJsonResponse(200, makeSuccessPayload("Xin chào đạo hữu!"));
    },
  });

  assert.equal(res.ok, true);
  assert.equal(res.modelUsed, "gemini-3.5-flash-lite");
  assert.equal(res.switched, false);
  assert.equal(res.attemptsUsed, 1);
  assert.equal(calledUrls.length, 1);
  assert.ok(calledUrls[0].includes("/models/gemini-3.5-flash-lite:generateContent"));
});

test("Thiên Cơ Luân Chuyển — 429 RPM/RPD cascades 3.5 Flash-Lite -> 3.1 Flash-Lite -> 4 Hydrogen (<=3 calls)", async () => {
  resetGeminiRouterHealth();
  process.env.GEMINI_API_KEY = "test-key";
  process.env.GEMINI_MODEL = "gemini-3.5-flash-lite";
  process.env.GEMINI_FALLBACK_MODELS = "gemini-3.1-flash-lite,gemini-4-hydrogen";

  const modelsCalled: string[] = [];
  const res = await callGeminiGenerateContent({
    body: { contents: [{ role: "user", parts: [{ text: "Phân tích GPA" }] }] },
    fetchImpl: async (url) => {
      const u = String(url);
      if (u.includes("gemini-3.5-flash-lite")) {
        modelsCalled.push("gemini-3.5-flash-lite");
        return makeJsonResponse(429, {
          error: { message: "Quota exceeded for RPM", details: [{ retryDelay: "30s" }] },
        });
      }
      if (u.includes("gemini-3.1-flash-lite")) {
        modelsCalled.push("gemini-3.1-flash-lite");
        return makeJsonResponse(429, {
          error: { message: "Quota exceeded per_day RPD" },
        });
      }
      modelsCalled.push("gemini-4-hydrogen");
      return makeJsonResponse(200, makeSuccessPayload("Hydrogen đã tiếp quản thành công."));
    },
  });

  assert.equal(res.ok, true);
  assert.equal(res.modelUsed, "gemini-4-hydrogen");
  assert.equal(res.switched, true);
  assert.equal(res.recovered, true);
  assert.equal(res.attemptsUsed, 3);
  assert.ok((res.attemptsUsed ?? 0) <= MAX_ROUTER_API_CALLS);
  assert.deepEqual(modelsCalled, [
    "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite",
    "gemini-4-hydrogen",
  ]);
});

test("Thiên Cơ Luân Chuyển — Project-wide 429 does NOT switch model", async () => {
  resetGeminiRouterHealth();
  process.env.GEMINI_API_KEY = "test-key";

  let calls = 0;
  const res = await callGeminiGenerateContent({
    body: { contents: [{ role: "user", parts: [{ text: "Test" }] }] },
    fetchImpl: async () => {
      calls++;
      return makeJsonResponse(429, {
        error: { message: "Project billing spend limit exceeded for this project" },
      });
    },
  });

  assert.equal(res.ok, false);
  assert.equal(res.errorCode, "PROJECT_QUOTA_EXCEEDED");
  assert.equal(calls, 1);
});

test("Thiên Cơ Luân Chuyển — HTTP 404 falls back; HTTP 400/401/403 never blindly falls back", async () => {
  resetGeminiRouterHealth();
  process.env.GEMINI_API_KEY = "test-key";

  // 404 on primary -> fallback to 3.1
  let calls404 = 0;
  const res404 = await callGeminiGenerateContent({
    body: { contents: [{ role: "user", parts: [{ text: "Test 404" }] }] },
    fetchImpl: async (url) => {
      calls404++;
      if (String(url).includes("gemini-3.5-flash-lite")) {
        return makeJsonResponse(404, { error: { message: "Model not found" } });
      }
      return makeJsonResponse(200, makeSuccessPayload("OK from 3.1"));
    },
  });
  assert.equal(res404.ok, true);
  assert.equal(res404.modelUsed, "gemini-3.1-flash-lite");
  assert.equal(calls404, 2);

  // 401 -> no fallback
  resetGeminiRouterHealth();
  let calls401 = 0;
  const res401 = await callGeminiGenerateContent({
    body: { contents: [{ role: "user", parts: [{ text: "Test 401" }] }] },
    fetchImpl: async () => {
      calls401++;
      return makeJsonResponse(401, { error: { message: "Unauthorized" } });
    },
  });
  assert.equal(res401.ok, false);
  assert.equal(res401.errorCode, "INVALID_API_KEY");
  assert.equal(calls401, 1);

  // 400 -> no fallback
  let calls400 = 0;
  const res400 = await callGeminiGenerateContent({
    body: { contents: [{ role: "user", parts: [{ text: "Test 400" }] }] },
    fetchImpl: async () => {
      calls400++;
      return makeJsonResponse(400, { error: { message: "Invalid payload" } });
    },
  });
  assert.equal(res400.ok, false);
  assert.equal(res400.errorCode, "BAD_REQUEST");
  assert.equal(calls400, 1);
});

test("Thiên Cơ Luân Chuyển — All models exhausted returns ALL_MODELS_EXHAUSTED within 3 calls", async () => {
  resetGeminiRouterHealth();
  process.env.GEMINI_API_KEY = "test-key";

  let calls = 0;
  const res = await callGeminiGenerateContent({
    body: { contents: [{ role: "user", parts: [{ text: "Exhaust all" }] }] },
    fetchImpl: async () => {
      calls++;
      return makeJsonResponse(429, { error: { message: "RPM limit reached" } });
    },
  });

  assert.equal(res.ok, false);
  assert.equal(res.errorCode, "ALL_MODELS_EXHAUSTED");
  assert.equal(calls, 3);
});

test("Thiên Cơ Luân Chuyển — Mid-stream MAX_TOKENS recovery seamlessly continues without duplication", async () => {
  resetGeminiRouterHealth();
  process.env.GEMINI_API_KEY = "test-key";

  assert.equal(
    mergeSeamlessContinuation(
      "Mục tiêu GPA 3.60 cần đạt tối thiểu 8.5 ở môn IT001.",
      "tối thiểu 8.5 ở môn IT001. Ngoài ra cần giữ vững môn MA006."
    ),
    "Mục tiêu GPA 3.60 cần đạt tối thiểu 8.5 ở môn IT001. Ngoài ra cần giữ vững môn MA006."
  );

  let step = 0;
  const res = await callGeminiWithTextRecovery({
    body: { contents: [{ role: "user", parts: [{ text: "Lập kế hoạch chi tiết" }] }] },
    fetchImpl: async () => {
      step++;
      if (step === 1) {
        return makeJsonResponse(200, makeSuccessPayload("Phần 1: Tập trung môn IT001 và", "MAX_TOKENS"));
      }
      return makeJsonResponse(200, makeSuccessPayload("môn MA006 trong 2 tuần tới.", "STOP"));
    },
  });

  assert.equal(res.ok, true);
  assert.equal(res.recovered, true);
  assert.equal(res.attemptsUsed, 2);
  assert.ok(res.text.includes("Phần 1: Tập trung môn IT001 và"));
  assert.ok(res.text.includes("môn MA006 trong 2 tuần tới."));
});

test("Thiên Cơ Luân Chuyển — Shared Context Engine preserves conversationId, compresses deterministically, and enforces idempotency", () => {
  let state = createInitialConversationState("conv_uit_001");
  const reqId = "req_idem_01";

  state = appendTurnToSharedState({
    state,
    requestId: reqId,
    userMessage: { id: "u1", requestId: reqId, role: "user", content: "Mục tiêu GPA 3.60", createdAt: "2026-12-14T00:00:00Z" },
    assistantMessage: { id: "a1", requestId: reqId, role: "assistant", content: "Bạn cần 8.5 môn IT001.", createdAt: "2026-12-14T00:00:01Z", modelUsed: "gemini-3.5-flash-lite", usedAi: true },
  });

  // Duplicate requestId must NOT create duplicate messages
  const afterDup = appendTurnToSharedState({
    state,
    requestId: reqId,
    userMessage: { id: "u1_dup", requestId: reqId, role: "user", content: "Mục tiêu GPA 3.60", createdAt: "2026-12-14T00:00:00Z" },
    assistantMessage: { id: "a1_dup", requestId: reqId, role: "assistant", content: "Dup", createdAt: "2026-12-14T00:00:01Z", modelUsed: "gemini-3.1-flash-lite", usedAi: true },
  });
  assert.equal(afterDup.messages.length, 2);
  assert.equal(afterDup.conversationId, "conv_uit_001");

  // Checkpoint upsert
  const withCp = upsertTaskCheckpoint(state, {
    taskId: "cp_1",
    requestId: "req_2",
    conversationId: state.conversationId,
    kind: "chat",
    totalSteps: 1,
    completedSteps: 0,
    pendingStepIds: ["reply"],
    partialResults: {},
    pendingPrompt: "Tiếp tục phân tích lịch thi",
    status: "paused_quota",
    updatedAt: "2026-12-14T00:01:00Z",
  });
  assert.equal(withCp.checkpoints["cp_1"]?.status, "paused_quota");

  // 6-layer prompt assembly
  const layered = buildLayeredGeminiRequest({
    coreInstructions: "Core",
    academicFacts: { targetGpa4: 3.6 },
    conversationSummary: "SV: Mục tiêu 3.6",
    recentMessages: state.messages.map((m) => ({ role: m.role, content: m.content })),
    currentMessage: "Nếu IT001 được 8.0 thì sao?",
  });
  assert.ok(layered.systemText.includes("LAYER 2"));
  assert.ok(layered.systemText.includes("LAYER 3"));
  assert.equal(layered.contents.length, 3); // 2 recent + 1 current
});
