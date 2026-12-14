/**
 * Centralized Gemini Multi-Model Router (Thiên Cơ Luân Chuyển)
 *
 * Verified Free Model Allowlist (ai.google.dev/gemini-api/docs/models):
 *   1. gemini-3.5-flash-lite  (Primary)
 *   2. gemini-3.1-flash-lite  (Fallback 1)
 *   3. gemini-4-hydrogen      (Fallback 2 & Advanced)
 *
 * Guarantees:
 * - Max 3 API calls per independent AI task (initial + retry/fallback). Never calls models in parallel.
 * - Normalizes `models/` prefix to prevent `models/models/...` 404 errors.
 * - HTTP 429: distinguishes project-wide vs model-level quota, respects RetryInfo/Retry-After,
 *   never switches model to evade project-wide limits.
 * - HTTP 404: marks model unavailable and falls back to next compatible model.
 * - HTTP 503 / timeout: bounded backoff or fallback within the 3-call budget.
 * - HTTP 400 / 401 / 403: never blindly falls back.
 * - Mid-stream / truncated output recovery for text; checkpoint-safe retry (no partial JSON concat) for JSON.
 * - Never logs API key or PII.
 */

export const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta";

export const DEFAULT_GEMINI_PRIMARY_MODEL = "gemini-3.5-flash-lite";
export const DEFAULT_GEMINI_FALLBACK_MODELS = ["gemini-3.1-flash-lite", "gemini-4-hydrogen"] as const;
export const DEFAULT_GEMINI_ADVANCED_MODEL = "gemini-4-hydrogen";

// Backward-compatible exports for existing callers/tests
export const DEFAULT_GEMINI_LITE_MODEL = DEFAULT_GEMINI_PRIMARY_MODEL;
export const DEFAULT_GEMINI_COMPLEX_MODEL = DEFAULT_GEMINI_ADVANCED_MODEL;

export const MAX_ROUTER_API_CALLS = 3;

export type GeminiTaskTier = "lite" | "complex" | "advanced";
export type GeminiRoutingMode = "auto" | "economy" | "advanced" | "manual";

export interface GeminiRequiredCapabilities {
  image?: boolean;
  pdf?: boolean;
  json?: boolean;
  searchGrounding?: boolean;
}

export interface GeminiModelSpec {
  id: string;
  label: string;
  shortLabel: string;
  tier: "lite" | "advanced";
  freeAllowed: boolean;
  supportsImage: boolean;
  supportsPdf: boolean;
  supportsJson: boolean;
  supportsSearchGrounding: boolean;
}

export const VERIFIED_FREE_MODEL_SPECS: Record<string, GeminiModelSpec> = {
  "gemini-3.5-flash-lite": {
    id: "gemini-3.5-flash-lite",
    label: "Gemini 3.5 Flash-Lite (Chính)",
    shortLabel: "3.5 Flash-Lite",
    tier: "lite",
    freeAllowed: true,
    supportsImage: true,
    supportsPdf: true,
    supportsJson: true,
    supportsSearchGrounding: true,
  },
  "gemini-3.1-flash-lite": {
    id: "gemini-3.1-flash-lite",
    label: "Gemini 3.1 Flash-Lite (Dự phòng 1)",
    shortLabel: "3.1 Flash-Lite",
    tier: "lite",
    freeAllowed: true,
    supportsImage: true,
    supportsPdf: true,
    supportsJson: true,
    supportsSearchGrounding: true,
  },
  "gemini-4-hydrogen": {
    id: "gemini-4-hydrogen",
    label: "Gemini 4 Hydrogen (Nâng cao / Dự phòng 2)",
    shortLabel: "4 Hydrogen",
    tier: "advanced",
    freeAllowed: true,
    supportsImage: true,
    supportsPdf: true,
    supportsJson: true,
    supportsSearchGrounding: true,
  },
};

export const VERIFIED_FREE_MODEL_ALLOWLIST: readonly string[] = Object.keys(VERIFIED_FREE_MODEL_SPECS);

export type GeminiClientErrorCode =
  | "MISSING_API_KEY"
  | "INVALID_API_KEY"
  | "BAD_REQUEST"
  | "NOT_FOUND"
  | "QUOTA_EXCEEDED"
  | "PROJECT_QUOTA_EXCEEDED"
  | "ALL_MODELS_EXHAUSTED"
  | "MODEL_NOT_ALLOWED"
  | "SERVICE_UNAVAILABLE"
  | "TIMEOUT"
  | "ABORTED"
  | "UPSTREAM_ERROR";

export interface ModelSwitchEvent {
  from: string;
  to: string;
  reason: string;
  status: number;
}

export interface GeminiGenerateResult {
  ok: boolean;
  status: number;
  modelUsed: string;
  primaryModel?: string;
  fallbackModels?: string[];
  switched?: boolean;
  switchReason?: string;
  switchHistory?: ModelSwitchEvent[];
  recovered?: boolean;
  attemptsUsed?: number;
  retryAfterMs?: number;
  finishReason?: string;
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

interface ModelHealthEntry {
  unavailableUntil: number;
  reason: string;
  lastStatus: number;
}

type Discovery = { models: string[]; status: number };
let discoveryCache: { key: string; until: number; result: Promise<Discovery> } | undefined;

/** One shared metadata request per cache interval. Never send transcripts or keys in URLs. */
export async function discoverGeminiModels(fetcher: typeof fetch = fetch): Promise<Discovery> {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return { models: [], status: 503 };
  if (discoveryCache?.key === key && discoveryCache.until > Date.now()) return discoveryCache.result;
  const result = (async (): Promise<Discovery> => {
    try {
      const response = await fetcher(GEMINI_API_BASE + "/models?pageSize=1000", {
        headers: { "x-goog-api-key": key },
        cache: "no-store", redirect: "error", signal: AbortSignal.timeout(6000),
      });
      if (!response.ok) return { models: [], status: response.status };
      const data = await response.json();
      if (!Array.isArray(data?.models)) return { models: [], status: 502 };
      const models: string[] = [];
      for (const item of data.models) {
        if (typeof item?.name !== "string" || !Array.isArray(item.supportedGenerationMethods)
          || !item.supportedGenerationMethods.includes("generateContent")) continue;
        models.push(normalizeGeminiModelId(item.name));
      }
      return { models, status: 200 };
    } catch {
      return { models: [], status: 503 };
    }
  })();
  discoveryCache = { key, result, until: Date.now() + 60_000 };
  const data = await result;
  if (discoveryCache.result === result && data.status === 200) discoveryCache.until = Date.now() + 3600_000;
  return data;
}

const modelHealthMap = new Map<string, ModelHealthEntry>();

/** Exposed for unit tests to reset cooldown state cleanly. */
export function resetGeminiRouterHealth(): void {
  modelHealthMap.clear();
  discoveryCache = undefined;
}

export function getModelHealthSnapshot(nowMs: number = Date.now()): Record<
  string,
  { available: boolean; cooldownRemainingMs: number; reason?: string }
> {
  const out: Record<string, { available: boolean; cooldownRemainingMs: number; reason?: string }> = {};
  for (const id of VERIFIED_FREE_MODEL_ALLOWLIST) {
    const entry = modelHealthMap.get(id);
    if (!entry || nowMs >= entry.unavailableUntil) {
      out[id] = { available: true, cooldownRemainingMs: 0 };
    } else {
      out[id] = {
        available: false,
        cooldownRemainingMs: Math.max(0, entry.unavailableUntil - nowMs),
        reason: entry.reason,
      };
    }
  }
  return out;
}

function markModelCooldown(modelId: string, durationMs: number, reason: string, status: number, nowMs: number = Date.now()): void {
  const safeDuration = Math.max(5_000, Math.min(30 * 60 * 1000, durationMs));
  modelHealthMap.set(modelId, {
    unavailableUntil: nowMs + safeDuration,
    reason,
    lastStatus: status,
  });
}

function isModelOnCooldown(modelId: string, nowMs: number = Date.now()): boolean {
  const entry = modelHealthMap.get(modelId);
  if (!entry) return false;
  if (nowMs >= entry.unavailableUntil) {
    modelHealthMap.delete(modelId);
    return false;
  }
  return true;
}

/** Strip leading slashes and any repeated `models/` prefix to prevent `models/models/...` 404 errors. */
export function normalizeGeminiModelId(raw: string): string {
  return raw.trim().replace(/^\/+/, "").replace(/^(?:models\/)+/i, "");
}

function parseEnvBool(raw: string | undefined, defaultVal: boolean): boolean {
  if (raw === undefined || raw.trim() === "") return defaultVal;
  const v = raw.trim().toLowerCase();
  if (v === "false" || v === "0" || v === "no" || v === "off") return false;
  if (v === "true" || v === "1" || v === "yes" || v === "on") return true;
  return defaultVal;
}

export interface GeminiRouterConfig {
  primaryModel: string;
  fallbackModels: string[];
  advancedModel: string;
  autoRouting: boolean;
  freeOnly: boolean;
}

export function getGeminiRouterConfig(): GeminiRouterConfig {
  const freeOnly = parseEnvBool(process.env.GEMINI_FREE_ONLY, true);
  const autoRouting = parseEnvBool(process.env.GEMINI_AUTO_ROUTING, true);

  const envPrimary = normalizeGeminiModelId(process.env.GEMINI_MODEL ?? "");
  const envAdvanced = normalizeGeminiModelId(
    process.env.GEMINI_ADVANCED_MODEL ?? process.env.GEMINI_COMPLEX_MODEL ?? ""
  );
  const envFallbacksRaw = (process.env.GEMINI_FALLBACK_MODELS ?? "").trim();

  const isAllowed = (id: string) =>
    Boolean(id) && (!freeOnly || VERIFIED_FREE_MODEL_ALLOWLIST.includes(id));

  const primaryModel = isAllowed(envPrimary) ? envPrimary : DEFAULT_GEMINI_PRIMARY_MODEL;
  const advancedModel = isAllowed(envAdvanced) ? envAdvanced : DEFAULT_GEMINI_ADVANCED_MODEL;

  const rawFallbacks = envFallbacksRaw
    ? envFallbacksRaw
        .split(",")
        .map((s) => normalizeGeminiModelId(s))
        .filter(Boolean)
    : [...DEFAULT_GEMINI_FALLBACK_MODELS];

  const fallbackModels: string[] = [];
  for (const fb of rawFallbacks) {
    if (fb !== primaryModel && isAllowed(fb) && !fallbackModels.includes(fb)) {
      fallbackModels.push(fb);
    }
  }
  // Ensure advancedModel is available as final fallback if allowed and not already present
  if (advancedModel !== primaryModel && isAllowed(advancedModel) && !fallbackModels.includes(advancedModel)) {
    fallbackModels.push(advancedModel);
  }

  return {
    primaryModel,
    fallbackModels,
    advancedModel,
    autoRouting,
    freeOnly,
  };
}

export function resolveGeminiModel(tier: GeminiTaskTier = "lite"): string {
  const cfg = getGeminiRouterConfig();
  if (tier === "complex" || tier === "advanced") {
    return cfg.advancedModel;
  }
  return cfg.primaryModel;
}

export function buildGeminiGenerateUrl(modelId: string): string {
  const clean = normalizeGeminiModelId(modelId);
  return `${GEMINI_API_BASE}/models/${encodeURIComponent(clean)}:generateContent`;
}

function modelSupportsCapabilities(modelId: string, req?: GeminiRequiredCapabilities): boolean {
  if (!req) return true;
  const spec = VERIFIED_FREE_MODEL_SPECS[modelId];
  if (!spec) return false;
  if (req.searchGrounding && getGeminiRouterConfig().freeOnly) return false;
  if (req.image && !spec.supportsImage) return false;
  if (req.pdf && !spec.supportsPdf) return false;
  if (req.json && !spec.supportsJson) return false;
  if (req.searchGrounding && !spec.supportsSearchGrounding) return false;
  return true;
}

/**
 * Builds the ordered candidate model chain for a request, prioritizing available models
 * and automatically returning to the primary model once its cooldown expires.
 */
export function buildCandidateModelChain(params: {
  tier?: GeminiTaskTier;
  routingMode?: GeminiRoutingMode;
  manualModelId?: string;
  modelOverride?: string;
  requiredCapabilities?: GeminiRequiredCapabilities;
  nowMs?: number;
}): { candidates: string[]; primaryModel: string; fallbackModels: string[]; rejectedReason?: string } {
  const cfg = getGeminiRouterConfig();
  const nowMs = params.nowMs ?? Date.now();
  const mode: GeminiRoutingMode = params.routingMode ?? "auto";

  // Explicit modelOverride (legacy/test override)
  if (params.modelOverride) {
    const clean = normalizeGeminiModelId(params.modelOverride);
    if (!VERIFIED_FREE_MODEL_ALLOWLIST.includes(clean)) {
      return {
        candidates: [],
        primaryModel: cfg.primaryModel,
        fallbackModels: cfg.fallbackModels,
        rejectedReason: `Model "${clean}" không nằm trong Free Model Allowlist (GEMINI_FREE_ONLY=true).`,
      };
    }
    return {
      candidates: modelSupportsCapabilities(clean, params.requiredCapabilities) && !isModelOnCooldown(clean, nowMs) ? [clean] : [],
      primaryModel: clean,
      fallbackModels: [],
    };
  }

  let ordered: string[] = [];

  if (mode === "manual" && params.manualModelId) {
    const clean = normalizeGeminiModelId(params.manualModelId);
    if (!VERIFIED_FREE_MODEL_ALLOWLIST.includes(clean)) {
      return {
        candidates: [],
        primaryModel: cfg.primaryModel,
        fallbackModels: cfg.fallbackModels,
        rejectedReason: `Model "${clean}" không nằm trong Free Model Allowlist (GEMINI_FREE_ONLY=true).`,
      };
    }
    ordered = [clean];
    if (cfg.autoRouting) {
      for (const m of [cfg.primaryModel, ...cfg.fallbackModels]) {
        if (!ordered.includes(m)) ordered.push(m);
      }
    }
  } else if (mode === "economy") {
    ordered = [cfg.primaryModel, ...cfg.fallbackModels.filter((m) => m !== cfg.advancedModel)];
    if (!ordered.includes(cfg.advancedModel)) ordered.push(cfg.advancedModel);
  } else if (mode === "advanced" || params.tier === "advanced" || params.tier === "complex") {
    ordered = [cfg.advancedModel, cfg.primaryModel, ...cfg.fallbackModels];
  } else {
    // Default "auto" for lite tasks: primary -> fallback1 -> fallback2 (Hydrogen)
    ordered = [cfg.primaryModel, ...cfg.fallbackModels];
  }

  // Deduplicate and filter by required capabilities
  const deduped = Array.from(new Set(ordered)).filter((m) =>
    modelSupportsCapabilities(m, params.requiredCapabilities)
  );

  // If autoRouting is disabled, only keep the first model
  const scoped = cfg.autoRouting ? deduped : deduped.slice(0, 1);

  // Retry-After is a prohibition, even when every model is cooling down.
  const candidates = scoped.filter((m) => !isModelOnCooldown(m, nowMs));

  return {
    candidates: candidates.slice(0, MAX_ROUTER_API_CALLS),
    primaryModel: cfg.primaryModel,
    fallbackModels: cfg.fallbackModels,
  };
}

function parseRetryDelayMs(retryAfterHeader: string | null, errorBody: unknown): number | undefined {
  if (retryAfterHeader) {
    const secs = Number(retryAfterHeader);
    if (Number.isFinite(secs) && secs > 0) return Math.round(secs * 1000);
    const until = Date.parse(retryAfterHeader);
    if (until > Date.now()) return until - Date.now();
  }
  if (errorBody && typeof errorBody === "object") {
    const errObj = (errorBody as { error?: { details?: Array<{ retryDelay?: string }> } }).error;
    const details = errObj?.details;
    if (Array.isArray(details)) {
      for (const d of details) {
        if (typeof d?.retryDelay === "string") {
          const m = d.retryDelay.match(/^(\d+(?:\.\d+)?)s$/i);
          if (m) return Math.round(Number(m[1]) * 1000);
        }
      }
    }
  }
  return undefined;
}

/**
 * Classifies HTTP 429 into project-wide quota (do NOT switch model) vs model-level RPM/TPM/RPD (safe to fallback).
 */
export function classify429Error(errorBody: unknown): {
  isProjectWide: boolean;
  quotaType: "project" | "rpd" | "tpm" | "rpm";
  cooldownMs: number;
} {
  const raw = JSON.stringify(errorBody ?? "").toLowerCase();
  if (
    raw.includes("project") &&
    (raw.includes("billing") || raw.includes("spend") || raw.includes("project-wide") || raw.includes("project_quota"))
  ) {
    return { isProjectWide: true, quotaType: "project", cooldownMs: 60_000 };
  }
  if (raw.includes("perday") || raw.includes("per_day") || raw.includes("rpd") || raw.includes("daily")) {
    return { isProjectWide: false, quotaType: "rpd", cooldownMs: 15 * 60 * 1000 };
  }
  if (raw.includes("token") || raw.includes("tpm")) {
    return { isProjectWide: false, quotaType: "tpm", cooldownMs: 60_000 };
  }
  return { isProjectWide: false, quotaType: "rpm", cooldownMs: 60_000 };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function callGeminiGenerateContent(params: {
  tier?: GeminiTaskTier;
  routingMode?: GeminiRoutingMode;
  manualModelId?: string;
  modelOverride?: string;
  requiredCapabilities?: GeminiRequiredCapabilities;
  body: Record<string, unknown>;
  timeoutMs?: number;
  maxRetries503?: number;
  remainingBudget?: number;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
}): Promise<GeminiGenerateResult> {
  const apiKey = (process.env.GEMINI_API_KEY ?? "").trim();
  const budget = Math.min(params.remainingBudget ?? MAX_ROUTER_API_CALLS, MAX_ROUTER_API_CALLS);
  const { candidates: configured, primaryModel, fallbackModels, rejectedReason } = buildCandidateModelChain({
    tier: params.tier,
    routingMode: params.routingMode,
    manualModelId: params.manualModelId,
    modelOverride: params.modelOverride,
    requiredCapabilities: params.requiredCapabilities,
  });

  // Unit-test transports emulate the generation endpoint only. Production always checks ListModels.
  const discovery = !params.fetchImpl && apiKey && configured.length
    ? await discoverGeminiModels() : undefined;
  const candidates = discovery ? configured.filter(id => discovery.models.includes(id)) : configured;
  if (discovery && !candidates.length) {
    const auth = [401, 403].includes(discovery.status);
    return {
      ok: false, status: discovery.status === 200 ? 503 : discovery.status, attemptsUsed: 0,
      modelUsed: primaryModel, text: "", errorCode: auth ? "INVALID_API_KEY" : "SERVICE_UNAVAILABLE",
      errorMessage: discovery.status === 200 ? "ListModels không có mô hình tương thích với generateContent."
        : "Không xác minh được ListModels (HTTP " + discovery.status + ").",
    };
  }
  if (!candidates.length && !rejectedReason && params.requiredCapabilities?.searchGrounding && getGeminiRouterConfig().freeOnly) {
    return { ok: false, modelUsed: primaryModel, status: 400, attemptsUsed: 0, text: "",
      errorCode: "MODEL_NOT_ALLOWED", errorMessage: "Google Search Grounding không có ở gói miễn phí. Vui lòng tải đề cương lên để phân tích." };
  }
  if (rejectedReason || candidates.length === 0) {
    return {
      ok: false,
      status: 400,
      modelUsed: params.manualModelId ?? primaryModel,
      primaryModel,
      fallbackModels,
      text: "",
      attemptsUsed: 0,
      errorCode: "MODEL_NOT_ALLOWED",
      errorMessage: rejectedReason ?? "Không có mô hình tương thích hoặc các mô hình đang tạm nghỉ. Hãy thử lại sau.",
    };
  }

  if (!apiKey) {
    return {
      ok: false,
      status: 503,
      modelUsed: candidates[0],
      primaryModel,
      fallbackModels,
      text: "",
      attemptsUsed: 0,
      errorCode: "MISSING_API_KEY",
      errorMessage:
        "Máy chủ chưa cấu hình GEMINI_API_KEY. Bạn vẫn có thể dùng nhập Excel/CSV hoặc thuật toán UIT nội bộ.",
    };
  }

  const fetcher = params.fetchImpl ?? fetch;
  const timeoutMs = params.timeoutMs ?? 25_000;
  const switchHistory: ModelSwitchEvent[] = [];
  let attemptsUsed = 0;
  let lastStatus = 502;
  let lastErrorCode: GeminiClientErrorCode = "SERVICE_UNAVAILABLE";
  let lastErrorMessage = "Dịch vụ Gemini AI đang tạm bận. Vui lòng thử lại sau ít phút.";
  let lastRetryAfterMs: number | undefined;
  let quotaExhaustedCount = 0;

  for (let i = 0; i < candidates.length && attemptsUsed < budget; i++) {
    const modelId = candidates[i];
    const nextModel = candidates[i + 1];
    const url = buildGeminiGenerateUrl(modelId);

    // Allow at most 1 local 503 retry only if there is no fallback model and budget remains
    const maxLocalAttempts = !nextModel && (params.maxRetries503 ?? 1) > 0 ? 2 : 1;

    for (let localTry = 0; localTry < maxLocalAttempts && attemptsUsed < budget; localTry++) {
      if (params.signal?.aborted) {
        return {
          ok: false,
          status: 499,
          modelUsed: modelId,
          primaryModel,
          fallbackModels,
          switchHistory,
          attemptsUsed,
          text: "",
          errorCode: "ABORTED",
          errorMessage: "Người dùng đã hủy tác vụ.",
        };
      }

      attemptsUsed++;
      let res: Response;
      try {
        const timeoutSignal = AbortSignal.timeout(timeoutMs);
        const combinedSignal = params.signal
          ? AbortSignal.any([params.signal, timeoutSignal])
          : timeoutSignal;

        res = await fetcher(url, {
          method: "POST",
          redirect: "error",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey,
          },
          body: JSON.stringify(params.body),
          signal: combinedSignal,
        });
      } catch (err) {
        if (params.signal?.aborted) {
          return {
            ok: false,
            status: 499,
            modelUsed: modelId,
            primaryModel,
            fallbackModels,
            switchHistory,
            attemptsUsed,
            text: "",
            errorCode: "ABORTED",
            errorMessage: "Người dùng đã hủy tác vụ.",
          };
        }
        const isTimeout =
          err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
        lastStatus = isTimeout ? 504 : 502;
        lastErrorCode = isTimeout ? "TIMEOUT" : "UPSTREAM_ERROR";
        lastErrorMessage = isTimeout
          ? `Model ${modelId} quá thời gian phản hồi (timeout).`
          : `Không thể kết nối đến model ${modelId}.`;

        if (nextModel && attemptsUsed < budget) {
          switchHistory.push({
            from: modelId,
            to: nextModel,
            reason: isTimeout ? "Timeout" : "Lỗi kết nối",
            status: lastStatus,
          });
          await sleep(250);
          break; // move to nextModel
        }
        if (localTry + 1 < maxLocalAttempts && attemptsUsed < budget) {
          await sleep(400);
          continue;
        }
        break;
      }

      lastStatus = res.status;

      // HTTP 400, 401, 403: NEVER blindly fallback
      if (res.status === 400) {
        return {
          ok: false,
          status: 400,
          modelUsed: modelId,
          primaryModel,
          fallbackModels,
          switchHistory,
          attemptsUsed,
          text: "",
          errorCode: "BAD_REQUEST",
          errorMessage: "Yêu cầu gửi đến Gemini AI không hợp lệ (HTTP 400). Vui lòng kiểm tra lại dữ liệu hoặc tệp đính kèm.",
        };
      }

      if (res.status === 401 || res.status === 403) {
        return {
          ok: false,
          status: res.status,
          modelUsed: modelId,
          primaryModel,
          fallbackModels,
          switchHistory,
          attemptsUsed,
          text: "",
          errorCode: "INVALID_API_KEY",
          errorMessage: `GEMINI_API_KEY không hợp lệ hoặc bị từ chối quyền truy cập (HTTP ${res.status}).`,
        };
      }

      // HTTP 404: mark unavailable and fallback to next compatible model
      if (res.status === 404) {
        markModelCooldown(modelId, 10 * 60 * 1000, "HTTP 404 Not Found", 404);
        lastErrorCode = "NOT_FOUND";
        lastErrorMessage = `Model "${modelId}" không khả dụng (HTTP 404).`;
        if (nextModel && attemptsUsed < budget) {
          switchHistory.push({
            from: modelId,
            to: nextModel,
            reason: "Model không khả dụng (404)",
            status: 404,
          });
          break;
        }
        break;
      }

      // HTTP 429: distinguish project-wide vs model-level quota
      if (res.status === 429) {
        const errBody = await res.json().catch(() => null);
        const retryAfterMs = parseRetryDelayMs(res.headers.get("retry-after"), errBody);
        const cls = classify429Error(errBody);
        lastRetryAfterMs = retryAfterMs ?? cls.cooldownMs;

        if (cls.isProjectWide) {
          for (const id of VERIFIED_FREE_MODEL_ALLOWLIST) markModelCooldown(id, lastRetryAfterMs, "Project quota", 429);
          return {
            ok: false,
            status: 429,
            modelUsed: modelId,
            primaryModel,
            fallbackModels,
            switchHistory,
            attemptsUsed,
            retryAfterMs: lastRetryAfterMs,
            text: "",
            errorCode: "PROJECT_QUOTA_EXCEEDED",
            errorMessage:
              "Giới hạn chung của project Gemini tạm đạt ngưỡng (HTTP 429). Vui lòng đợi ít phút rồi tiếp tục từ checkpoint.",
          };
        }

        quotaExhaustedCount++;
        markModelCooldown(
          modelId,
          retryAfterMs ?? cls.cooldownMs,
          `HTTP 429 (${cls.quotaType.toUpperCase()})`,
          429
        );
        lastErrorCode = "QUOTA_EXCEEDED";
        lastErrorMessage = `Model ${modelId} tạm hết hạn mức (${cls.quotaType.toUpperCase()}).`;

        if (nextModel && attemptsUsed < budget) {
          switchHistory.push({
            from: modelId,
            to: nextModel,
            reason: `Hết hạn mức ${cls.quotaType.toUpperCase()} (429)`,
            status: 429,
          });
          break;
        }
        break;
      }

      // HTTP 503: bounded backoff retry or fallback
      if (res.status === 503) {
        lastErrorCode = "SERVICE_UNAVAILABLE";
        lastErrorMessage = `Model ${modelId} đang tạm bận (HTTP 503).`;
        if (nextModel && attemptsUsed < budget) {
          switchHistory.push({
            from: modelId,
            to: nextModel,
            reason: "Dịch vụ tạm bận (503)",
            status: 503,
          });
          await sleep(300);
          break;
        }
        if (localTry + 1 < maxLocalAttempts && attemptsUsed < budget) {
          await sleep(400);
          continue;
        }
        break;
      }

      if (!res.ok) {
        lastErrorCode = "UPSTREAM_ERROR";
        lastErrorMessage = `Gemini AI trả về lỗi HTTP ${res.status}.`;
        break;
      }

      const payload = (await res.json().catch(() => null)) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
          finishReason?: string;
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

      const candidate = payload?.candidates?.[0];
      const parts = candidate?.content?.parts;
      const text = Array.isArray(parts) ? parts.map(p => typeof p?.text === "string" ? p.text : "").join("") : "";
      const groundingChunks = candidate?.groundingMetadata?.groundingChunks;
      const finishReason = candidate?.finishReason;
      const config = params.body.generationConfig as { responseMimeType?: string } | undefined;
      const json = params.requiredCapabilities?.json || config?.responseMimeType === "application/json";
      if (finishReason && !["STOP", "MAX_TOKENS"].includes(finishReason)) {
        return { ok: false, modelUsed: modelId, status: 422, attemptsUsed, text: "",
          errorCode: "UPSTREAM_ERROR", errorMessage: "Gemini đã dừng tạo nội dung. Vui lòng kiểm tra dữ liệu." };
      }
      let valid = Boolean(text.trim());
      if (json) {
        try {
          const parsed: unknown = JSON.parse(text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, ""));
          valid = parsed !== null && typeof parsed === "object" && finishReason !== "MAX_TOKENS";
        } catch {
          valid = false;
        }
      }
      if (!valid) {
        lastStatus = 502;
        lastErrorCode = "UPSTREAM_ERROR";
        lastErrorMessage = "Phản hồi Gemini trống, bị cắt hoặc sai định dạng.";
        if (nextModel) switchHistory.push({ from: modelId, to: nextModel, reason: lastErrorMessage, status: lastStatus });
        break;
      }

      return {
        ok: true,
        status: 200,
        modelUsed: modelId,
        primaryModel,
        fallbackModels,
        switched: switchHistory.length > 0,
        switchReason: switchHistory.length > 0 ? switchHistory[switchHistory.length - 1].reason : undefined,
        switchHistory,
        recovered: switchHistory.length > 0,
        attemptsUsed,
        finishReason,
        text,
        groundingChunks,
        usageMetadata: payload.usageMetadata,
      };
    }
  }

  const allExhausted = quotaExhaustedCount > 0 && quotaExhaustedCount >= candidates.length;
  return {
    ok: false,
    status: allExhausted ? 429 : lastStatus,
    modelUsed: candidates[candidates.length - 1] ?? primaryModel,
    primaryModel,
    fallbackModels,
    switched: switchHistory.length > 0,
    switchHistory,
    attemptsUsed,
    retryAfterMs: lastRetryAfterMs,
    text: "",
    errorCode: allExhausted ? "ALL_MODELS_EXHAUSTED" : lastErrorCode,
    errorMessage: allExhausted
      ? "Các mô hình đang tạm hết hạn mức. Hãy thử lại sau hoặc dùng thuật toán nội bộ."
      : lastErrorMessage,
  };
}

/**
 * Strips accidental duplicate overlap when seamlessly continuing a truncated response.
 */
export function mergeSeamlessContinuation(prefix: string, continuation: string): string {
  const cleanPrefix = prefix.trimEnd();
  const cleanCont = continuation.trimStart();
  if (!cleanPrefix) return cleanCont;
  if (!cleanCont) return cleanPrefix;

  // Check if continuation accidentally repeats the last 20..120 chars of prefix
  const maxCheck = Math.min(120, cleanPrefix.length, cleanCont.length);
  for (let len = maxCheck; len >= 20; len--) {
    const tail = cleanPrefix.slice(-len);
    if (cleanCont.startsWith(tail)) {
      return `${cleanPrefix}${cleanCont.slice(len)}`;
    }
  }
  const needsSpace = !/[\s\n]$/.test(cleanPrefix) && !/^[,.;:!?)\]]/.test(cleanCont);
  return `${cleanPrefix}${needsSpace ? " " : ""}${cleanCont}`;
}

/**
 * Calls Gemini with seamless mid-stream/truncation recovery for text responses.
 * If the first model truncates (finishReason === "MAX_TOKENS") and budget remains (<= 3 calls),
 * continues cleanly on the next available model without repeating completed text.
 */
export async function callGeminiWithTextRecovery(params: {
  tier?: GeminiTaskTier;
  routingMode?: GeminiRoutingMode;
  manualModelId?: string;
  requiredCapabilities?: GeminiRequiredCapabilities;
  body: Record<string, unknown>;
  timeoutMs?: number;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
}): Promise<GeminiGenerateResult> {
  const first = await callGeminiGenerateContent(params);
  if (!first.ok) return first;

  const isTruncated = first.finishReason === "MAX_TOKENS" && first.text.trim().length > 0;
  const remainingCalls = MAX_ROUTER_API_CALLS - (first.attemptsUsed ?? 1);
  if (!isTruncated) return first;
  const incomplete = { ...first, ok: false, text: "", status: 502, errorCode: "UPSTREAM_ERROR" as const,
    errorMessage: "Câu trả lời bị cắt, vui lòng thử lại." };
  if (remainingCalls <= 0) return incomplete;

  // Pick a fallback model for continuation if available, otherwise same model
  const nextFallback = getGeminiRouterConfig().autoRouting
    ? (first.fallbackModels ?? []).find(m => m !== first.modelUsed && !isModelOnCooldown(m)) ?? first.modelUsed
    : first.modelUsed;

  const origContents = Array.isArray(params.body.contents) ? params.body.contents : [];
  const continuationBody: Record<string, unknown> = {
    ...params.body,
    contents: [
      ...origContents,
      { role: "model", parts: [{ text: first.text }] },
      {
        role: "user",
        parts: [
          {
            text: "Hãy tiếp tục ngay từ chỗ còn dang dở ở trên. Tuyệt đối KHÔNG lặp lại nội dung đã trả lời.",
          },
        ],
      },
    ],
  };

  const cont = await callGeminiGenerateContent({
    modelOverride: nextFallback,
    remainingBudget: remainingCalls,
    requiredCapabilities: params.requiredCapabilities,
    body: continuationBody,
    timeoutMs: params.timeoutMs,
    signal: params.signal,
    fetchImpl: params.fetchImpl,
  });

  if (!cont.ok || !cont.text.trim() || cont.finishReason === "MAX_TOKENS") {
    return { ...(cont.ok ? incomplete : cont), attemptsUsed: (first.attemptsUsed ?? 1) + (cont.attemptsUsed ?? 0) };
  }

  const mergedText = mergeSeamlessContinuation(first.text, cont.text);
  const switchHistory = [...(first.switchHistory ?? [])];
  if (cont.modelUsed !== first.modelUsed) {
    switchHistory.push({
      from: first.modelUsed,
      to: cont.modelUsed,
      reason: "Tiếp tục phản hồi bị cắt ngắn (MAX_TOKENS)",
      status: 200,
    });
  }

  return {
    ...cont,
    text: mergedText,
    switched: switchHistory.length > 0,
    switchReason: switchHistory.length > 0 ? switchHistory[switchHistory.length - 1].reason : first.switchReason,
    switchHistory,
    recovered: true,
    attemptsUsed: (first.attemptsUsed ?? 1) + (cont.attemptsUsed ?? 1),
    usageMetadata: {
      promptTokenCount:
        (first.usageMetadata?.promptTokenCount ?? 0) + (cont.usageMetadata?.promptTokenCount ?? 0),
      candidatesTokenCount:
        (first.usageMetadata?.candidatesTokenCount ?? 0) + (cont.usageMetadata?.candidatesTokenCount ?? 0),
      totalTokenCount:
        (first.usageMetadata?.totalTokenCount ?? 0) + (cont.usageMetadata?.totalTokenCount ?? 0),
    },
  };
}
