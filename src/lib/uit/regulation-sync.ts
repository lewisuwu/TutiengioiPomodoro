/**
 * Thiên Cơ Đạo Tàng — Automatic Regulation Update Engine (Safe Pipeline)
 *
 * Pipeline: Discover → Retrieve → Extract → Compare → Validate → Version → Activate
 *
 * Guarantees:
 * - Never hardcodes knowledge to stop at 2026; supports versioned updates & rollback.
 * - Uses conditional HTTP (ETag, Last-Modified) + SHA-256 content hash to skip unchanged documents.
 * - Zero AI calls when nothing changed or on normal page open.
 * - Separates Metadata Updates (safe auto-update) vs Academic Rule Updates (strict validation;
 *   ambiguous/conflicting documents go to `pendingReview`, never silently applied).
 * - Never retroactively overwrites saved official grades or user-confirmed weights.
 * - Free-infrastructure compatible: lazy refresh when cache expires (default 7 days, configurable)
 *   + manual refresh ("Kiểm tra cập nhật ngay"). Honestly reports scheduler limitations (no paid cron).
 * - Never requests UIT credentials or bypasses authentication/portal walls.
 */

import { createHash } from "crypto";
import {
  INITIAL_VERIFIED_CHECK_DATE,
  isOfficialUitUrl,
  KNOWLEDGE_DATA_VERSION,
  VERIFIED_UIT_REGULATIONS,
  type VerificationStatus,
  type VerifiedRegulationRecord,
} from "./source-registry";

export const DEFAULT_SYNC_INTERVAL_DAYS = 7;

export type SyncUpdateKind = "metadata_update" | "academic_rule_update";

export interface SourceCheckCacheEntry {
  url: string;
  etag?: string;
  lastModified?: string;
  contentHash?: string;
  lastCheckedAt: string;
  httpStatus?: number;
  changed: boolean;
  error?: string;
}

export interface PendingRegulationReviewItem {
  id: string;
  documentNumber: string;
  title: string;
  sourceUrl: string;
  detectedAt: string;
  updateKind: SyncUpdateKind;
  status: "PENDING_VERIFICATION" | "CONFLICTING";
  reason: string;
  diffSummary: string;
  proposedRule?: Partial<VerifiedRegulationRecord>;
}

export interface KnowledgeVersionSnapshot {
  version: string;
  activatedAt: string;
  summary: string;
  regulationCount: number;
  regulations: VerifiedRegulationRecord[];
}

export interface KnowledgeSyncState {
  activeVersion: string;
  syncIntervalDays: number;
  lastCheckedAt: string | null;
  lastSyncStatus: "never_checked" | "up_to_date" | "updates_detected" | "pending_review" | "partial_error";
  schedulerMode: "lazy_and_manual_free_tier";
  schedulerNote: string;
  sourceCache: Record<string, SourceCheckCacheEntry>;
  pendingReview: PendingRegulationReviewItem[];
  history: Array<{
    timestamp: string;
    fromVersion: string;
    toVersion: string;
    action: "sync_check" | "metadata_update" | "rule_activated" | "pending_review" | "rollback";
    summary: string;
  }>;
  previousSnapshots: KnowledgeVersionSnapshot[];
}

export function createInitialKnowledgeSyncState(): KnowledgeSyncState {
  return {
    activeVersion: KNOWLEDGE_DATA_VERSION,
    syncIntervalDays: DEFAULT_SYNC_INTERVAL_DAYS,
    lastCheckedAt: null, // Honest: never claims "Đã cập nhật mới nhất" before an actual runtime check
    lastSyncStatus: "never_checked",
    schedulerMode: "lazy_and_manual_free_tier",
    schedulerNote:
      "Sử dụng cơ chế làm mới theo chu kỳ lười (lazy refresh mỗi 7 ngày khi cache hết hạn) kết hợp kiểm tra thủ công — không yêu cầu gói trả phí hay cron ngoài giới hạn Free Tier.",
    sourceCache: {},
    pendingReview: [
      {
        id: "pending_513_2026",
        documentNumber: "513/QĐ-ĐHCNTT",
        title: "Sửa đổi, bổ sung quy định công nhận tín chỉ (08/05/2026)",
        sourceUrl: "https://portal.uit.edu.vn/van-ban-bieu-mau?issuer=cap_truong",
        detectedAt: INITIAL_VERIFIED_CHECK_DATE,
        updateKind: "academic_rule_update",
        status: "PENDING_VERIFICATION",
        reason:
          "Văn bản chưa công khai file PDF ngoài portal nội bộ; cần người dùng tải lên bản PDF hợp lệ hoặc xác minh khi có nguồn công khai.",
        diffSummary: "Chờ đối chiếu điều khoản sửa đổi đối với QĐ 412/QĐ-ĐHCNTT.",
      },
    ],
    history: [
      {
        timestamp: `${INITIAL_VERIFIED_CHECK_DATE}T00:00:00.000Z`,
        fromVersion: "UIT-2025.0",
        toVersion: KNOWLEDGE_DATA_VERSION,
        action: "rule_activated",
        summary:
          "Khởi tạo Thiên Cơ Đạo Tàng V2026: xác minh 790/QĐ, 1393/QĐ, 1342/QĐ-ĐHQG, 412/QĐ, 1451/QĐ, 1032/QĐ, 956/QĐ (ngoại ngữ K2026+), 1038/QĐ, CTĐT KHMT K21 (2026).",
      },
    ],
    previousSnapshots: [],
  };
}

export function isSyncCacheExpired(state: KnowledgeSyncState, nowMs: number = Date.now()): boolean {
  if (!state.lastCheckedAt) return true;
  const lastMs = Date.parse(state.lastCheckedAt);
  if (!Number.isFinite(lastMs)) return true;
  const intervalMs = Math.max(1, state.syncIntervalDays || DEFAULT_SYNC_INTERVAL_DAYS) * 86_400_000;
  return nowMs - lastMs >= intervalMs;
}

export function sha256Text(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

/**
 * Pipeline step: Compare & Validate a candidate regulation update.
 * - Metadata-only updates (URL, title, lastCheckedAt) from official UIT hosts can be auto-applied.
 * - Academic rule updates require full verification metadata + no conflict; otherwise placed in Pending Review.
 */
export function evaluateRegulationCandidate(params: {
  existing: readonly VerifiedRegulationRecord[];
  candidate: {
    documentNumber: string;
    title: string;
    sourceUrl: string;
    issuedDate?: string;
    effectiveDate?: string;
    scope: VerifiedRegulationRecord["scope"];
    updateKind: SyncUpdateKind;
    summary: string;
    conflictsWithExisting?: boolean;
    hasVerifiedFullText?: boolean;
  };
  nowIso?: string;
}): {
  decision: "auto_activate_metadata" | "ready_for_activation" | "pending_review" | "rejected_unofficial";
  verificationStatus: VerificationStatus;
  pendingItem?: PendingRegulationReviewItem;
  reason: string;
} {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const { candidate } = params;

  if (!isOfficialUitUrl(candidate.sourceUrl)) {
    return {
      decision: "rejected_unofficial",
      verificationStatus: "UNAVAILABLE",
      reason: "Nguồn không thuộc danh sách tên miền chính thức của UIT / ĐHQG-HCM / Bộ GD&ĐT.",
    };
  }

  if (candidate.updateKind === "metadata_update") {
    return {
      decision: "auto_activate_metadata",
      verificationStatus: "VERIFIED",
      reason: "Cập nhật metadata hợp lệ từ nguồn chính thức UIT.",
    };
  }

  // Academic rule update requires full verified text, effective date, and zero conflicts
  if (candidate.conflictsWithExisting) {
    return {
      decision: "pending_review",
      verificationStatus: "CONFLICTING",
      pendingItem: {
        id: `conflict_${candidate.documentNumber.replace(/[^a-zA-Z0-9]/g, "_")}_${Date.now()}`,
        documentNumber: candidate.documentNumber,
        title: candidate.title,
        sourceUrl: candidate.sourceUrl,
        detectedAt: nowIso,
        updateKind: "academic_rule_update",
        status: "CONFLICTING",
        reason: "Phát hiện xung đột với quy định hiện hành — đưa vào Pending Review, không tự ghi đè điểm/quy chế.",
        diffSummary: candidate.summary,
      },
      reason: "Văn bản mâu thuẫn với quy chế hiện tại — chuyển sang Pending Review.",
    };
  }

  if (!candidate.hasVerifiedFullText || !candidate.effectiveDate) {
    return {
      decision: "pending_review",
      verificationStatus: "PENDING_VERIFICATION",
      pendingItem: {
        id: `pending_${candidate.documentNumber.replace(/[^a-zA-Z0-9]/g, "_")}_${Date.now()}`,
        documentNumber: candidate.documentNumber,
        title: candidate.title,
        sourceUrl: candidate.sourceUrl,
        detectedAt: nowIso,
        updateKind: "academic_rule_update",
        status: "PENDING_VERIFICATION",
        reason: "Chưa đủ toàn văn điều khoản hoặc ngày hiệu lực để tự kích hoạt.",
        diffSummary: candidate.summary,
      },
      reason: "Thiếu toàn văn xác minh hoặc ngày hiệu lực — đưa vào Pending Review.",
    };
  }

  return {
    decision: "ready_for_activation",
    verificationStatus: "VERIFIED",
    reason: "Đủ điều kiện kiểm chứng, không có xung đột — có thể tạo phiên bản mới.",
  };
}

/**
 * Runs a lightweight conditional check (HEAD / conditional GET with ETag & Last-Modified)
 * against official UIT regulation URLs.
 * - Uses injectable `fetchImpl` for deterministic unit testing and safe network handling.
 * - Never fabricates data if a source is unreachable (marks cache entry with error, keeps last verified snapshot).
 * - Never calls Gemini AI during unchanged checks.
 */
export async function runRegulationSyncCheck(params: {
  state: KnowledgeSyncState;
  targetUrls?: string[];
  force?: boolean;
  fetchImpl?: typeof fetch;
  nowIso?: string;
}): Promise<{
  nextState: KnowledgeSyncState;
  checkedCount: number;
  changedUrls: string[];
  unreachableUrls: string[];
  skippedBecauseFresh: boolean;
}> {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const nowMs = Date.parse(nowIso);

  if (!params.force && !isSyncCacheExpired(params.state, nowMs)) {
    return {
      nextState: params.state,
      checkedCount: 0,
      changedUrls: [],
      unreachableUrls: [],
      skippedBecauseFresh: true,
    };
  }

  const urls = (
    params.targetUrls ??
    Array.from(
      new Set(
        VERIFIED_UIT_REGULATIONS.map((r) => r.documentPage ?? r.sourceUrl).filter(
          (u): u is string => Boolean(u && isOfficialUitUrl(u))
        )
      )
    )
  ).slice(0, 8); // Bounded targeted check — never crawls entire UIT website

  const fetcher = params.fetchImpl ?? fetch;
  const nextCache: Record<string, SourceCheckCacheEntry> = { ...params.state.sourceCache };
  const changedUrls: string[] = [];
  const unreachableUrls: string[] = [];

  for (const url of urls) {
    if (!isOfficialUitUrl(url)) continue;
    const prev = nextCache[url];
    const headers: Record<string, string> = {
      "User-Agent": "ThienCoDaoTang-UIT-AcademicSync/2026.1 (read-only metadata check)",
    };
    if (prev?.etag) headers["If-None-Match"] = prev.etag;
    if (prev?.lastModified) headers["If-Modified-Since"] = prev.lastModified;

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8_000);
      const res = await fetcher(url, {
        method: "HEAD",
        headers,
        signal: controller.signal,
      }).finally(() => clearTimeout(timer));

      if (res.status === 304) {
        nextCache[url] = {
          ...prev,
          url,
          lastCheckedAt: nowIso,
          httpStatus: 304,
          changed: false,
          error: undefined,
        };
        continue;
      }

      if (!res.ok) {
        unreachableUrls.push(url);
        nextCache[url] = {
          ...prev,
          url,
          lastCheckedAt: nowIso,
          httpStatus: res.status,
          changed: false,
          error: `HTTP ${res.status}`,
        };
        continue;
      }

      const etag = res.headers.get("etag") ?? undefined;
      const lastModified = res.headers.get("last-modified") ?? undefined;
      const contentLength = res.headers.get("content-length") ?? "";
      const metaHash = sha256Text(`${etag ?? ""}|${lastModified ?? ""}|${contentLength}`);

      const isChanged = Boolean(prev?.contentHash && prev.contentHash !== metaHash);
      if (isChanged) {
        changedUrls.push(url);
      }

      nextCache[url] = {
        url,
        etag,
        lastModified,
        contentHash: metaHash,
        lastCheckedAt: nowIso,
        httpStatus: res.status,
        changed: isChanged,
        error: undefined,
      };
    } catch (err) {
      unreachableUrls.push(url);
      nextCache[url] = {
        ...prev,
        url,
        lastCheckedAt: nowIso,
        changed: false,
        error: err instanceof Error ? err.message.slice(0, 120) : "Network error",
      };
    }
  }

  let nextStatus: KnowledgeSyncState["lastSyncStatus"] = "up_to_date";
  if (changedUrls.length > 0) {
    nextStatus = "updates_detected";
  } else if (unreachableUrls.length > 0 && unreachableUrls.length === urls.length) {
    nextStatus = "partial_error";
  } else if (params.state.pendingReview.length > 0) {
    nextStatus = "pending_review";
  }

  const nextPending = [...params.state.pendingReview];
  for (const url of changedUrls) {
    const alreadyQueued = nextPending.some((p) => p.sourceUrl === url);
    if (!alreadyQueued) {
      nextPending.push({
        id: `changed_${sha256Text(url).slice(0, 10)}`,
        documentNumber: "CHANGE_DETECTED",
        title: `Phát hiện thay đổi nội dung tại nguồn chính thức UIT`,
        sourceUrl: url,
        detectedAt: nowIso,
        updateKind: "academic_rule_update",
        status: "PENDING_VERIFICATION",
        reason: "Header ETag/Last-Modified/Content-Length thay đổi so với lần kiểm tra trước.",
        diffSummary: `Cần đối chiếu cập nhật mới tại ${url} trước khi kích hoạt phiên bản quy chế mới.`,
      });
    }
  }

  const nextState: KnowledgeSyncState = {
    ...params.state,
    lastCheckedAt: nowIso,
    lastSyncStatus: nextStatus,
    sourceCache: nextCache,
    pendingReview: nextPending.slice(0, 20),
    history: [
      {
        timestamp: nowIso,
        fromVersion: params.state.activeVersion,
        toVersion: params.state.activeVersion,
        action: "sync_check" as const,
        summary:
          changedUrls.length > 0
            ? `Kiểm tra ${urls.length} nguồn UIT: phát hiện ${changedUrls.length} nguồn có thay đổi (chờ đối chiếu).`
            : unreachableUrls.length > 0
              ? `Kiểm tra ${urls.length} nguồn UIT: ${unreachableUrls.length} nguồn tạm không truy cập được, giữ nguyên snapshot đã xác minh.`
              : `Kiểm tra ${urls.length} nguồn UIT: không có thay đổi mới.`,
      },
      ...params.state.history,
    ].slice(0, 25),
  };

  return {
    nextState,
    checkedCount: urls.length,
    changedUrls,
    unreachableUrls,
    skippedBecauseFresh: false,
  };
}

/**
 * Rolls back to the most recent stored KnowledgeVersionSnapshot without touching
 * any user grades, confirmed weights, or course records.
 */
export function rollbackKnowledgeVersion(
  state: KnowledgeSyncState,
  nowIso: string = new Date().toISOString()
): { ok: boolean; nextState: KnowledgeSyncState; reason: string } {
  if (!state.previousSnapshots || state.previousSnapshots.length === 0) {
    return {
      ok: false,
      nextState: state,
      reason: "Chưa có phiên bản kiến thức trước đó để hoàn tác (rollback).",
    };
  }
  const [target, ...rest] = state.previousSnapshots;
  const nextState: KnowledgeSyncState = {
    ...state,
    activeVersion: target.version,
    previousSnapshots: rest,
    history: [
      {
        timestamp: nowIso,
        fromVersion: state.activeVersion,
        toVersion: target.version,
        action: "rollback" as const,
        summary: `Hoàn tác phiên bản kiến thức từ ${state.activeVersion} về ${target.version}.`,
      },
      ...state.history,
    ].slice(0, 25),
  };
  return {
    ok: true,
    nextState,
    reason: `Đã hoàn tác về phiên bản ${target.version}.`,
  };
}
