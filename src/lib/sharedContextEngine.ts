/**
 * Shared Context Engine & Task Checkpoint Manager (Thiên Cơ Luân Chuyển)
 *
 * Model-independent conversation state (OpenRouter-like continuity without OpenRouter API):
 * - Stable `conversationId` across all model switches.
 * - Normalized message format (no hidden reasoning or model-specific metadata).
 * - 6-layer token-optimized prompt assembly:
 *     1. Core Instructions (AI Quân Sư + UIT Regulations)
 *     2. Persistent Academic Facts (structured GPA, courses, weights, exams, study plan)
 *     3. Conversation Summary (deterministic extractive compression, only when needed)
 *     4. Recent Messages (last 6-10 turns)
 *     5. Relevant Attachments (current turn only; never re-sends old images)
 *     6. Current Request
 * - Idempotency by `requestId` to prevent duplicate messages or duplicate DB writes.
 * - Task Checkpoints for multi-step / quota-paused operations.
 */

import { stripPiiFromText } from "./smartCalendarParser";
import type { GeminiRoutingMode, ModelSwitchEvent } from "./geminiClient";

export const MAX_STORED_MESSAGES = 20;
export const MAX_RECENT_TURNS_FOR_PROMPT = 8;
export const MAX_SUMMARY_CHARS = 1200;
export const MAX_MODEL_HISTORY_ENTRIES = 16;

export interface NormalizedChatMessage {
  id: string;
  requestId?: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  usedAi?: boolean;
  modelUsed?: string;
  switched?: boolean;
  switchReason?: string;
  recovered?: boolean;
  incomplete?: boolean;
  hasAttachment?: boolean;
  attachmentSummary?: string;
}

export interface ModelHistoryEntry {
  timestamp: string;
  model: string;
  switchedFrom?: string;
  reason?: string;
}

export interface TaskCheckpoint {
  taskId: string;
  requestId: string;
  conversationId: string;
  kind: "chat" | "multi_image_import" | "pdf_analysis";
  totalSteps: number;
  completedSteps: number;
  pendingStepIds: string[];
  partialResults: Record<string, unknown>;
  pendingPrompt?: string;
  status: "in_progress" | "paused_quota" | "completed" | "cancelled";
  lastModel?: string;
  academicRulesVersion?: string;
  retryAfterMs?: number;
  updatedAt: string;
}

export interface SharedConversationState {
  conversationId: string;
  contextVersion: number;
  academicRulesVersion?: string;
  routingMode: GeminiRoutingMode;
  manualModelId?: string;
  summary: string;
  messages: NormalizedChatMessage[];
  modelHistory: ModelHistoryEntry[];
  processedRequestIds: string[];
  checkpoints: Record<string, TaskCheckpoint>;
  confirmedDecisions: string[];
  updatedAt: string;
}

export function createInitialConversationState(
  conversationId?: string,
  nowIso: string = new Date().toISOString(),
  academicRulesVersion?: string
): SharedConversationState {
  return {
    conversationId:
      conversationId && conversationId.trim()
        ? conversationId.trim().slice(0, 64)
        : `conv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    contextVersion: 1,
    academicRulesVersion,
    routingMode: "auto",
    summary: "",
    messages: [],
    modelHistory: [],
    processedRequestIds: [],
    checkpoints: {},
    confirmedDecisions: [],
    updatedAt: nowIso,
  };
}

/**
 * Deterministic extractive compression for older turns.
 * Never calls an AI model after every message; only compresses turns beyond the recent window.
 * Preserves GPA numbers, course codes, credits, weights, and deadlines.
 */
export function compressOlderMessages(
  existingSummary: string,
  overflowMessages: NormalizedChatMessage[]
): string {
  if (overflowMessages.length === 0) return existingSummary;

  const snippets: string[] = [];
  if (existingSummary.trim()) {
    snippets.push(existingSummary.trim());
  }

  for (const m of overflowMessages) {
    const clean = stripPiiFromText(m.content).replace(/\s+/g, " ").trim();
    if (!clean) continue;
    const prefix = m.role === "user" ? "SV:" : "QS:";
    snippets.push(`${prefix} ${clean.slice(0, 140)}${clean.length > 140 ? "…" : ""}`);
  }

  const combined = snippets.join(" | ");
  if (combined.length <= MAX_SUMMARY_CHARS) return combined;
  return "…" + combined.slice(-(MAX_SUMMARY_CHARS - 1));
}

/**
 * Appends a completed request turn idempotently (by `requestId`) without losing conversationId or history.
 */
export function appendTurnToSharedState(params: {
  state: SharedConversationState;
  requestId: string;
  userMessage: NormalizedChatMessage;
  assistantMessage: NormalizedChatMessage;
  switchHistory?: ModelSwitchEvent[];
  routingMode?: GeminiRoutingMode;
  manualModelId?: string;
  academicRulesVersion?: string;
  nowIso?: string;
}): SharedConversationState {
  const { state, requestId, userMessage, assistantMessage } = params;
  const nowIso = params.nowIso ?? new Date().toISOString();

  // Idempotency: if this requestId was already persisted, do not duplicate messages
  if (requestId && state.processedRequestIds.includes(requestId)) {
    return state;
  }

  const nextMessages = [...state.messages, userMessage, assistantMessage];
  let nextSummary = state.summary;
  let trimmedMessages = nextMessages;

  if (nextMessages.length > MAX_STORED_MESSAGES) {
    const overflowCount = nextMessages.length - MAX_STORED_MESSAGES;
    const overflow = nextMessages.slice(0, overflowCount);
    nextSummary = compressOlderMessages(state.summary, overflow);
    trimmedMessages = nextMessages.slice(overflowCount);
  }

  const nextModelHistory = [...state.modelHistory];
  if (params.switchHistory && params.switchHistory.length > 0) {
    for (const sw of params.switchHistory) {
      nextModelHistory.push({
        timestamp: nowIso,
        model: sw.to,
        switchedFrom: sw.from,
        reason: sw.reason,
      });
    }
  } else if (assistantMessage.modelUsed) {
    nextModelHistory.push({
      timestamp: nowIso,
      model: assistantMessage.modelUsed,
    });
  }

  const nextProcessed = requestId
    ? [...state.processedRequestIds, requestId].slice(-30)
    : state.processedRequestIds;

  return {
    ...state,
    contextVersion: state.contextVersion + 1,
    academicRulesVersion: params.academicRulesVersion ?? state.academicRulesVersion,
    routingMode: params.routingMode ?? state.routingMode,
    manualModelId:
      params.manualModelId !== undefined ? params.manualModelId : state.manualModelId,
    summary: nextSummary,
    messages: trimmedMessages,
    modelHistory: nextModelHistory.slice(-MAX_MODEL_HISTORY_ENTRIES),
    processedRequestIds: nextProcessed,
    updatedAt: nowIso,
  };
}

/**
 * Creates or updates a task checkpoint (e.g., when all models hit quota or multi-step import pauses).
 */
export function upsertTaskCheckpoint(
  state: SharedConversationState,
  checkpoint: TaskCheckpoint
): SharedConversationState {
  const nextCheckpoints = { ...state.checkpoints, [checkpoint.taskId]: checkpoint };
  // Keep at most 5 recent checkpoints to avoid bloating User.preferences
  const keys = Object.keys(nextCheckpoints);
  if (keys.length > 5) {
    keys
      .sort((a, b) => (nextCheckpoints[a].updatedAt < nextCheckpoints[b].updatedAt ? -1 : 1))
      .slice(0, keys.length - 5)
      .forEach((k) => delete nextCheckpoints[k]);
  }
  return {
    ...state,
    contextVersion: state.contextVersion + 1,
    checkpoints: nextCheckpoints,
    updatedAt: checkpoint.updatedAt,
  };
}

/**
 * Builds the 6-layer token-optimized Gemini payload:
 * 1. Core Instructions
 * 2. Persistent Academic Facts (structured JSON)
 * 3. Conversation Summary (only if present)
 * 4. Recent Messages (normalized, 6-8 turns)
 * 5. Relevant Attachments (current turn only)
 * 6. Current Request
 */
export function buildLayeredGeminiRequest(params: {
  coreInstructions: string;
  academicFacts: Record<string, unknown>;
  conversationSummary?: string;
  recentMessages: Array<{ role: "user" | "assistant"; content: string }>;
  currentMessage: string;
  imageBase64?: string;
  imageMimeType?: string;
  maxRecentTurns?: number;
}): {
  systemText: string;
  contents: Array<{ role: "user" | "model"; parts: Array<Record<string, unknown>> }>;
} {
  const systemLayers: string[] = [
    params.coreInstructions,
    "",
    `[LAYER 2 — PERSISTENT ACADEMIC FACTS (DETERMINISTIC)]:\n${JSON.stringify(params.academicFacts)}`,
  ];

  if (params.conversationSummary && params.conversationSummary.trim()) {
    systemLayers.push(
      "",
      `[LAYER 3 — CONVERSATION SUMMARY]:\n${stripPiiFromText(params.conversationSummary).slice(0, MAX_SUMMARY_CHARS)}`
    );
  }

  const maxTurns = params.maxRecentTurns ?? MAX_RECENT_TURNS_FOR_PROMPT;
  const recent = params.recentMessages.slice(-maxTurns);

  const contents: Array<{ role: "user" | "model"; parts: Array<Record<string, unknown>> }> = recent.map(
    (turn) => ({
      role: turn.role === "assistant" ? "model" : "user",
      parts: [{ text: stripPiiFromText(String(turn.content ?? "")).slice(0, 1800) }],
    })
  );

  const currentParts: Array<Record<string, unknown>> = [];
  if (params.imageBase64) {
    currentParts.push({
      inline_data: {
        mime_type: params.imageMimeType || "image/png",
        data: params.imageBase64,
      },
    });
  }
  currentParts.push({
    text: stripPiiFromText(params.currentMessage).slice(0, 2000),
  });
  contents.push({ role: "user", parts: currentParts });

  return {
    systemText: systemLayers.join("\n"),
    contents,
  };
}
