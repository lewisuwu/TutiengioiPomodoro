/**
 * Centralized Gemini API Client (Single Source of Truth)
 *
 * - Normalizes model IDs (strips accidental `models/` prefix to prevent `models/models/` 404).
 * - Centralizes model selection:
 *     - Lite (chat, simple extraction): `process.env.GEMINI_MODEL` || `gemini-2.5-flash-lite`
 *     - Complex (search grounding, heavy multimodal): `process.env.GEMINI_COMPLEX_MODEL` || `process.env.GEMINI_MODEL` || `gemini-2.5-flash`
 * - Strict error handling:
 *     - 404: Model/endpoint/access error — NO blind retry, NO multi-model cascade.
 *     - 429: Quota exceeded — NO retry, clear Vietnamese message.
 *     - 503: Limited retry with bounded exponential backoff (max 2 retries: 400ms, 900ms).
 * - Never logs API key or PII.
 */

export const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta";
export const DEFAULT_GEMINI_LITE_MODEL = "gemini-2.5-flash-lite";
export const DEFAULT_GEMINI_COMPLEX_MODEL = "gemini-2.5-flash";

export type GeminiTaskTier = "lite" | "complex";

export type GeminiClientErrorCode =
  | "MISSING_API_KEY"
  | "INVALID_API_KEY"
  | "NOT_FOUND"
  | "QUOTA_EXCEEDED"
  | "SERVICE_UNAVAILABLE"
  | "TIMEOUT"
  | "UPSTREAM_ERROR";

export interface GeminiGenerateResult {
  ok: boolean;
  status: number;
  modelUsed: string;
  text: string;
  groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    totalTokenCount?: number;
  };
  errorCode?: GeminiClientErrorCode;
  errorMessage?: string;
}

/** Strip leading slashes and any repeated `models/` prefix to prevent `models/models/...` 404 errors. */
export function normalizeGeminiModelId(raw: string): string {
  return raw.trim().replace(/^\/+/, "").replace(/^(?:models\/)+/i, "");
}

export function resolveGeminiModel(tier: GeminiTaskTier = "lite"): string {
  const envLite = normalizeGeminiModelId(process.env.GEMINI_MODEL ?? "");
  const envComplex = normalizeGeminiModelId(process.env.GEMINI_COMPLEX_MODEL ?? "");
  if (tier === "complex") {
    return envComplex || envLite || DEFAULT_GEMINI_COMPLEX_MODEL;
  }
  return envLite || DEFAULT_GEMINI_LITE_MODEL;
}

export function buildGeminiGenerateUrl(modelId: string): string {
  const clean = normalizeGeminiModelId(modelId);
  return `${GEMINI_API_BASE}/models/${encodeURIComponent(clean)}:generateContent`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function callGeminiGenerateContent(params: {
  tier?: GeminiTaskTier;
  modelOverride?: string;
  body: Record<string, unknown>;
  timeoutMs?: number;
  maxRetries503?: number;
  fetchImpl?: typeof fetch;
}): Promise<GeminiGenerateResult> {
  const apiKey = (process.env.GEMINI_API_KEY ?? "").trim();
  const modelUsed = params.modelOverride
    ? normalizeGeminiModelId(params.modelOverride)
    : resolveGeminiModel(params.tier ?? "lite");

  if (!apiKey) {
    return {
      ok: false,
      status: 503,
      modelUsed,
      text: "",
      errorCode: "MISSING_API_KEY",
      errorMessage:
        "Máy chủ chưa cấu hình GEMINI_API_KEY. Bạn vẫn có thể dùng nhập Excel/CSV hoặc nhập thủ công.",
    };
  }

  const url = buildGeminiGenerateUrl(modelUsed);
  const fetcher = params.fetchImpl ?? fetch;
  const timeoutMs = params.timeoutMs ?? 25_000;
  const maxRetries = Math.max(0, Math.min(2, params.maxRetries503 ?? 2));
  const backoffMs = [400, 900];

  let lastStatus = 502;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    let res: Response;
    try {
      res = await fetcher(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify(params.body),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      const isTimeout =
        err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
      if (attempt < maxRetries) {
        await sleep(backoffMs[attempt] ?? 900);
        continue;
      }
      return {
        ok: false,
        status: isTimeout ? 504 : 502,
        modelUsed,
        text: "",
        errorCode: isTimeout ? "TIMEOUT" : "UPSTREAM_ERROR",
        errorMessage: isTimeout
          ? "Yêu cầu đến Gemini AI bị quá thời gian (timeout). Vui lòng thử lại hoặc dùng Excel/CSV."
          : "Không thể kết nối đến máy chủ Gemini AI lúc này.",
      };
    }

    lastStatus = res.status;

    if (res.status === 404) {
      return {
        ok: false,
        status: 404,
        modelUsed,
        text: "",
        errorCode: "NOT_FOUND",
        errorMessage: `Model Gemini "${modelUsed}" hoặc endpoint không tồn tại / không có quyền truy cập (HTTP 404). Vui lòng kiểm tra cấu hình GEMINI_MODEL và quyền API key.`,
      };
    }

    if (res.status === 401 || res.status === 403) {
      return {
        ok: false,
        status: res.status,
        modelUsed,
        text: "",
        errorCode: "INVALID_API_KEY",
        errorMessage: `GEMINI_API_KEY không hợp lệ hoặc bị từ chối quyền truy cập (HTTP ${res.status}).`,
      };
    }

    if (res.status === 429) {
      return {
        ok: false,
        status: 429,
        modelUsed,
        text: "",
        errorCode: "QUOTA_EXCEEDED",
        errorMessage:
          "Gemini AI tạm hết quota Free Tier (HTTP 429). Vui lòng đợi ít phút hoặc dùng nhập Excel/CSV / nhập thủ công.",
      };
    }

    if (res.status === 503) {
      if (attempt < maxRetries) {
        await sleep(backoffMs[attempt] ?? 900);
        continue;
      }
      return {
        ok: false,
        status: 503,
        modelUsed,
        text: "",
        errorCode: "SERVICE_UNAVAILABLE",
        errorMessage: "Dịch vụ Gemini AI đang tạm bận (HTTP 503). Vui lòng thử lại sau ít phút.",
      };
    }

    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        modelUsed,
        text: "",
        errorCode: "UPSTREAM_ERROR",
        errorMessage: `Gemini AI trả về lỗi HTTP ${res.status}. Vui lòng thử lại sau hoặc nhập thủ công.`,
      };
    }

    const payload = (await res.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
        groundingMetadata?: {
          groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
        };
      }>;
      usageMetadata?: {
        promptTokenCount?: number;
        candidatesTokenCount?: number;
        totalTokenCount?: number;
      };
    };

    const text = payload?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    const groundingChunks = payload?.candidates?.[0]?.groundingMetadata?.groundingChunks;

    return {
      ok: true,
      status: 200,
      modelUsed,
      text,
      groundingChunks,
      usageMetadata: payload.usageMetadata,
    };
  }

  return {
    ok: false,
    status: lastStatus,
    modelUsed,
    text: "",
    errorCode: "SERVICE_UNAVAILABLE",
    errorMessage: "Dịch vụ Gemini AI đang tạm bận. Vui lòng thử lại sau ít phút.",
  };
}
