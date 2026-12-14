"use client";

import React, { useEffect, useMemo, useState } from "react";
import type { ExamDeadlineItem } from "@/lib/realms";
import { load } from "@/lib/study16";
import { CalendarClock, Check, ChevronDown, ChevronUp, Plus, Trash2 } from "lucide-react";

interface ExamCountdownBarProps {
  userId: string;
  today: string; // YYYY-MM-DD
  savedDeadlines?: ExamDeadlineItem[];
  onPersistDeadlines: (next: ExamDeadlineItem[]) => void;
}

function readLocalTasks(userId: string): ExamDeadlineItem[] {
  const saved = load<{ tasks?: ExamDeadlineItem[] }>("v16." + userId, {});
  return Array.isArray(saved.tasks) ? saved.tasks : [];
}

function writeLocalTasks(userId: string, tasks: ExamDeadlineItem[]) {
  try {
    const key = "v16." + userId;
    const prev = load<Record<string, unknown>>(key, {});
    localStorage.setItem(key, JSON.stringify({ ...prev, tasks }));
  } catch {
    // ignore storage errors
  }
}

function daysBetween(today: string, target: string): number {
  const t1 = Date.parse(today + "T00:00:00Z");
  const t2 = Date.parse(target + "T00:00:00Z");
  if (!Number.isFinite(t1) || !Number.isFinite(t2)) return 0;
  return Math.round((t2 - t1) / 86400000);
}

function formatVnDate(iso: string): string {
  const parts = iso.split("-");
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}`;
}

export const ExamCountdownBar = React.memo(function ExamCountdownBar({
  userId,
  today,
  savedDeadlines,
  onPersistDeadlines,
}: ExamCountdownBarProps) {
  const [items, setItems] = useState<ExamDeadlineItem[]>(() => {
    const local = readLocalTasks(userId);
    if (Array.isArray(savedDeadlines) && savedDeadlines.length > 0) {
      // Merge server + local unique by id
      const merged = new Map<string, ExamDeadlineItem>();
      for (const t of local) merged.set(t.id, t);
      for (const t of savedDeadlines) merged.set(t.id, t);
      return Array.from(merged.values()).sort((a, b) => a.date.localeCompare(b.date));
    }
    return local.sort((a, b) => a.date.localeCompare(b.date));
  });

  const [expanded, setExpanded] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [dateDraft, setDateDraft] = useState("");

  // Sync if server preferences arrive/update
  useEffect(() => {
    if (!Array.isArray(savedDeadlines)) return;
    setItems((prev) => {
      const sigPrev = JSON.stringify(prev);
      const sorted = [...savedDeadlines].sort((a, b) => a.date.localeCompare(b.date));
      if (sorted.length === 0 && prev.length > 0) return prev;
      const sigNext = JSON.stringify(sorted);
      if (sigPrev === sigNext) return prev;
      writeLocalTasks(userId, sorted);
      return sorted;
    });
  }, [savedDeadlines, userId]);

  // Listen to live sync events from ExpandedVisuals (Học phủ)
  useEffect(() => {
    const onSync = (e: Event) => {
      const detail = (e as CustomEvent<{ owner?: string; tasks?: ExamDeadlineItem[] }>).detail;
      if (detail?.owner && detail.owner !== userId) return;
      if (Array.isArray(detail?.tasks)) {
        setItems([...detail.tasks].sort((a, b) => a.date.localeCompare(b.date)));
      } else {
        setItems(readLocalTasks(userId).sort((a, b) => a.date.localeCompare(b.date)));
      }
    };
    window.addEventListener("deadlines16", onSync);
    return () => window.removeEventListener("deadlines16", onSync);
  }, [userId]);

  function commit(next: ExamDeadlineItem[]) {
    const sorted = [...next].sort((a, b) => a.date.localeCompare(b.date));
    setItems(sorted);
    writeLocalTasks(userId, sorted);
    window.dispatchEvent(
      new CustomEvent("deadlines16", { detail: { owner: userId, tasks: sorted } })
    );
    onPersistDeadlines(sorted);
  }

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = nameDraft.trim();
    if (!cleaned || !dateDraft) return;
    const id =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `ex_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    commit([...items, { id, name: cleaned.slice(0, 100), date: dateDraft, done: false }]);
    setNameDraft("");
    setDateDraft("");
  }

  const upcoming = useMemo(
    () =>
      items
        .filter((t) => !t.done)
        .map((t) => ({ ...t, left: daysBetween(today, t.date) }))
        .sort((a, b) => a.left - b.left),
    [items, today]
  );

  const primary = upcoming[0] ?? null;

  const urgencyClass = !primary
    ? "is-empty"
    : primary.left < 0
      ? "is-overdue"
      : primary.left <= 3
        ? "is-urgent"
        : primary.left <= 7
          ? "is-soon"
          : "is-calm";

  return (
    <div className={`exam-countdown-dock ${urgencyClass}`} id="exam-countdown-dock">
      <div className="exam-countdown-row">
        <div className="exam-countdown-main">
          <span className="exam-countdown-icon" aria-hidden="true">
            <CalendarClock size={15} />
          </span>
          {primary ? (
            <div className="exam-countdown-copy">
              <span className="exam-countdown-pill">
                {primary.left < 0
                  ? `Trễ ${Math.abs(primary.left)} ngày`
                  : primary.left === 0
                    ? "Hôm nay!"
                    : `Còn ${primary.left} ngày`}
              </span>
              <span className="exam-countdown-text">
                {primary.left > 0
                  ? `nữa là tới ${primary.name}`
                  : primary.left === 0
                    ? `tới hạn ${primary.name}`
                    : `${primary.name}`}
              </span>
              <span className="exam-countdown-date font-mono">
                ({formatVnDate(primary.date)})
              </span>
              {upcoming.length > 1 && (
                <span className="exam-countdown-more">
                  +{upcoming.length - 1} lịch khác
                </span>
              )}
            </div>
          ) : (
            <span className="exam-countdown-placeholder">
              Lịch thi & hạn nộp: Chưa có lịch sắp tới
            </span>
          )}
        </div>

        <button
          type="button"
          className="btn btn-ghost btn-sm exam-countdown-toggle"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          id="btn-toggle-exam-dock"
        >
          {expanded ? (
            <>
              <ChevronUp size={14} />
              Thu gọn
            </>
          ) : (
            <>
              {primary ? <ChevronDown size={14} /> : <Plus size={14} />}
              {primary ? "Lịch thi" : "Thêm lịch thi"}
            </>
          )}
        </button>
      </div>

      {expanded && (
        <div className="exam-countdown-drawer">
          <form className="exam-add-form" onSubmit={handleAdd}>
            <input
              type="text"
              className="input exam-input-name"
              placeholder="Tên kỳ thi / hạn nộp (vd: Thi Giải Tích)..."
              maxLength={100}
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              required
            />
            <input
              type="date"
              className="input exam-input-date"
              aria-label="Ngày thi"
              value={dateDraft}
              onChange={(e) => setDateDraft(e.target.value)}
              required
            />
            <button type="submit" className="btn btn-primary btn-sm">
              <Plus size={14} />
              Thêm
            </button>
          </form>

          {items.length > 0 ? (
            <div className="exam-list">
              {items.map((item) => {
                const left = daysBetween(today, item.date);
                return (
                  <div
                    key={item.id}
                    className={`exam-list-item ${item.done ? "is-done" : ""}`}
                  >
                    <button
                      type="button"
                      className={`exam-check-btn ${item.done ? "is-checked" : ""}`}
                      onClick={() =>
                        commit(
                          items.map((x) =>
                            x.id === item.id ? { ...x, done: !x.done } : x
                          )
                        )
                      }
                      aria-label={item.done ? "Bỏ đánh dấu xong" : "Đánh dấu đã xong"}
                    >
                      {item.done && <Check size={12} />}
                    </button>
                    <span className="exam-item-name">{item.name}</span>
                    <span className="exam-item-meta font-mono">
                      {formatVnDate(item.date)} ·{" "}
                      {item.done
                        ? "Đã xong"
                        : left < 0
                          ? `Trễ ${Math.abs(left)} ngày`
                          : left === 0
                            ? "Hôm nay"
                            : `Còn ${left} ngày`}
                    </span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm icon-only-btn"
                      onClick={() => commit(items.filter((x) => x.id !== item.id))}
                      title="Xóa lịch"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="exam-empty-note">
              Thêm lịch thi hoặc hạn nộp bài tập để đếm ngược ngay dưới thanh âm thanh!
            </p>
          )}
        </div>
      )}
    </div>
  );
});
