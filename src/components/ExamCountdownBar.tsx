"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { getVietnamDateKey, type ExamDeadlineItem } from "@/lib/realms";
import { load } from "@/lib/study16";
import {
  CalendarClock,
  Check,
  ChevronDown,
  ChevronUp,
  FileUp,
  ListChecks,
  Plus,
  Trash2,
} from "lucide-react";
import { SubjectBadgeIcon } from "./SubjectBadgeIcon";
import { SmartCalendarImportPanel } from "./SmartCalendarImportPanel";

interface ExamCountdownBarProps {
  userId: string;
  today: string; // YYYY-MM-DD (Asia/Ho_Chi_Minh)
  savedDeadlines?: ExamDeadlineItem[];
  savedEnrolledCoursesText?: string;
  onPersistDeadlines: (next: ExamDeadlineItem[], enrolledCoursesText?: string, alreadySaved?: boolean) => void;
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

function sortDeadlines(list: ExamDeadlineItem[]): ExamDeadlineItem[] {
  return [...list].sort((a, b) => {
    const d = a.date.localeCompare(b.date);
    if (d !== 0) return d;
    const t = (a.examTime ?? "").localeCompare(b.examTime ?? "");
    if (t !== 0) return t;
    return a.name.localeCompare(b.name, "vi");
  });
}

export const ExamCountdownBar = React.memo(function ExamCountdownBar({
  userId,
  today: initialToday,
  savedDeadlines,
  savedEnrolledCoursesText,
  onPersistDeadlines,
}: ExamCountdownBarProps) {
  const [liveToday, setLiveToday] = useState<string>(() => initialToday || getVietnamDateKey());

  // Automatically refresh Vietnam date key when crossing 00:00 Asia/Ho_Chi_Minh
  useEffect(() => {
    setLiveToday(initialToday || getVietnamDateKey());
    const timer = window.setInterval(() => {
      const nextDay = getVietnamDateKey();
      setLiveToday((prev) => (prev === nextDay ? prev : nextDay));
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [initialToday]);

  // Keep legacy local-only tasks until the next explicit save migrates them.
  // A server refresh used to immediately undo the initial union.
  const [legacy] = useState(() => {
    const known = new Set(savedDeadlines?.map(t => t.id));
    return readLocalTasks(userId).filter(t => !known.has(t.id));
  });
  const [items, setItems] = useState(() => sortDeadlines([...legacy, ...(savedDeadlines ?? [])]));

  const [expanded, setExpanded] = useState(false);
  const [drawerTab, setDrawerTab] = useState<"list" | "import">("list");
  const [codeDraft, setCodeDraft] = useState("");
  const [nameDraft, setNameDraft] = useState("");
  const [dateDraft, setDateDraft] = useState("");

  // Sync if server preferences arrive/update
  useEffect(() => {
    if (!Array.isArray(savedDeadlines)) return;
    setItems((prev) => {
      const ids = new Set(savedDeadlines.map(t => t.id));
      const remaining = legacy.filter(t => !ids.has(t.id) && prev.some(x => x.id === t.id));
      const sorted = sortDeadlines([...remaining, ...savedDeadlines]);
      if (JSON.stringify(prev) === JSON.stringify(sorted)) return prev;
      writeLocalTasks(userId, sorted);
      return sorted;
    });
  }, [savedDeadlines, userId, legacy]);

  // Listen to live sync events from ExpandedVisuals (Học phủ)
  useEffect(() => {
    const onSync = (e: Event) => {
      const detail = (e as CustomEvent<{ owner?: string; tasks?: ExamDeadlineItem[] }>).detail;
      if (detail?.owner && detail.owner !== userId) return;
      if (Array.isArray(detail?.tasks)) {
        setItems(sortDeadlines(detail.tasks));
      } else {
        setItems(sortDeadlines(readLocalTasks(userId)));
      }
    };
    window.addEventListener("deadlines16", onSync);
    return () => window.removeEventListener("deadlines16", onSync);
  }, [userId]);

  const commit = useCallback(
    (next: ExamDeadlineItem[], persistToServer = true, enrolledText?: string) => {
      const sorted = sortDeadlines(next);
      setItems(sorted);
      writeLocalTasks(userId, sorted);
      window.dispatchEvent(
        new CustomEvent("deadlines16", { detail: { owner: userId, tasks: sorted } })
      );
      if (persistToServer) {
        onPersistDeadlines(sorted, enrolledText);
      }
    },
    [userId, onPersistDeadlines]
  );

  // Called after /api/smart-calendar/import or /commit has already saved to Neon PostgreSQL
  const handleSmartImportSaved = useCallback(
    (next: ExamDeadlineItem[], enrolledText?: string) => {
      // Already persisted in DB by server API; update client state & notify parent/sibling panels
      const ids = new Set(next.map(t => t.id));
      const remaining = legacy.filter(t => !ids.has(t.id) && items.some(x => x.id === t.id));
      const combined = sortDeadlines([...remaining, ...next]);
      commit(combined, false);
      onPersistDeadlines(combined, enrolledText, !remaining.length);
    },
    [commit, onPersistDeadlines, legacy, items]
  );

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = nameDraft.trim();
    const cleanedCode = codeDraft.trim().toUpperCase().slice(0, 24);
    if (!cleaned || !dateDraft) return;
    const id =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `ex_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    commit([
      ...items,
      {
        id,
        name: cleaned.slice(0, 120),
        courseCode: cleanedCode || undefined,
        date: dateDraft,
        done: false,
        source: "manual",
        kind: cleanedCode ? "exam" : "event",
        updatedAt: new Date().toISOString(),
      },
    ]);
    setCodeDraft("");
    setNameDraft("");
    setDateDraft("");
  }

  const upcoming = useMemo(
    () =>
      items
        .filter((t) => !t.done)
        .map((t) => ({ ...t, left: daysBetween(liveToday, t.date) }))
        .sort((a, b) => {
          // Prioritize today & upcoming (>= 0) over past overdue (< 0) if any upcoming exists
          const aPast = a.left < 0 ? 1 : 0;
          const bPast = b.left < 0 ? 1 : 0;
          if (aPast !== bPast) return aPast - bPast;
          return a.left - b.left;
        }),
    [items, liveToday]
  );

  const primary = upcoming[0] ?? null;

  const urgencyClass = !primary
    ? "is-empty"
    : primary.left < 0
      ? "is-overdue"
      : primary.left === 0
        ? "is-today"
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
            {primary ? (
              <SubjectBadgeIcon
                courseCode={primary.courseCode}
                name={primary.name}
                kind={primary.kind}
                size={15}
              />
            ) : (
              <CalendarClock size={15} />
            )}
          </span>
          {primary ? (
            <div className="exam-countdown-copy">
              <span className="exam-countdown-pill">
                {primary.left < 0
                  ? `Đã qua ${Math.abs(primary.left)} ngày`
                  : primary.left === 0
                    ? "Hôm nay!"
                    : `Còn ${primary.left} ngày`}
              </span>
              {primary.courseCode && (
                <span className="exam-code-badge font-mono">{primary.courseCode}</span>
              )}
              <span className="exam-countdown-text">
                {primary.left > 0
                  ? `nữa là tới ${primary.name}`
                  : primary.left === 0
                    ? `tới lịch ${primary.name}`
                    : primary.name}
              </span>
              <span className="exam-countdown-date font-mono">
                ({formatVnDate(primary.date)}
                {primary.examTime ? ` · ${primary.examTime}` : ""}
                {primary.room ? ` · ${primary.room}` : ""})
              </span>
              {upcoming.length > 1 && (
                <span className="exam-countdown-more">+{upcoming.length - 1} lịch khác</span>
              )}
            </div>
          ) : (
            <span className="exam-countdown-placeholder">
              <strong>Thiên Đạo Học Lịch</strong>: Chưa có kỳ thi / sự kiện sắp tới
            </span>
          )}
        </div>

        <div className="exam-countdown-head-actions">
          <button
            type="button"
            className="btn btn-ghost btn-sm exam-countdown-import-shortcut"
            onClick={() => {
              setExpanded(true);
              setDrawerTab("import");
            }}
            id="btn-open-smart-import"
            title="Nhập lịch thi từ Excel, CSV, PDF hoặc ảnh chụp"
          >
            <FileUp size={13} />
            Nhập lịch
          </button>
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
                <ChevronDown size={14} />
                Học Lịch
              </>
            )}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="exam-countdown-drawer">
          <div className="smart-cal-drawer-header">
            <div className="smart-cal-title-block">
              <strong className="smart-cal-heading">Thiên Đạo Học Lịch</strong>
              <span className="smart-cal-sub font-mono">Giờ VN · {formatVnDate(liveToday)}</span>
            </div>
            <div className="smart-cal-tabs" role="tablist" aria-label="Chế độ Thiên Đạo Học Lịch">
              <button
                type="button"
                role="tab"
                aria-selected={drawerTab === "list"}
                className={`smart-cal-tab ${drawerTab === "list" ? "is-active" : ""}`}
                onClick={() => setDrawerTab("list")}
                id="tab-smart-cal-list"
              >
                <ListChecks size={13} />
                Lịch thi ({items.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={drawerTab === "import"}
                className={`smart-cal-tab ${drawerTab === "import" ? "is-active" : ""}`}
                onClick={() => setDrawerTab("import")}
                id="tab-smart-cal-import"
              >
                <FileUp size={13} />
                Nhập tài liệu (AI)
              </button>
            </div>
          </div>

          {drawerTab === "import" ? (
            <SmartCalendarImportPanel
              initialEnrolledCoursesText={savedEnrolledCoursesText}
              onSavedDeadlines={handleSmartImportSaved}
            />
          ) : (
            <>
              <form
                className="exam-add-form"
                onSubmit={handleAdd}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.stopPropagation();
                }}
              >
                <input
                  type="text"
                  className="input exam-input-code font-mono"
                  placeholder="Mã môn (vd: IT3080)"
                  maxLength={24}
                  value={codeDraft}
                  onChange={(e) => setCodeDraft(e.target.value)}
                  aria-label="Mã môn học (tùy chọn)"
                />
                <input
                  type="text"
                  className="input exam-input-name"
                  placeholder="Tên kỳ thi / sự kiện..."
                  maxLength={120}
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
                <button type="submit" className="btn btn-primary btn-sm" id="btn-exam-manual-add">
                  <Plus size={14} />
                  Thêm
                </button>
              </form>

              {items.length > 0 ? (
                <div className="exam-list" id="exam-deadline-list">
                  {items.map((item) => {
                    const left = daysBetween(liveToday, item.date);
                    const stateClass = item.done
                      ? "is-done"
                      : left < 0
                        ? "is-past"
                        : left === 0
                          ? "is-today"
                          : left <= 3
                            ? "is-urgent"
                            : "is-upcoming";

                    return (
                      <div key={item.id} className={`exam-list-item ${stateClass}`}>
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

                        <span className="exam-subject-icon" aria-hidden="true">
                          <SubjectBadgeIcon
                            courseCode={item.courseCode}
                            name={item.name}
                            kind={item.kind}
                            size={14}
                          />
                        </span>

                        <div className="exam-item-body">
                          <div className="exam-item-title-row">
                            {item.courseCode && (
                              <span className="exam-code-badge font-mono">{item.courseCode}</span>
                            )}
                            <span className="exam-item-name">{item.name}</span>
                            {item.classCode && (
                              <span className="exam-meta-chip font-mono">Lớp {item.classCode}</span>
                            )}
                          </div>
                          {(item.examTime || item.room || item.examFormat || item.note) && (
                            <div className="exam-item-submeta">
                              {item.examTime && <span>Giờ: {item.examTime}</span>}
                              {item.room && <span>Phòng: {item.room}</span>}
                              {item.examFormat && <span>{item.examFormat}</span>}
                              {item.note && <span>{item.note}</span>}
                            </div>
                          )}
                        </div>

                        <span className={`exam-item-status font-mono ${stateClass}`}>
                          {formatVnDate(item.date)} ·{" "}
                          {item.done
                            ? "Đã xong"
                            : left < 0
                              ? `Đã qua ${Math.abs(left)} ngày`
                              : left === 0
                                ? "Hôm nay"
                                : `Còn ${left} ngày`}
                        </span>

                        <button
                          type="button"
                          className="btn btn-ghost btn-sm icon-only-btn"
                          onClick={() => commit(items.filter((x) => x.id !== item.id))}
                          title="Xóa lịch"
                          aria-label={`Xóa ${item.name}`}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="exam-empty-note">
                  Thêm thủ công hoặc chuyển sang tab <strong>Nhập tài liệu (AI)</strong> để tự động dò lịch thi từ Excel, CSV, PDF hay ảnh chụp.
                </p>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
});
