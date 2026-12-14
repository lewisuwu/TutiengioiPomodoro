import { INITIAL_VERIFIED_CHECK_DATE, KNOWLEDGE_DATA_VERSION, type VerifiedRegulationRecord } from "./source-registry";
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
        id: "pending_transition_2026",
        documentNumber: "56/2026/TT-BGDĐT",
        title: "Xác nhận áp dụng Điều 27 cho từng chương trình K2026",
        sourceUrl: "https://datafiles.chinhphu.vn/cpp/files/vbpq/2026/7/56-bgddt.signed.pdf",
        detectedAt: INITIAL_VERIFIED_CHECK_DATE,
        updateKind: "academic_rule_update",
        status: "PENDING_VERIFICATION",
        reason:
          "Cần đối chiếu ngày thông báo tuyển sinh và quy chế nội bộ UIT áp dụng cho chương trình.",
        diffSummary: "Giữ mô phỏng theo QĐ 790 trong khi chờ xác minh.",
      },
    ],
    history: [
      {
        timestamp: `${INITIAL_VERIFIED_CHECK_DATE}T00:00:00.000Z`,
        fromVersion: "UIT-2026.1",
        toVersion: KNOWLEDGE_DATA_VERSION,
        action: "rule_activated",
        summary:
          "Xác minh QĐ 513 và điều khoản chuyển tiếp TT 56. Rà soát hiệu lực từng nguồn.",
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

