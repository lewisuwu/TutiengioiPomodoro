
"use client";

import React, { useEffect, useMemo, useState } from "react";
import type { Entry } from "@/lib/study16";
import {
  Activity, BarChart3, Calendar, CalendarDays, Clock3, Download, Flame, RefreshCw,
  Sparkles, Target, Trophy, Zap,
} from "lucide-react";

type PeriodMode = "day" | "month" | "year";

interface ProgressStatsPanelProps {
  userId: string;
  today: string;
  revision?: string;
  externalRows?: Entry[];
  compact?: boolean;
  streakDays?: number;
  currentExp?: number;
  realmName?: string;
  totalFocusMinutes?: number;
  totalCompletedSessions?: number;
}

interface StatRow {
  key: string;
  label: string;
  sessions: number;
  minutes: number;
  activeDays: number;
}

function formatHours(minutes: number): string {
  if (minutes <= 0) return "0p";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}p`;
  if (m === 0) return `${h}g`;
  return `${h}g ${m}p`;
}

// Định dạng thời lượng ngắn cho danh sách phiên học gần đây.
function formatShort(minutes: number): string {
  if (minutes <= 0) return "0p";
  if (minutes < 60) return `${minutes}p`;

  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;

  return remainingMinutes === 0
    ? `${hours}g`
    : `${hours}g ${remainingMinutes}p`;
}

function sessionLabel(item: Entry): string {
  const subject = item.subject?.trim();
  if (subject) return subject;
  const code = item.code?.trim() ?? "";
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(code);
  return isUuid ? "Môn học" : code || "Phiên tập trung";
}

function downloadStatsCsv(mode: PeriodMode, periodLabel: string, rows: StatRow[]) {
  const modeLabel = mode === "day" ? "Ngày" : mode === "month" ? "Tháng" : "Năm";
  const cells = [
    [modeLabel, "Số phiên", "Tổng phút", "Quy đổi giờ", "Số ngày hoạt động"],
    ...rows.map((r) => [
      r.label,
      String(r.sessions),
      String(r.minutes),
      formatHours(r.minutes),
      String(r.activeDays),
    ]),
  ];

  const csv = cells
    .map((row) =>
      row
        .map((v) => '"' + (/^[\s]*[+=@-]/.test(v) ? "'" : "") + v.replaceAll('"', '""') + '"')
        .join(",")
    )
    .join("\r\n");

  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(["\uFEFFsep=,\r\n", csv], { type: "text/csv;charset=utf-8" })
  );
  a.download = `Thong-ke-${mode}-${periodLabel}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}

export const ProgressStatsPanel = React.memo(function ProgressStatsPanel({
  userId,
  today,
  revision = "",
  externalRows,
  compact = false,
  streakDays,
  currentExp,
  realmName,
  totalFocusMinutes,
  totalCompletedSessions,
}: ProgressStatsPanelProps) {
  const [mode, setMode] = useState<PeriodMode>("day");
  const [chartRange, setChartRange] = useState<"7" | "14" | "30" | "90" | "all">("14");
  const [selectedMonth, setSelectedMonth] = useState(() => today.slice(0, 7));
  const [selectedYear, setSelectedYear] = useState(() => today.slice(0, 4));
  const [fetchedRows, setFetchedRows] = useState<Entry[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  const [dailyGoal, setDailyGoal] = useState(400);
  const [goalDraft, setGoalDraft] = useState("400");
  const [goalSaving, setGoalSaving] = useState(false);
  const [profileStats, setProfileStats] = useState<{ streakDays: number; currentExp: number; realmName: string } | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    fetch("/api/auth/me", { signal: ctrl.signal, cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const profile = data?.user;
        if (!ctrl.signal.aborted && profile) {
          setProfileStats({
            streakDays: Number.isFinite(Number(profile.streakDays)) ? Math.max(0, Number(profile.streakDays)) : 0,
            currentExp: Number.isFinite(Number(profile.currentExp)) ? Number(profile.currentExp) : 0,
            realmName: typeof profile.realm?.fullName === "string" ? profile.realm.fullName : "Phàm Nhân",
          });
          const saved = Number(profile.preferences?.dailyGoalMinutes);
          if (Number.isFinite(saved) && saved >= 1) {
            const safe = Math.min(1440, Math.round(saved));
            setDailyGoal(safe);
            setGoalDraft(String(safe));
          }
        }
      })
      .catch(() => {});
    return () => ctrl.abort();
  }, [userId]);

  useEffect(() => {
    if (externalRows) return;

    const ctrl = new AbortController();
    setLoading(true);
    setError(false);

    fetch("/api/study", { signal: ctrl.signal, cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error("Failed");
        const data = await res.json();

        if (!ctrl.signal.aborted) {
          setFetchedRows(Array.isArray(data.rows) ? data.rows : []);
        }
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setError(true);
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });

    return () => ctrl.abort();
  }, [externalRows, revision, reloadTick]);

  const rows = externalRows ?? fetchedRows ?? [];

  const availableYears = useMemo(() => {
    const yrs = new Set<string>([today.slice(0, 4)]);

    for (const r of rows) {
      if (r.date && r.date.length >= 4) yrs.add(r.date.slice(0, 4));
    }

    return Array.from(yrs).sort((a, b) => b.localeCompare(a));
  }, [rows, today]);

  const tableRows: StatRow[] = useMemo(() => {
    if (mode === "day") {
      const map = new Map<string, { sessions: number; minutes: number }>();

      for (const r of rows) {
        if (!r.date.startsWith(selectedMonth)) continue;

        const cur = map.get(r.date) ?? { sessions: 0, minutes: 0 };
        cur.sessions += 1;
        cur.minutes += r.minutes;
        map.set(r.date, cur);
      }

      if (today.startsWith(selectedMonth) && !map.has(today)) {
        map.set(today, { sessions: 0, minutes: 0 });
      }

      return Array.from(map.entries())
        .sort(([a], [b]) => b.localeCompare(a))
        .map(([date, v]) => ({
          key: date,
          label:
            date === today
              ? `${date.slice(8, 10)}/${date.slice(5, 7)} (Nay)`
              : `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`,
          sessions: v.sessions,
          minutes: v.minutes,
          activeDays: v.minutes > 0 ? 1 : 0,
        }));
    }

    if (mode === "month") {
      const monthBuckets = Array.from({ length: 12 }, (_, idx) => {
        const mm = String(idx + 1).padStart(2, "0");

        return {
          key: `${selectedYear}-${mm}`,
          label: `Tháng ${idx + 1}/${selectedYear}`,
          sessions: 0,
          minutes: 0,
          daysSet: new Set<string>(),
        };
      });

      for (const r of rows) {
        if (!r.date.startsWith(selectedYear + "-")) continue;

        const mIdx = Number(r.date.slice(5, 7)) - 1;

        if (mIdx >= 0 && mIdx < 12) {
          monthBuckets[mIdx].sessions += 1;
          monthBuckets[mIdx].minutes += r.minutes;
          monthBuckets[mIdx].daysSet.add(r.date);
        }
      }

      return monthBuckets.map((b) => ({
        key: b.key,
        label: b.label,
        sessions: b.sessions,
        minutes: b.minutes,
        activeDays: b.daysSet.size,
      }));
    }

    const yearMap = new Map<
      string,
      { sessions: number; minutes: number; daysSet: Set<string> }
    >();

    const curYear = today.slice(0, 4);
    yearMap.set(curYear, {
      sessions: 0,
      minutes: 0,
      daysSet: new Set(),
    });

    for (const r of rows) {
      const yr = r.date.slice(0, 4);
      if (!yr) continue;

      const cur = yearMap.get(yr) ?? {
        sessions: 0,
        minutes: 0,
        daysSet: new Set<string>(),
      };

      cur.sessions += 1;
      cur.minutes += r.minutes;
      cur.daysSet.add(r.date);
      yearMap.set(yr, cur);
    }

    return Array.from(yearMap.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([yr, v]) => ({
        key: yr,
        label: `Năm ${yr}`,
        sessions: v.sessions,
        minutes: v.minutes,
        activeDays: v.daysSet.size,
      }));
  }, [rows, mode, selectedMonth, selectedYear, today]);

  const summary = useMemo(() => {
    const totalMinutes = tableRows.reduce((s, r) => s + r.minutes, 0);
    const totalSessions = tableRows.reduce((s, r) => s + r.sessions, 0);
    const activeCount = tableRows.filter((r) => r.minutes > 0).length;
    const peak = tableRows.reduce((m, r) => Math.max(m, r.minutes), 0);
    const avg = activeCount > 0 ? Math.round(totalMinutes / activeCount) : 0;

    return { totalMinutes, totalSessions, activeCount, peak, avg };
  }, [tableRows]);

  const chartItems = useMemo(() => {
    const daily = new Map<string, { minutes: number; sessions: number }>();

    for (const row of rows) {
      const current = daily.get(row.date) ?? { minutes: 0, sessions: 0 };
      current.minutes += row.minutes;
      current.sessions += 1;
      daily.set(row.date, current);
    }

    if (chartRange === "all") {
      const firstMonth = (Array.from(daily.keys()).sort()[0] ?? today).slice(0, 7);
      const lastMonth = today.slice(0, 7);
      const start = new Date(`${firstMonth}-01T00:00:00Z`);
      const end = new Date(`${lastMonth}-01T00:00:00Z`);

      const count = Math.max(
        1,
        (end.getUTCFullYear() - start.getUTCFullYear()) * 12 +
          end.getUTCMonth() -
          start.getUTCMonth() +
          1
      );

      return Array.from({ length: count }, (_, index) => {
        const date = new Date(start);
        date.setUTCMonth(date.getUTCMonth() + index);

        const key = date.toISOString().slice(0, 7);
        let minutes = 0;
        let sessions = 0;

        for (const [day, value] of daily) {
          if (day.startsWith(key)) {
            minutes += value.minutes;
            sessions += value.sessions;
          }
        }

        return { key, label: key, minutes, sessions };
      });
    }

    const span = Number(chartRange);

    return Array.from({ length: span }, (_, index) => {
      const dateObj = new Date(`${today}T00:00:00Z`);
      dateObj.setUTCDate(dateObj.getUTCDate() - span + index + 1);

      const key = dateObj.toISOString().slice(0, 10);
      const value = daily.get(key) ?? { minutes: 0, sessions: 0 };

      return {
        key,
        label: key,
        minutes: value.minutes,
        sessions: value.sessions,
      };
    });
  }, [rows, chartRange, today]);

  const maxBar = Math.max(1, ...chartItems.map((r) => r.minutes));

  const allDaily = useMemo(() => {
    const map = new Map<string, { minutes: number; sessions: number }>();

    for (const row of rows) {
      const value = map.get(row.date) ?? { minutes: 0, sessions: 0 };
      value.minutes += row.minutes;
      value.sessions += 1;
      map.set(row.date, value);
    }

    return map;
  }, [rows]);

  const todayMinutes = allDaily.get(today)?.minutes ?? 0;

  const weekStartDate = new Date(`${today}T00:00:00Z`);
  weekStartDate.setUTCDate(
    weekStartDate.getUTCDate() - ((weekStartDate.getUTCDay() + 6) % 7)
  );

  const weekStart = weekStartDate.toISOString().slice(0, 10);

  const weekMinutes = Array.from(allDaily.entries()).reduce(
    (sum, [date, value]) =>
      sum + (date >= weekStart && date <= today ? value.minutes : 0),
    0
  );

  async function saveDailyGoal() {
    const value = Number(goalDraft);
    if (!Number.isFinite(value) || value < 1 || value > 1440) return;
    setGoalSaving(true);
    try {
      const res = await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ preferences: { dailyGoalMinutes: Math.round(value) } }),
      });
      if (!res.ok) throw new Error("save failed");
      const data = await res.json();
      const saved = Math.max(1, Math.min(1440, Math.round(Number(data.preferences?.dailyGoalMinutes) || value)));
      setDailyGoal(saved);
      setGoalDraft(String(saved));
    } catch {
      setGoalDraft(String(dailyGoal));
    } finally {
      setGoalSaving(false);
    }
  }

  const weeklyGoal = dailyGoal * 7;
  const dailyProgress = Math.min(
    100,
    Math.round((todayMinutes / dailyGoal) * 100)
  );
  const weeklyProgress = Math.min(
    100,
    Math.round((weekMinutes / weeklyGoal) * 100)
  );

  const activeDays = useMemo(
    () =>
      Array.from(allDaily.entries())
        .filter(([, value]) => value.minutes > 0)
        .map(([date]) => date)
        .sort(),
    [allDaily]
  );

  const longestStreak = useMemo(() => {
    let best = 0;
    let current = 0;
    let previous = "";

    for (const date of activeDays) {
      const next = new Date(`${previous}T00:00:00Z`);
      next.setUTCDate(next.getUTCDate() + 1);

      current =
        previous && next.toISOString().slice(0, 10) === date
          ? current + 1
          : 1;

      best = Math.max(best, current);
      previous = date;
    }

    return best;
  }, [activeDays]);

  const heatmap = useMemo(
    () =>
      Array.from({ length: 364 }, (_, index) => {
        const d = new Date(`${today}T00:00:00Z`);
        d.setUTCDate(d.getUTCDate() - 363 + index);

        const date = d.toISOString().slice(0, 10);
        const value = allDaily.get(date) ?? { minutes: 0, sessions: 0 };

        const level =
          value.minutes === 0
            ? 0
            : value.minutes < 30
              ? 1
              : value.minutes < 60
                ? 2
                : value.minutes < 120
                  ? 3
                  : 4;

        return { date, ...value, level };
      }),
    [allDaily, today]
  );

  const recentHistory = useMemo(
    () =>
      [...rows]
        .filter((row) => row.minutes > 0)
        .sort(
          (a, b) =>
            b.date.localeCompare(a.date) || b.id.localeCompare(a.id)
        )
        .slice(0, 5),
    [rows]
  );

  const allMinutes =
    totalFocusMinutes ?? rows.reduce((sum, row) => sum + row.minutes, 0);
  const allSessions = totalCompletedSessions ?? rows.length;
  const shownStreakDays = streakDays ?? profileStats?.streakDays ?? 0;
  const shownCurrentExp = currentExp ?? profileStats?.currentExp;
  const shownRealmName = realmName ?? profileStats?.realmName ?? "Cảnh giới hiện tại";

  const periodTag =
    mode === "day"
      ? selectedMonth
      : mode === "month"
        ? selectedYear
        : "tat-ca-nam";

  return (
    <section className={`progress-stats-panel ${compact ? "is-compact" : ""}`}>
      <div className="progress-stats-head">
        <div className="progress-stats-title">
          <span className="pstat-title-mark">
            <BarChart3 size={17} />
          </span>
          <div>
            <h3>Thống kê tiến độ tu luyện</h3>
            <p>Theo dõi hành trình và hiệu suất bế quan</p>
          </div>
        </div>
      </div>

      <div className="progress-stats-toolbar">
        {mode === "day" && (
          <label className="pstat-filter">
            <Calendar size={13} />
            <input
              type="month"
              className="input pstat-input"
              aria-label="Chọn tháng"
              value={selectedMonth}
              onChange={(e) =>
                e.target.value && setSelectedMonth(e.target.value)
              }
            />
          </label>
        )}

        {mode === "month" && (
          <label className="pstat-filter">
            <Calendar size={13} />
            <select
              className="input pstat-input"
              aria-label="Chọn năm"
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
            >
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  Năm {yr}
                </option>
              ))}
            </select>
          </label>
        )}

        {mode === "year" && (
          <span className="pstat-year-caption">
            Tổng hợp toàn bộ các năm tu luyện
          </span>
        )}

        <div className="pstat-toolbar-actions">
          {!externalRows && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setReloadTick((n) => n + 1)}
              title="Làm mới dữ liệu"
            >
              <RefreshCw size={13} />
            </button>
          )}

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={!tableRows.some((r) => r.minutes > 0)}
            onClick={() => downloadStatsCsv(mode, periodTag, tableRows)}
          >
            <Download size={13} />
            CSV
          </button>
        </div>
      </div>

      {error ? (
        <div className="pstat-empty">
          <p>Chưa tải được dữ liệu thống kê.</p>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setReloadTick((n) => n + 1)}
          >
            Thử lại
          </button>
        </div>
      ) : loading && !fetchedRows && !externalRows ? (
        <p className="pstat-empty">Đang tổng hợp sổ tu luyện…</p>
      ) : (
        <>
          <div className="pstat-overview-grid">
            <article className="pstat-overview-card is-jade">
              <span className="pstat-card-icon"><Clock3 size={16} /></span>
              <span className="pstat-card-label">Tổng thời gian học</span>
              <strong>{formatHours(allMinutes)}</strong>
              <small>{allMinutes.toLocaleString("vi-VN")} phút tích lũy</small>
            </article>

            <article className="pstat-overview-card is-gold">
              <span className="pstat-card-icon"><Flame size={16} /></span>
              <span className="pstat-card-label">Chuỗi học hiện tại</span>
              <strong>{Math.max(0, shownStreakDays)} ngày</strong>
              <small>Kỷ lục: {longestStreak} ngày</small>
            </article>

            <article className="pstat-overview-card is-blue">
              <span className="pstat-card-icon"><Target size={16} /></span>
              <span className="pstat-card-label">Phiên hoàn tất</span>
              <strong>{allSessions.toLocaleString("vi-VN")}</strong>
              <small>{rows.length.toLocaleString("vi-VN")} bản ghi học tập</small>
            </article>

            <article className="pstat-overview-card is-violet">
              <span className="pstat-card-icon"><Sparkles size={16} /></span>
              <span className="pstat-card-label">Tu vi hiện tại</span>
              <strong>
                {typeof shownCurrentExp === "number"
                  ? shownCurrentExp.toLocaleString("vi-VN")
                  : "—"}
              </strong>
              <small>{shownRealmName}</small>
            </article>
          </div>

          <section className="pstat-section pstat-activity-section">
            <div className="pstat-section-head">
              <div>
                <span className="pstat-eyebrow">ANALYTICS</span>
                <h4><Activity size={15} /> Hoạt động học tập</h4>
                <p>
                  {formatHours(
                    chartItems.reduce((sum, item) => sum + item.minutes, 0)
                  )}
                  {" · "}
                  {chartItems.filter((item) => item.minutes > 0).length} ngày có học
                </p>
              </div>

              <div
                className="pstat-range-tabs"
                role="group"
                aria-label="Khoảng thời gian biểu đồ"
              >
                {(
                  [["7", "7N"], ["14", "14N"], ["30", "30N"], ["90", "90N"], ["all", "Tất cả"]] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={chartRange === value}
                    className={chartRange === value ? "is-active" : ""}
                    onClick={() => setChartRange(value)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {chartItems.length > 0 && (
              <div className="pstat-chart" aria-label="Biểu đồ thời gian học">
                {chartItems.map((item) => {
                  const pct = Math.max(
                    4,
                    Math.round((item.minutes / maxBar) * 100)
                  );

                  const shortLbl =
                    chartRange === "all"
                      ? `T${Number(item.key.slice(5, 7))}`
                      : item.key.slice(8, 10);

                  return (
                    <div
                      key={item.key}
                      className="pstat-bar-col"
                      title={`${item.label}: ${item.minutes} phút (${item.sessions} phiên)`}
                    >
                      <span className="pstat-bar-val font-mono">
                        {item.minutes > 0 ? item.minutes : ""}
                      </span>

                      <div className="pstat-bar-track">
                        <i
                          className={`pstat-bar-fill ${item.minutes > 0 ? "has-val" : ""}`}
                          style={{
                            height: `${item.minutes > 0 ? pct : 3}%`,
                          }}
                        />
                      </div>

                      <span className="pstat-bar-lbl">{shortLbl}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="pstat-section pstat-insights-grid">
            <article className="pstat-insight-card">
              <span><Zap size={15} /> Trung bình/ngày học</span>
              <strong>{formatHours(summary.avg)}</strong>
              <small>Trong khoảng thời gian đang chọn</small>
            </article>

            <article className="pstat-insight-card">
              <span><Trophy size={15} /> Ngày năng suất nhất</span>
              <strong>{formatHours(summary.peak)}</strong>
              <small>
                {tableRows.find(
                  (row) => row.minutes === summary.peak && row.minutes > 0
                )?.label || "Chưa có dữ liệu"}
              </small>
            </article>

            <article className="pstat-insight-card">
              <span><CalendarDays size={15} /> Ngày có hoạt động</span>
              <strong>{summary.activeCount}</strong>
              <small>Ngày có ghi nhận trong kỳ đang chọn</small>
            </article>
          </section>

          <section className="pstat-section pstat-goals">
            <div className="pstat-section-head">
              <div>
                <span className="pstat-eyebrow">GOAL TRACKING</span>
                <h4><Target size={15} /> Mục tiêu tu luyện</h4>
                <p>Tâm nguyện hôm nay · mặc định 400 phút, có thể tùy chỉnh</p>
                <div className="row-wrap" style={{ gap: 8, marginTop: 8 }}>
                  <label className="field-label" htmlFor="daily-study-goal">Mục tiêu (phút)</label>
                  <input id="daily-study-goal" className="input font-mono" type="number" min={1} max={1440} value={goalDraft} onChange={(e) => setGoalDraft(e.target.value)} style={{ width: 104 }} />
                  <button type="button" className="btn btn-secondary btn-sm" disabled={goalSaving || !goalDraft.trim() || Number(goalDraft) < 1 || Number(goalDraft) > 1440} onClick={() => void saveDailyGoal()}>
                    {goalSaving ? "Đang lưu..." : "Lưu mục tiêu"}
                  </button>
                </div>
              </div>
            </div>

            <div className="pstat-goal-grid">
              <div className="pstat-goal-item">
                <div>
                  <span>Hôm nay</span>
                  <strong>{formatHours(todayMinutes)} / {formatHours(dailyGoal)}</strong>
                </div>
                <div className="pstat-goal-track">
                  <i style={{ width: `${dailyProgress}%` }} />
                </div>
                <small>{dailyProgress}% hoàn thành</small>
              </div>

              <div className="pstat-goal-item">
                <div>
                  <span>Tuần này</span>
                  <strong>{formatHours(weekMinutes)} / {formatHours(weeklyGoal)}</strong>
                </div>
                <div className="pstat-goal-track">
                  <i style={{ width: `${weeklyProgress}%` }} />
                </div>
                <small>
                  {weeklyProgress}% hoàn thành · còn{" "}
                  {formatHours(Math.max(0, weeklyGoal - weekMinutes))}
                </small>
              </div>
            </div>
          </section>

          <section className="pstat-section pstat-heatmap-section">
            <div className="pstat-section-head">
              <div>
                <span className="pstat-eyebrow">CONSISTENCY</span>
                <h4><CalendarDays size={15} /> Bản đồ chuyên cần 52 tuần</h4>
                <p>
                  Mỗi ô là một ngày; màu đậm hơn thể hiện thời gian học nhiều hơn
                </p>
              </div>
            </div>

            <div
              className="pstat-heatmap"
              role="img"
              aria-label="Bản đồ hoạt động học tập trong 52 tuần"
            >
              {heatmap.map((cell) => (
                <span
                  key={cell.date}
                  className={`pstat-heat-cell level-${cell.level}`}
                  title={`${cell.date} · ${formatHours(cell.minutes)} · ${cell.sessions} phiên`}
                />
              ))}
            </div>

            <div className="pstat-heat-legend">
              <span>Ít</span>
              {[0, 1, 2, 3, 4].map((level) => (
                <i key={level} className={`level-${level}`} />
              ))}
              <span>Nhiều</span>
            </div>
          </section>

          <section className="pstat-section pstat-history-section">
            <div className="pstat-section-head">
              <div>
                <span className="pstat-eyebrow">RECENT RECORDS</span>
                <h4><Clock3 size={15} /> Phiên học gần đây</h4>
                <p>Các phiên hoàn tất mới nhất trong sổ tu luyện</p>
              </div>
            </div>

            <div className="pstat-history-list">
              {recentHistory.map((item) => (
                <div className="pstat-history-row" key={item.id}>
                  <span className="pstat-history-icon">
                    <Clock3 size={14} />
                  </span>
                  <div>
                    <strong>{sessionLabel(item)}</strong>
                    <small>
                      {item.date}{item.art ? ` · ${item.art}` : ""}
                    </small>
                  </div>
                  <b>{formatShort(item.minutes)}</b>
                </div>
              ))}

              {!recentHistory.length && (
                <p className="pstat-empty">
                  Chưa có phiên học nào được ghi nhận.
                </p>
              )}
            </div>
          </section>

          <div className="pstat-table-section">
            <div className="pstat-section-head pstat-table-heading">
              <div>
                <span className="pstat-eyebrow">FULL BREAKDOWN</span>
                <h4>
                  <BarChart3 size={15} /> Chi tiết theo{" "}
                  {mode === "day" ? "ngày" : mode === "month" ? "tháng" : "năm"}
                </h4>
              </div>

              <div
                className="progress-stats-modes"
                role="tablist"
                aria-label="Chu kỳ thống kê"
              >
                {(
                  [["day", "Ngày"], ["month", "Tháng"], ["year", "Năm"]] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={mode === id}
                    className={`pstat-mode-btn ${mode === id ? "is-active" : ""}`}
                    onClick={() => setMode(id)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="pstat-table-wrap">
              <table className="pstat-table">
                <thead>
                  <tr>
                    <th>
                      {mode === "day"
                        ? "Ngày"
                        : mode === "month"
                          ? "Tháng"
                          : "Năm"}
                    </th>
                    <th>Phiên</th>
                    <th>Thời lượng</th>
                    <th>{mode === "day" ? "Mục tiêu" : "Ngày học"}</th>
                  </tr>
                </thead>

                <tbody>
                  {tableRows.map((r) => {
                    const pct =
                      mode === "day"
                        ? Math.min(
                            100,
                            Math.round((r.minutes / dailyGoal) * 100)
                          )
                        : summary.totalMinutes > 0
                          ? Math.round(
                              (r.minutes / summary.totalMinutes) * 100
                            )
                          : 0;

                    return (
                      <tr
                        key={r.key}
                        className={r.minutes > 0 ? "is-active-row" : ""}
                      >
                        <td>{r.label}</td>
                        <td className="font-mono">{r.sessions}</td>
                        <td className="font-mono">
                          <strong>{r.minutes}p</strong>{" "}
                          {r.minutes >= 60 && (
                            <small>({formatHours(r.minutes)})</small>
                          )}
                        </td>
                        <td>
                          <div className="pstat-cell-bar">
                            <span className="font-mono">
                              {mode === "day"
                                ? `${pct}%`
                                : `${r.activeDays} ngày`}
                            </span>
                            <i className="pstat-mini-track">
                              <b
                                style={{
                                  width: `${Math.min(100, pct)}%`,
                                }}
                              />
                            </i>
                          </div>
                        </td>
                      </tr>
                    );
                  })}

                  {tableRows.length === 0 && (
                    <tr>
                      <td colSpan={4} className="pstat-empty-cell">
                        Chưa có phiên tu luyện nào trong kỳ này.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </section>
  );
});
