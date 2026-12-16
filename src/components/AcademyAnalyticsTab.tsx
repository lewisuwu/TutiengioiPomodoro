"use client";

import React, { useMemo, useState } from "react";
import {
  clampScore10,
  computeCreditDashboard,
  computeFullGpaReport,
  coursesInScope,
  optimizeGpaTarget,
  round1,
  type FullGpaReport,
  type GpaScopeType,
  type UitCourseRecord,
} from "@/lib/uitGpaEngine";
import { detectUitSectionKind } from "@/lib/syllabusParser";
import type { ExamDeadlineItem } from "@/lib/realms";
import { AlertTriangle, BarChart3, CalendarClock, RotateCcw, Sparkles, TrendingUp } from "lucide-react";

interface AcademyAnalyticsTabProps {
  courses: UitCourseRecord[];
  report: FullGpaReport;
  optimizer: ReturnType<typeof optimizeGpaTarget>;
  scope: GpaScopeType;
  targetGpa4: number;
  examDeadlines?: ExamDeadlineItem[];
}

const LETTER_ORDER = ["A+", "A", "B+", "B", "C+", "C", "D+", "D", "F", "M", "BL"] as const;

function fmtNum(val: number | null | undefined, digits = 2): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "—";
  return val.toFixed(digits);
}

export function AcademyAnalyticsTab({
  courses,
  report,
  optimizer,
  scope,
  targetGpa4,
  examDeadlines = [],
}: AcademyAnalyticsTabProps) {
  const [distMode, setDistMode] = useState<"projected" | "official">("projected");
  const [simOverrides, setSimOverrides] = useState<Record<string, number | null>>({});

  const scopedCourses = useMemo(() => coursesInScope(courses, scope), [courses, scope]);
  const credits = useMemo(() => computeCreditDashboard(courses, scope), [courses, scope]);

  // Course counts (Completed, Awaiting grades, Failed, Exempt)
  const courseStats = useMemo(() => {
    let completed = 0;
    let awaiting = 0;
    let failed = 0;
    let exempt = 0;
    for (const c of scopedCourses) {
      const ev = report.evaluatedById[c.id];
      if (c.specialGrade === "M" || c.specialGrade === "BL" || c.excludedFromGpa) {
        exempt += 1;
        continue;
      }
      if (!ev || ev.score10 === null) {
        awaiting += 1;
      } else if (ev.passed === false) {
        failed += 1;
      } else if (c.status === "official" && ev.passed === true) {
        completed += 1;
      } else {
        awaiting += 1;
      }
    }
    return { completed, awaiting, failed, exempt, total: scopedCourses.length };
  }, [scopedCourses, report.evaluatedById]);

  // Letter grade distribution (strictly separated official vs projected)
  const letterDist = useMemo(() => {
    const counts = new Map<string, number>();
    for (const l of LETTER_ORDER) counts.set(l, 0);
    for (const c of scopedCourses) {
      if (c.specialGrade === "M" || c.specialGrade === "BL") {
        counts.set(c.specialGrade, (counts.get(c.specialGrade) ?? 0) + 1);
        continue;
      }
      if (distMode === "official" && c.status !== "official") continue;
      const ev = report.evaluatedById[c.id];
      if (!ev?.letter) continue;
      counts.set(ev.letter, (counts.get(ev.letter) ?? 0) + 1);
    }
    const maxCount = Math.max(1, ...Array.from(counts.values()));
    return LETTER_ORDER.map((letter) => ({
      letter,
      count: counts.get(letter) ?? 0,
      pct: Math.round(((counts.get(letter) ?? 0) / maxCount) * 100),
    })).filter((item) => item.count > 0);
  }, [scopedCourses, report.evaluatedById, distMode]);

  // Strongest & weakest evaluated courses
  const rankedCourses = useMemo(() => {
    const evaluated = scopedCourses
      .map((c) => ({ course: c, ev: report.evaluatedById[c.id] }))
      .filter((item) => !item.course.excludedFromGpa && !item.course.specialGrade && item.ev?.score10 !== null && item.ev?.score10 !== undefined);
    const sorted = [...evaluated].sort((a, b) => (b.ev!.score10! - a.ev!.score10!));
    return {
      strongest: sorted.slice(0, 4),
      weakest: [...sorted].reverse().slice(0, 4),
    };
  }, [scopedCourses, report.evaluatedById]);

  // Sandboxed What-If Simulator (NEVER touches official or persisted courses!)
  const simulatableCourses = useMemo(
    () =>
      scopedCourses.filter(
        (c) => !c.locked && c.status !== "official" && !c.excludedFromGpa && !c.specialGrade
      ),
    [scopedCourses]
  );

  const hasSimOverrides = Object.keys(simOverrides).length > 0;

  const simulatedReport = useMemo(() => {
    if (!hasSimOverrides) return report;
    const cloned = courses.map((c) => {
      if (!(c.id in simOverrides)) return c;
      const val = simOverrides[c.id];
      if (val === null || val === undefined) return c;
      return {
        ...c,
        manualFinal10: round1(clampScore10(val)),
        status: "projected" as const,
      };
    });
    return computeFullGpaReport(cloned);
  }, [courses, simOverrides, hasSimOverrides, report]);

  const currentScopeBucket =
    scope === "dtbctl"
      ? report.projectedDtbctl
      : scope === "dtbc" || scope === "cumulative"
        ? report.projectedDtbc
        : report.semesters.find((s) => s.semester === scope)?.projected ?? report.projectedDtbc;

  const simScopeBucket =
    scope === "dtbctl"
      ? simulatedReport.projectedDtbctl
      : scope === "dtbc" || scope === "cumulative"
        ? simulatedReport.projectedDtbc
        : simulatedReport.semesters.find((s) => s.semester === scope)?.projected ?? simulatedReport.projectedDtbc;

  const deltaGpa4 =
    simScopeBucket.gpa4 !== null && currentScopeBucket.gpa4 !== null
      ? simScopeBucket.gpa4 - currentScopeBucket.gpa4
      : null;

  function applyQuickScenario(score10: number) {
    const next: Record<string, number> = {};
    for (const c of simulatableCourses) {
      next[c.id] = score10;
    }
    setSimOverrides(next);
  }

  if (courses.length === 0) {
    return (
      <div className="academy-empty" id="academy-analytics-pane">
        <p>Chưa có học phần nào để phân tích. Hãy thêm hoặc nhập bảng điểm ở tab <strong>Bảng điểm &amp; GPA</strong>.</p>
      </div>
    );
  }

  const creditOfficialPct = credits.listed > 0 ? Math.min(100, Math.round((credits.accumulated / credits.listed) * 100)) : 0;
  const creditPredictedPct = credits.listed > 0 ? Math.min(100, Math.round((credits.predicted / credits.listed) * 100)) : 0;

  const attentionCourses = scopedCourses
    .map((c) => {
      const ev = report.evaluatedById[c.id];
      const reasons: string[] = [];
      if (!c.excludedFromGpa && !c.specialGrade && ev && !ev.hasValidWeights) reasons.push("Thiếu tỷ trọng 100%");
      if (ev?.passed === false) reasons.push(`Chưa đạt (${ev.score10?.toFixed(1)})`);
      else if (ev?.score10 !== null && ev?.score10 !== undefined && ev.score10 < 6.5 && !c.excludedFromGpa) reasons.push(`Điểm thấp (${ev.score10.toFixed(1)})`);
      return { course: c, reasons };
    })
    .filter((item) => item.reasons.length > 0)
    .slice(0, 5);

  const upcomingExams = examDeadlines
    .filter((ex) => !ex.done && ex.date)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 5);

  return (
    <div className="academy-analytics-pane" id="academy-analytics-pane">
      {/* 1. Course Status Overview */}
      <div className="analytics-summary-grid">
        <div className="analytics-stat-card">
          <span className="academy-kpi-label">Môn đã hoàn thành (Chính thức)</span>
          <strong className="font-mono">{courseStats.completed} / {courseStats.total}</strong>
          <small className="academy-muted">Đang chờ điểm: {courseStats.awaiting} · Chưa đạt: {courseStats.failed}</small>
        </div>
        <div className="analytics-stat-card">
          <span className="academy-kpi-label">Tiến độ Tín chỉ</span>
          <strong className="font-mono">{credits.accumulated} / {credits.listed} TC</strong>
          <div className="analytics-bar-track" style={{ height: 7, margin: "2px 0" }} aria-label="Tiến độ tín chỉ">
            <div className="analytics-bar-fill is-projected" style={{ width: `${creditPredictedPct}%` }} title={`Dự kiến tích lũy: ${credits.predicted} TC`} />
            <div className="analytics-bar-fill is-official" style={{ width: `${creditOfficialPct}%` }} title={`Tích lũy chính thức: ${credits.accumulated} TC`} />
          </div>
          <small className="academy-muted">Dự kiến: {credits.predicted} TC ({creditPredictedPct}%) · Miễn/BL: {courseStats.exempt} môn</small>
        </div>
        <div className="analytics-stat-card">
          <span className="academy-kpi-label">Khoảng cách tới mục tiêu ({targetGpa4.toFixed(2)})</span>
          <strong className="font-mono">
            {currentScopeBucket.gpa4 === null
              ? "Chưa đủ dữ liệu"
              : currentScopeBucket.gpa4 >= targetGpa4 - 1e-9
                ? "✓ Đã đạt mục tiêu"
                : `Thiếu ${(targetGpa4 - currentScopeBucket.gpa4).toFixed(2)} GPA`}
          </strong>
          <small className="academy-muted">
            Trần tối đa: {fmtNum(optimizer.maxPossibleGpa4)} ({optimizer.feasible ? "Khả thi" : "Cần điều chỉnh"})
          </small>
        </div>
      </div>

      {/* 1.5. Actionable Alerts: Courses Needing Attention & Upcoming Exams */}
      {(attentionCourses.length > 0 || upcomingExams.length > 0) && (
        <div className="analytics-two-col">
          <section className="analytics-panel">
            <div className="analytics-panel-head">
              <h4><AlertTriangle size={15} /> Môn cần lưu ý ({attentionCourses.length})</h4>
            </div>
            {attentionCourses.length === 0 ? (
              <p className="academy-muted">Tất cả học phần trong phạm vi đều ổn định.</p>
            ) : (
              <ul className="analytics-course-list">
                {attentionCourses.map(({ course, reasons }) => {
                  const secKind = detectUitSectionKind(course, courses);
                  return (
                    <li key={course.id}>
                      <span>
                        <span className="exam-code-badge font-mono">{course.courseCode}</span>{" "}
                        {secKind && <span className={`uit-sec-badge ${secKind === "TH" ? "is-th" : "is-lt"} font-mono`}>{secKind}</span>}{" "}
                        <strong>{course.name}</strong>
                      </span>
                      <span className="academy-muted" style={{ fontSize: "0.74rem" }}>{reasons.join(" · ")}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="analytics-panel">
            <div className="analytics-panel-head">
              <h4><CalendarClock size={15} /> Lịch thi &amp; hạn sắp tới ({upcomingExams.length})</h4>
            </div>
            {upcomingExams.length === 0 ? (
              <p className="academy-muted">Chưa có lịch thi nào được đồng bộ từ Học Lịch.</p>
            ) : (
              <ul className="analytics-course-list">
                {upcomingExams.map((ex) => (
                  <li key={ex.id}>
                    <span>
                      {ex.courseCode && <span className="exam-code-badge font-mono">{ex.courseCode}</span>}{" "}
                      <strong>{ex.name}</strong>
                    </span>
                    <span className="font-mono academy-muted">{ex.date}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {/* 2. GPA by Semester Progression + Letter Grade Distribution */}
      <div className="analytics-two-col">
        <section className="analytics-panel">
          <div className="analytics-panel-head">
            <h4><TrendingUp size={15} /> Diễn tiến GPA theo học kỳ (Hệ 4)</h4>
            <small className="academy-muted">Tách rõ Chính thức vs Dự kiến</small>
          </div>
          {report.semesters.length === 0 ? (
            <p className="academy-muted">Chưa có dữ liệu học kỳ.</p>
          ) : (
            <div className="analytics-sem-bars">
              {report.semesters.map((sem) => {
                const off4 = sem.official.gpa4;
                const proj4 = sem.projected.gpa4;
                const offPct = off4 !== null ? Math.min(100, Math.round((off4 / 4) * 100)) : 0;
                const projPct = proj4 !== null ? Math.min(100, Math.round((proj4 / 4) * 100)) : 0;
                return (
                  <div key={sem.semester} className="analytics-bar-row">
                    <div className="analytics-bar-label">
                      <strong>{sem.semester}</strong>
                      <span className="font-mono academy-muted">
                        CT: {fmtNum(off4)} · DK: {fmtNum(proj4)}
                      </span>
                    </div>
                    <div className="analytics-bar-track" aria-label={`GPA ${sem.semester}`}>
                      {proj4 !== null && (
                        <div className="analytics-bar-fill is-projected" style={{ width: `${projPct}%` }} title={`Dự kiến: ${proj4.toFixed(2)}`} />
                      )}
                      {off4 !== null && (
                        <div className="analytics-bar-fill is-official" style={{ width: `${offPct}%` }} title={`Chính thức: ${off4.toFixed(2)}`} />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="analytics-panel">
          <div className="analytics-panel-head">
            <h4><BarChart3 size={15} /> Phân bố điểm chữ</h4>
            <div style={{ display: "inline-flex", gap: "4px" }}>
              <button
                type="button"
                className={`academy-preset-chip ${distMode === "projected" ? "is-active" : ""}`}
                onClick={() => setDistMode("projected")}
              >
                Dự kiến
              </button>
              <button
                type="button"
                className={`academy-preset-chip ${distMode === "official" ? "is-active" : ""}`}
                onClick={() => setDistMode("official")}
              >
                Chỉ Chính thức
              </button>
            </div>
          </div>
          {letterDist.length === 0 ? (
            <p className="academy-muted">
              {distMode === "official" ? "Chưa có môn nào có điểm chính thức." : "Chưa có môn nào được chấm điểm."}
            </p>
          ) : (
            <div className="analytics-letter-bars">
              {letterDist.map((item) => (
                <div key={item.letter} className="analytics-letter-row">
                  <span className="analytics-letter-badge font-mono">{item.letter}</span>
                  <div className="analytics-bar-track">
                    <div
                      className={`analytics-bar-fill ${item.letter === "F" ? "is-fail" : item.letter === "M" || item.letter === "BL" ? "is-exempt" : "is-official"}`}
                      style={{ width: `${item.pct}%` }}
                    />
                  </div>
                  <strong className="font-mono" style={{ width: 28, textAlign: "right", fontSize: "0.78rem" }}>
                    {item.count}
                  </strong>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* 3. Strongest vs Weakest Courses */}
      <div className="analytics-two-col">
        <section className="analytics-panel">
          <div className="analytics-panel-head">
            <h4>Môn điểm cao nhất</h4>
          </div>
          {rankedCourses.strongest.length === 0 ? (
            <p className="academy-muted">Chưa có môn nào có điểm tổng kết.</p>
          ) : (
            <ul className="analytics-course-list">
              {rankedCourses.strongest.map(({ course, ev }) => {
                const secKind = detectUitSectionKind(course, courses);
                return (
                  <li key={course.id}>
                    <span>
                      <span className="exam-code-badge font-mono">{course.courseCode}</span>{" "}
                      {secKind && <span className={`uit-sec-badge ${secKind === "TH" ? "is-th" : "is-lt"} font-mono`}>{secKind}</span>}{" "}
                      <strong>{course.name}</strong> ({course.credits} TC)
                    </span>
                    <span className="font-mono">
                      <strong>{ev!.score10!.toFixed(1)}</strong> ({ev!.letter})
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="analytics-panel">
          <div className="analytics-panel-head">
            <h4>Môn cần ưu tiên cải thiện</h4>
          </div>
          {rankedCourses.weakest.length === 0 ? (
            <p className="academy-muted">Chưa có môn nào có điểm tổng kết.</p>
          ) : (
            <ul className="analytics-course-list">
              {rankedCourses.weakest.map(({ course, ev }) => {
                const secKind = detectUitSectionKind(course, courses);
                return (
                  <li key={course.id}>
                    <span>
                      <span className="exam-code-badge font-mono">{course.courseCode}</span>{" "}
                      {secKind && <span className={`uit-sec-badge ${secKind === "TH" ? "is-th" : "is-lt"} font-mono`}>{secKind}</span>}{" "}
                      <strong>{course.name}</strong> ({course.credits} TC)
                    </span>
                    <span className="font-mono">
                      <strong>{ev!.score10!.toFixed(1)}</strong> ({ev!.letter})
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {/* 4. Interactive What-If Simulator (Read-only Sandbox — NEVER modifies official scores) */}
      <section className="analytics-panel" id="academy-whatif-simulator">
        <div className="analytics-panel-head">
          <div>
            <h4><Sparkles size={15} /> Mô phỏng What-If (Thử kịch bản — không ghi đè điểm thật)</h4>
            <small className="academy-muted">
              Điều chỉnh điểm giả lập cho các môn chưa chính thức để xem tác động trực tiếp lên GPA hệ 4 &amp; hệ 10.
            </small>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
            <button type="button" className="academy-preset-chip" onClick={() => applyQuickScenario(9.5)}>
              Tất cả A+ (9.5)
            </button>
            <button type="button" className="academy-preset-chip" onClick={() => applyQuickScenario(8.5)}>
              Tất cả A (8.5)
            </button>
            <button type="button" className="academy-preset-chip" onClick={() => applyQuickScenario(8.0)}>
              Tất cả B+ (8.0)
            </button>
            {hasSimOverrides && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSimOverrides({})}>
                <RotateCcw size={13} /> Đặt lại
              </button>
            )}
          </div>
        </div>

        <div className="analytics-whatif-banner font-mono">
          <span>
            Hiện tại: <strong>{fmtNum(currentScopeBucket.gpa4)}</strong> (Hệ 10: {fmtNum(currentScopeBucket.gpa10)})
          </span>
          <span>→</span>
          <span>
            Mô phỏng: <strong>{fmtNum(simScopeBucket.gpa4)}</strong> (Hệ 10: {fmtNum(simScopeBucket.gpa10)})
            {deltaGpa4 !== null && Math.abs(deltaGpa4) >= 0.005 && (
              <strong style={{ marginLeft: 6, color: deltaGpa4 >= 0 ? "#4ade80" : "#f87171" }}>
                ({deltaGpa4 >= 0 ? "+" : ""}{deltaGpa4.toFixed(2)})
              </strong>
            )}
          </span>
          <span>
            Mục tiêu {targetGpa4.toFixed(2)}:{" "}
            <strong>
              {simScopeBucket.gpa4 === null
                ? "Chưa đủ dữ liệu"
                : simScopeBucket.gpa4 >= targetGpa4 - 1e-9
                  ? "✓ Đạt"
                  : `Còn thiếu ${(targetGpa4 - simScopeBucket.gpa4).toFixed(2)}`}
            </strong>
          </span>
        </div>

        {simulatableCourses.length === 0 ? (
          <p className="academy-muted" style={{ marginTop: 8 }}>
            Tất cả các môn trong phạm vi này đều đã khóa/chính thức hoặc miễn tính GPA.
          </p>
        ) : (
          <div className="analytics-whatif-grid">
            {simulatableCourses.map((c) => {
              const ev = report.evaluatedById[c.id];
              const secKind = detectUitSectionKind(c, courses);
              const val = c.id in simOverrides ? simOverrides[c.id] : ev?.score10 ?? null;
              return (
                <div key={c.id} className="analytics-whatif-row">
                  <div className="analytics-whatif-info">
                    <span className="exam-code-badge font-mono">{c.courseCode}</span>
                    {secKind && (
                      <span className={`uit-sec-badge ${secKind === "TH" ? "is-th" : "is-lt"} font-mono`}>
                        {secKind}
                      </span>
                    )}
                    <span className="analytics-whatif-name">{c.name}</span>
                    <small className="academy-muted font-mono">({c.credits} TC)</small>
                  </div>
                  <div className="analytics-whatif-controls">
                    <input
                      type="range"
                      min={0}
                      max={10}
                      step={0.5}
                      value={val ?? 7.5}
                      onChange={(e) => setSimOverrides((prev) => ({ ...prev, [c.id]: Number(e.target.value) }))}
                      aria-label={`Giả lập điểm ${c.courseCode}`}
                    />
                    <input
                      type="number"
                      min={0}
                      max={10}
                      step={0.1}
                      placeholder="—"
                      className="input font-mono academy-cell-num"
                      value={val ?? ""}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setSimOverrides((prev) => ({
                          ...prev,
                          [c.id]: raw === "" ? null : clampScore10(Number(raw)),
                        }));
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
