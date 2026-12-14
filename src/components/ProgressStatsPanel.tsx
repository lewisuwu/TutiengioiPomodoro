"use client";

import React, { useEffect, useMemo, useState } from "react";
import type { Entry } from "@/lib/study16";
import { load } from "@/lib/study16";
import { BarChart3, Calendar, Download, RefreshCw } from "lucide-react";

type PeriodMode = "day" | "month" | "year";

interface ProgressStatsPanelProps {
  userId: string;
  today: string; // YYYY-MM-DD
  revision?: string;
  externalRows?: Entry[];
  compact?: boolean;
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
}: ProgressStatsPanelProps) {
  const [mode, setMode] = useState<PeriodMode>("day");
  const [selectedMonth, setSelectedMonth] = useState(() => today.slice(0, 7));
  const [selectedYear, setSelectedYear] = useState(() => today.slice(0, 4));
  const [fetchedRows, setFetchedRows] = useState<Entry[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  const dailyGoal = useMemo(
    () => Math.max(1, load<number>("tienlo:goal:" + userId, 60)),
    [userId, revision]
  );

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

    // mode === "year"
    const yearMap = new Map<
      string,
      { sessions: number; minutes: number; daysSet: Set<string> }
    >();
    const curYear = today.slice(0, 4);
    yearMap.set(curYear, { sessions: 0, minutes: 0, daysSet: new Set() });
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
    if (mode === "day") {
      return [...tableRows].reverse().slice(-14);
    }
    return tableRows;
  }, [tableRows, mode]);

  const maxBar = Math.max(1, ...chartItems.map((r) => r.minutes));
  const periodTag =
    mode === "day" ? selectedMonth : mode === "month" ? selectedYear : "tat-ca-nam";

  return (
    <section className={`progress-stats-panel ${compact ? "is-compact" : ""}`}>
      <div className="progress-stats-head">
        <div className="progress-stats-title">
          <BarChart3 size={16} />
          <h3>Thống kê tiến độ tu luyện</h3>
        </div>
        <div className="progress-stats-modes" role="tablist" aria-label="Chu kỳ thống kê">
          {(
            [
              ["day", "Theo ngày"],
              ["month", "Theo tháng"],
              ["year", "Theo năm"],
            ] as const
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

      <div className="progress-stats-toolbar">
        {mode === "day" && (
          <label className="pstat-filter">
            <Calendar size={13} />
            <input
              type="month"
              className="input pstat-input"
              aria-label="Chọn tháng"
              value={selectedMonth}
              onChange={(e) => e.target.value && setSelectedMonth(e.target.value)}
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
          <div className="pstat-kpi-grid">
            <div className="pstat-kpi">
              <span>Tổng thời gian</span>
              <strong className="font-mono">{formatHours(summary.totalMinutes)}</strong>
              <small>{summary.totalMinutes} phút</small>
            </div>
            <div className="pstat-kpi">
              <span>Số phiên</span>
              <strong className="font-mono">{summary.totalSessions}</strong>
              <small>phiên bế quan</small>
            </div>
            <div className="pstat-kpi">
              <span>Trung bình</span>
              <strong className="font-mono">{formatHours(summary.avg)}</strong>
              <small>
                /{mode === "day" ? "ngày học" : mode === "month" ? "tháng học" : "năm"}
              </small>
            </div>
            <div className="pstat-kpi">
              <span>Đỉnh cao</span>
              <strong className="font-mono">{formatHours(summary.peak)}</strong>
              <small>cao nhất kỳ</small>
            </div>
          </div>

          {chartItems.length > 0 && (
            <div className="pstat-chart" aria-label="Biểu đồ tiến độ">
              {chartItems.map((item) => {
                const pct = Math.max(4, Math.round((item.minutes / maxBar) * 100));
                const shortLbl =
                  mode === "day"
                    ? item.key.slice(8, 10)
                    : mode === "month"
                      ? `T${Number(item.key.slice(5, 7))}`
                      : item.key;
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
                        style={{ height: `${item.minutes > 0 ? pct : 3}%` }}
                      />
                    </div>
                    <span className="pstat-bar-lbl">{shortLbl}</span>
                  </div>
                );
              })}
            </div>
          )}

          <div className="pstat-table-wrap">
            <table className="pstat-table">
              <thead>
                <tr>
                  <th>{mode === "day" ? "Ngày" : mode === "month" ? "Tháng" : "Năm"}</th>
                  <th>Phiên</th>
                  <th>Thời lượng</th>
                  <th>{mode === "day" ? "Mục tiêu" : "Ngày học"}</th>
                </tr>
              </thead>
              <tbody>
                {tableRows.map((r) => {
                  const pct =
                    mode === "day"
                      ? Math.min(100, Math.round((r.minutes / dailyGoal) * 100))
                      : summary.totalMinutes > 0
                        ? Math.round((r.minutes / summary.totalMinutes) * 100)
                        : 0;
                  return (
                    <tr key={r.key} className={r.minutes > 0 ? "is-active-row" : ""}>
                      <td>{r.label}</td>
                      <td className="font-mono">{r.sessions}</td>
                      <td className="font-mono">
                        <strong>{r.minutes}p</strong>{" "}
                        {r.minutes >= 60 && <small>({formatHours(r.minutes)})</small>}
                      </td>
                      <td>
                        <div className="pstat-cell-bar">
                          <span className="font-mono">
                            {mode === "day" ? `${pct}%` : `${r.activeDays} ngày`}
                          </span>
                          <i className="pstat-mini-track">
                            <b style={{ width: `${Math.min(100, pct)}%` }} />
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
        </>
      )}
    </section>
  );
});
