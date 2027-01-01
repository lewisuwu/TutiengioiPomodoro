"use client";

import React, { useEffect, useMemo, useState } from "react";
import { getVietnamDateKey, type ExamDeadlineItem } from "@/lib/realms";
import type { UitCourseRecord } from "@/lib/uitGpaEngine";
import {
  checkSlotConflict, getVietnamWeekDates, vietnamMinutes,
  DAY_LABELS,
  DEFAULT_STUDY_PLANNER_PROFILE,
  minutesToTime,
  timeToMinutes,
  validateStudySchedule,
  type PreferredWindow,
  type StudyMode,
  type StudyPlannerProfile,
  type StudySessionSlot,
  type TimeBlock,
} from "@/lib/studyPlannerEngine";
import {
  AlertTriangle,
  Calendar,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Flame,
  List,
  Lock,
  Play,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Unlock,
  X,
} from "lucide-react";

interface StudyPlannerTabProps {
  userId?: string;
  courses: UitCourseRecord[];
  examDeadlines: ExamDeadlineItem[];
  profile: StudyPlannerProfile;
  onSaveProfile: (next: StudyPlannerProfile) => void;
  onStartPomodoro: (subjectCode: string, plannedMinutes: number, goalText?: string) => void;
  onNotify: (msg: string) => void;
}

const MODE_OPTIONS: Array<{ id: StudyMode; label: string; desc: string }> = [
  { id: "relaxed", label: "Thư thái", desc: "Lịch nhẹ, ưu tiên cân bằng & nghỉ ngơi" },
  { id: "balanced", label: "Cân bằng", desc: "Tối ưu thời gian & mục tiêu GPA" },
  { id: "sprint", label: "Tăng tốc", desc: "Tăng cường ôn thi trong giới hạn giờ rảnh" },
];

const WINDOW_OPTIONS: Array<{ id: PreferredWindow; label: string }> = [
  { id: "morning", label: "Sáng (07:00–11:30)" },
  { id: "afternoon", label: "Chiều (13:30–17:30)" },
  { id: "evening", label: "Tối (18:30–22:30)" },
];

export const StudyPlannerTab = React.memo(function StudyPlannerTab({
  userId,
  courses,
  examDeadlines,
  profile,
  onSaveProfile,
  onStartPomodoro,
  onNotify,
}: StudyPlannerTabProps) {
  const [viewMode, setViewMode] = useState<"week" | "day">("week");
  const [selectedDay, setSelectedDay] = useState<number>(() => {
    const d = new Date(getVietnamDateKey()+"T00:00:00Z");
    return ((d.getUTCDay() + 6) % 7) + 1;
  });

  const [generating, setGenerating] = useState(false);
  const [useAiCoach, setUseAiCoach] = useState(false);
  const [previous, setPrevious] = useState<StudySessionSlot[] | null>(null);
  const [available, setAvailable] = useState(false);
  const [previewData, setPreviewData] = useState<{
    sessions: StudySessionSlot[];
    warnings: string[];
    usedAi: boolean;
  } | null>(null);
  const [dragSessionId, setDragSessionId] = useState<string | null>(null);

  // Add blocked slot form
  const [showBlockForm, setShowBlockForm] = useState(false);
  const [blkLabel, setBlkLabel] = useState("");
  const [blkDay, setBlkDay] = useState(1);
  const [blkStart, setBlkStart] = useState("07:30");
  const [blkEnd, setBlkEnd] = useState("11:30");
  const [blkKind, setBlkKind] = useState<TimeBlock["kind"]>("class");

  // Actual completed Pomodoro minutes per subject from /api/study (read-only sync with Học phủ cũ)
  const [actualMinutesBySubject, setActualMinutesBySubject] = useState<Record<string, number>>({});
  const [actualSessionsBySubject, setActualSessionsBySubject] = useState<Record<string, number>>({});
  const legacyDailyGoalMins = useMemo(() => {
    if (!userId || typeof window === "undefined") return 60;
    try {
      const raw = JSON.parse(localStorage.getItem("v16." + userId) || "{}");
      return Number.isFinite(Number(raw.goal)) && Number(raw.goal) > 0 ? Number(raw.goal) : 60;
    } catch {
      return 60;
    }
  }, [userId]);

  useEffect(() => {
    let alive = true;
    let controller: AbortController | null = null;
    const refreshActualMinutes = () => {
      controller?.abort();
      controller = new AbortController();
      fetch("/api/study", { signal: controller.signal, cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!alive || !data || !Array.isArray(data.rows)) return;
          const minutesByCode: Record<string, number> = {};
          const sessionsByCode: Record<string, number> = {};
          for (const row of data.rows) {
            // Prefer the API's resolved human-readable subject over the legacy raw ID/code.
            const subject = typeof row.subject === "string" ? row.subject.trim() : "";
            const rawCode = String(row.code ?? row.subjectCode ?? "").trim();
            const label = subject || rawCode;
            const normalizedLabel = label.normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").replace(/đ/g, "d").toLocaleLowerCase("vi").replace(/\\s+/g, "");
            const key = !label || normalizedLabel === "chuaphanmon" || normalizedLabel === "unclassified"
              ? "__UNCLASSIFIED__"
              : label.toUpperCase().replace(/\\s+/g, "");
            minutesByCode[key] = (minutesByCode[key] ?? 0) + (Number(row.minutes) || 0);
            sessionsByCode[key] = (sessionsByCode[key] ?? 0) + 1;
          }
          setActualMinutesBySubject(minutesByCode);
          setActualSessionsBySubject(sessionsByCode);
        })
        .catch(() => {});
    };
    refreshActualMinutes();
    window.addEventListener("tienlo:focus-session-completed", refreshActualMinutes);
    window.addEventListener("focus", refreshActualMinutes);
    const onVisibility = () => {
      if (document.visibilityState === "visible") refreshActualMinutes();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      alive = false;
      controller?.abort();
      window.removeEventListener("tienlo:focus-session-completed", refreshActualMinutes);
      window.removeEventListener("focus", refreshActualMinutes);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [userId]);

  const currentProfile = useMemo(
    () => ({ ...DEFAULT_STUDY_PLANNER_PROFILE,windowStart:"18:00",windowEnd:"22:00",sessionMinutes:25,breakMinutes:5,maxSessions:6,restDays:[], ...profile }),
    [profile]
  );

  const validation = useMemo(
    () =>
      validateStudySchedule({
        ...currentProfile, examDeadlines, todayVn:getVietnamDateKey(),
        sessions: currentProfile.sessions,
        blockedSlots: currentProfile.blockedSlots,
        sleepStart: currentProfile.sleepStart,
        sleepEnd: currentProfile.sleepEnd,
        freeHoursPerDay: currentProfile.freeHoursPerDay,
      }),
    [currentProfile,examDeadlines]
  );

  const todayVn = getVietnamDateKey();
  const examDaysMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const ex of examDeadlines) {
      if (ex.done) continue;
      const dl = Math.round((Date.parse(ex.date + "T00:00:00Z") - Date.parse(todayVn + "T00:00:00Z")) / 86400000);
      if (dl < 0) continue;
      const code = (ex.courseCode ?? "").trim().toUpperCase().replace(/\s+/g, "");
      if (code && !map.has(code)) map.set(code, dl);
    }
    return map;
  }, [examDeadlines, todayVn]);

  async function handleGeneratePreview() {
    setGenerating(true);
    try {
      const res = await fetch("/api/study-planner/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courses, windowStart:currentProfile.windowStart, windowEnd:currentProfile.windowEnd,
          sessionMinutes:currentProfile.sessionMinutes, breakMinutes:currentProfile.breakMinutes,
          maxSessions:currentProfile.maxSessions, restDays:currentProfile.restDays,
          mode: currentProfile.mode,
          freeHoursPerDay: currentProfile.freeHoursPerDay,
          preferredWindows: currentProfile.preferredWindows,
          sleepStart: currentProfile.sleepStart,
          sleepEnd: currentProfile.sleepEnd,
          blockedSlots: currentProfile.blockedSlots,
          existingLockedSessions: currentProfile.sessions.filter((s) => s.locked),
          useAi: useAiCoach,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onNotify(data.error || "Không thể tạo thời khóa biểu lúc này.");
        return;
      }
      setPreviewData({
        sessions: Array.isArray(data.sessions) ? data.sessions : [],
        warnings: Array.isArray(data.warnings) ? data.warnings : [],
        usedAi: Boolean(data.usedAi),
      });
    } catch {
      onNotify("Lỗi kết nối khi tối ưu thời khóa biểu.");
    } finally {
      setGenerating(false);
    }
  }

  function handleApplyPreview() {
    if (!previewData || !available || !previewData.sessions.length) return;
    if(currentProfile.sessions.some(s=>!s.locked) && !window.confirm("Thay các buổi chưa khóa bằng lịch trên? Có thể hoàn tác trong thẻ này.")) return;
    const check = validateStudySchedule({...currentProfile, sessions:previewData.sessions, examDeadlines, todayVn, nowMinutes:vietnamMinutes()});
    if (!check.valid || currentProfile.sessions.some(s=>s.locked && !previewData.sessions.some(p=>p.id===s.id))) {
      onNotify("Lịch chưa hợp lệ hoặc đã thay đổi. Hãy kiểm tra các buổi khóa và tạo lại.");
      return;
    }
    setPrevious(currentProfile.sessions);
    onSaveProfile({
      ...currentProfile,
      sessions: previewData.sessions,
      updatedAt: new Date().toISOString(),
    });
    setPreviewData(null);
    onNotify(`Đã áp dụng thời khóa biểu tự học (${previewData.sessions.length} buổi).`);
  }

  function updateSession(id: string, updater: (s: StudySessionSlot) => StudySessionSlot) {
    const nextSessions = currentProfile.sessions.map((s) => (s.id === id ? updater(s) : s));
    onSaveProfile({ ...currentProfile, sessions: nextSessions, updatedAt: new Date().toISOString() });
  }

  function moveSessionToDay(sessionId: string, targetDay: number) {
    const target = currentProfile.sessions.find((s) => s.id === sessionId);
    if (!target || target.locked || target.dayOfWeek === targetDay) return;
    const chk = checkSlotConflict({
      dayOfWeek: targetDay,
      startMin: timeToMinutes(target.startTime),
      endMin: timeToMinutes(target.endTime),
      blockedSlots: currentProfile.blockedSlots,
      sleepStart: currentProfile.sleepStart,
      sleepEnd: currentProfile.sleepEnd,
    });
    if (chk.conflict) {
      onNotify(`Không thể chuyển sang ${DAY_LABELS[targetDay]}: ${chk.reason}`);
      return;
    }
    const moved = {...target, dayOfWeek: targetDay,date:getVietnamWeekDates(todayVn)[targetDay],locked:true};
    const check = validateStudySchedule({...currentProfile,sessions:currentProfile.sessions.map(s=>s===target?moved:s),examDeadlines,todayVn,nowMinutes:vietnamMinutes()});
    if (!check.valid) return onNotify("Buổi này trùng lịch hoặc nằm ngoài thời gian rảnh.");
    updateSession(sessionId, () => moved);
    onNotify(`Đã chuyển buổi ${target.courseCode} sang ${DAY_LABELS[targetDay]}.`);
  }

  function handleAddBlockedSlot(e: React.FormEvent) {
    e.preventDefault();
    if (!blkLabel.trim()) return;
    const nb: TimeBlock = {
      id: `blk_${Date.now()}`,
      label: blkLabel.trim().slice(0, 60),
      dayOfWeek: blkDay,
      startTime: blkStart,
      endTime: blkEnd,
      kind: blkKind,
      locked: true,
    };
    onSaveProfile({
      ...currentProfile,
      blockedSlots: [...currentProfile.blockedSlots, nb],
      updatedAt: new Date().toISOString(),
    });
    setBlkLabel("");
    setShowBlockForm(false);
  }

  // Planned vs Actual Pomodoro per subject
  const subjectProgress = useMemo(() => {
    const normalizeCode = (value: string) => value.trim().toUpperCase().replace(/\s+/g, "");
    const isUuid = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
    const findCourse = (value: string) => courses.find(item => {
      const key = normalizeCode(value);
      return normalizeCode(item.courseCode) === key || normalizeCode(item.id) === key || normalizeCode(item.name) === key;
    });
    const UNCLASSIFIED_KEY = "__UNCLASSIFIED__";
    const isUnclassifiedKey = (value:string) => value === UNCLASSIFIED_KEY || value === "CHUAPHANMON" || value === "UNCLASSIFIED";
    const plannedByCode = new Map<string, { name: string; plannedMins: number; plannedPoms: number }>();
    for (const session of currentProfile.sessions) {
      const course = findCourse(session.courseCode);
      const rawCode = normalizeCode(session.courseCode);
      const code = normalizeCode(course?.courseCode && !isUuid(course.courseCode) ? course.courseCode : course?.name ?? rawCode);
      if (!code) continue;
      const previous = plannedByCode.get(code) ?? { name: course?.name ?? session.courseName, plannedMins: 0, plannedPoms: 0 };
      previous.plannedMins += session.durationMinutes;
      previous.plannedPoms += session.pomodoroCount;
      plannedByCode.set(code, previous);
    }

    // Convert historical UUID keys back to the course's display name/code before aggregating.
    const actualByCode = new Map<string, { minutes: number; sessions: number }>();
    for (const [rawCode, minutes] of Object.entries(actualMinutesBySubject)) {
      if (isUnclassifiedKey(rawCode)) {
        const previous = actualByCode.get(UNCLASSIFIED_KEY) ?? { minutes: 0, sessions: 0 };
        previous.minutes += minutes;
        previous.sessions += actualSessionsBySubject[rawCode] ?? 0;
        actualByCode.set(UNCLASSIFIED_KEY, previous);
        continue;
      }
      const course = findCourse(rawCode);
      const code = normalizeCode(course?.courseCode && !isUuid(course.courseCode) ? course.courseCode : course?.name ?? rawCode);
      const previous = actualByCode.get(code) ?? { minutes: 0, sessions: 0 };
      previous.minutes += minutes;
      previous.sessions += actualSessionsBySubject[rawCode] ?? 0;
      actualByCode.set(code, previous);
    }
    for (const [code] of actualByCode) {
      if (plannedByCode.has(code)) continue;
      const course = findCourse(code);
      plannedByCode.set(code, { name: isUnclassifiedKey(code) ? "CHƯA PHÂN MÔN" : course?.name ?? (isUuid(code) ? "Môn học" : code), plannedMins: 0, plannedPoms: 0 });
    }

    return Array.from(plannedByCode.entries()).map(([code, info]) => {
      const actual = actualByCode.get(code) ?? { minutes: 0, sessions: 0 };
      const course = findCourse(code);
      const displayCode = isUnclassifiedKey(code)
        ? ""
        : course
          ? (isUuid(course.courseCode) ? "" : course.courseCode || "")
          : isUuid(code) ? "" : code;
      return {
        key: code,
        code: displayCode,
        name: isUnclassifiedKey(code) ? "CHƯA PHÂN MÔN" : course?.name ?? info.name,
        plannedMins: info.plannedMins,
        plannedPoms: info.plannedPoms,
        actualMins: actual.minutes,
        actualPoms: actual.sessions,
      };
    }).sort((a,b) => b.actualMins - a.actualMins || a.name.localeCompare(b.name,"vi"));
  }, [courses, currentProfile.sessions, actualMinutesBySubject, actualSessionsBySubject]);

  return (
    <div className="academy-planner-pane" id="academy-planner-pane">
      {/* Controls & Mode Bar */}
      <div className="planner-config-card">
        <div className="planner-mode-row">
          {MODE_OPTIONS.map((m) => (
            <button
              key={m.id}
              type="button"
              className={`planner-mode-chip ${currentProfile.mode === m.id ? "is-active" : ""}`}
              onClick={() => onSaveProfile({ ...currentProfile, mode: m.id })}
            >
              <strong>{m.label}</strong>
              <small>{m.desc}</small>
            </button>
          ))}
        </div>

        <div className="planner-settings-row">
          <label className="planner-field">
            <span>Giờ rảnh / ngày:</span>
            <input
              type="number"
              min={1}
              max={12}
              step={0.5}
              className="input font-mono"
              value={currentProfile.freeHoursPerDay}
              onChange={(e) =>
                onSaveProfile({
                  ...currentProfile,
                  freeHoursPerDay: Math.max(1, Math.min(12, Number(e.target.value) || 3)),
                })
              }
            />
          </label>

          <label className="planner-field">
            <span>Giờ ngủ:</span>
            <div className="planner-sleep-pair">
              <input
                type="time"
                className="input font-mono"
                value={currentProfile.sleepStart}
                onChange={(e) => onSaveProfile({ ...currentProfile, sleepStart: e.target.value })}
              />
              <span>–</span>
              <input
                type="time"
                className="input font-mono"
                value={currentProfile.sleepEnd}
                onChange={(e) => onSaveProfile({ ...currentProfile, sleepEnd: e.target.value })}
              />
            </div>
          </label>

          <div className="planner-windows">
            <span>Khung giờ ưu tiên:</span>
            {WINDOW_OPTIONS.map((w) => {
              const active = currentProfile.preferredWindows.includes(w.id);
              return (
                <button
                  key={w.id}
                  type="button"
                  className={`academy-preset-chip ${active ? "is-active" : ""}`}
                  onClick={() => {
                    const next = active
                      ? currentProfile.preferredWindows.filter((x) => x !== w.id)
                      : [...currentProfile.preferredWindows, w.id];
                    onSaveProfile({ ...currentProfile, preferredWindows: next });
                  }}
                >
                  {w.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="planner-settings-row">
          {(["windowStart","windowEnd"] as const).map(key=><label key={key}>{key==="windowStart"?"Rảnh từ":"Đến"}
            <input className="input" type="time" value={currentProfile[key]} onChange={e=>onSaveProfile({...currentProfile,[key]:e.target.value})}/></label>)}
          {([["sessionMinutes","Phút mỗi phiên",10,120],["breakMinutes","Nghỉ (phút)",0,60],["maxSessions","Tối đa phiên/ngày",1,40]] as const).map(([key,label,min,max])=>
            <label key={key}>{label}<input type="number" className="input" min={min} max={max} value={currentProfile[key]}
              onChange={e=>onSaveProfile({...currentProfile,[key]:Number(e.target.value)})}/></label>)}
        </div>
        <div className="planner-settings-row">Ngày nghỉ
          {Object.entries(DAY_LABELS).map(([d,label])=><label key={d}><input type="checkbox" checked={currentProfile.restDays.includes(+d)}
            onChange={e=>onSaveProfile({...currentProfile,restDays:e.target.checked?[...currentProfile.restDays,+d]:currentProfile.restDays.filter(v=>v!==+d)})}/>{label}</label>)}
        </div>
        <label><input type="checkbox" checked={available} onChange={e=>setAvailable(e.target.checked)}/> Xác nhận giờ rảnh tuần này (giờ Việt Nam). Để trống ngày có lịch thi hoặc sự kiện. Khóa buổi cần giữ trước khi tạo lại.</label>
        <div className="planner-actions-row">
          {previous && <button type="button" className="btn btn-sm" onClick={()=>{onSaveProfile({...currentProfile,sessions:previous});setPrevious(null)}}>Hoàn tác lịch</button>}
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => void handleGeneratePreview()}
            disabled={generating || !available || currentProfile.sessionMinutes<10 || currentProfile.sessionMinutes>120 || currentProfile.breakMinutes<0 || currentProfile.breakMinutes>60 || currentProfile.maxSessions<1 || currentProfile.maxSessions>40}
            id="btn-planner-optimize"
          >
            <RefreshCw size={14} className={generating ? "spin" : ""} />
            {generating ? "Đang tối ưu lịch..." : "Tối ưu lại lịch"}
          </button>

          <label className="academy-check-inline">
            <input
              type="checkbox"
              checked={useAiCoach}
              onChange={(e) => setUseAiCoach(e.target.checked)}
            />
            <span>Gửi dữ liệu học tập và lịch đến Gemini để gợi ý mục tiêu từng buổi</span>
          </label>

          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setShowBlockForm((v) => !v)}
          >
            <Plus size={14} />
            Thêm giờ học chính thức / lịch khóa ({currentProfile.blockedSlots.length})
          </button>

          <div className="planner-view-toggle">
            <button
              type="button"
              className={`btn btn-ghost btn-sm ${viewMode === "week" ? "is-active" : ""}`}
              onClick={() => setViewMode("week")}
            >
              <Calendar size={13} /> Tuần
            </button>
            <button
              type="button"
              className={`btn btn-ghost btn-sm ${viewMode === "day" ? "is-active" : ""}`}
              onClick={() => setViewMode("day")}
            >
              <List size={13} /> Ngày
            </button>
          </div>
        </div>

        {/* Add Blocked Slot Form */}
        {showBlockForm && (
          <form className="planner-block-form" onSubmit={handleAddBlockedSlot}>
            <input
              type="text"
              className="input"
              placeholder="Tên lịch (vd: IT001 trên lớp / CLB)"
              value={blkLabel}
              onChange={(e) => setBlkLabel(e.target.value)}
              required
            />
            <select
              className="input"
              value={blkDay}
              onChange={(e) => setBlkDay(Number(e.target.value))}
            >
              {Object.entries(DAY_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <input type="time" className="input font-mono" value={blkStart} onChange={(e) => setBlkStart(e.target.value)} />
            <input type="time" className="input font-mono" value={blkEnd} onChange={(e) => setBlkEnd(e.target.value)} />
            <select
              className="input"
              value={blkKind}
              onChange={(e) => setBlkKind(e.target.value as TimeBlock["kind"])}
            >
              <option value="class">Giờ học chính thức</option>
              <option value="personal">Lịch cá nhân</option>
            </select>
            <button type="submit" className="btn btn-primary btn-sm">
              <Check size={13} /> Khóa khung giờ
            </button>
          </form>
        )}

        {currentProfile.blockedSlots.length > 0 && (
          <div className="planner-blocked-chips">
            {currentProfile.blockedSlots.map((b) => (
              <span key={b.id} className="exam-meta-chip font-mono">
                <Lock size={11} /> {DAY_LABELS[b.dayOfWeek]} {b.startTime}–{b.endTime}: {b.label}
                <button
                  type="button"
                  onClick={() =>
                    onSaveProfile({
                      ...currentProfile,
                      blockedSlots: currentProfile.blockedSlots.filter((x) => x.id !== b.id),
                    })
                  }
                  aria-label="Xóa khung giờ khóa"
                >
                  <X size={11} />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Validation Warnings */}
      {!validation.valid && (
        <div className="smart-cal-banner is-warning" role="alert">
          <div className="smart-banner-head">
            <AlertTriangle size={15} />
            <strong>Phát hiện xung đột hoặc vượt quá giờ rảnh</strong>
          </div>
          <p className="smart-banner-text">
            {validation.conflicts.map((c) => c.reason).join(" · ")}
            {validation.overCapacityDays.length > 0
              ? ` · Vượt giờ rảnh ở: ${validation.overCapacityDays.map((d) => DAY_LABELS[d]).join(", ")}`
              : ""}
          </p>
        </div>
      )}

      {/* Preview Before Applying */}
      {previewData && (
        <div className="academy-import-preview" id="planner-preview-box">
          <div className="smart-review-head">
            <strong>
              <Sparkles size={14} /> Xem trước lịch tự học đề xuất ({previewData.sessions.length} buổi{" "}
              {previewData.usedAi ? "· Đã tinh chỉnh bởi Gemini AI" : "· Bộ xếp lịch nội bộ"})
            </strong>
            {previewData.warnings.length > 0 && (
              <span className="smart-review-meta">{previewData.warnings.join(" ")}</span>
            )}
          </div>
          <div className="planner-preview-list">
            {previewData.sessions.map((s) => (
              <div key={s.id} className="planner-preview-row">
                <span className="font-mono">{DAY_LABELS[s.dayOfWeek]}</span>
                <span className="font-mono">
                  {s.startTime}–{s.endTime}
                </span>
                <span className="exam-code-badge font-mono">{s.courseCode}</span>
                <span>{s.goal}</span>
                <span className="font-mono">{s.pomodoroCount} Pomodoro</span>
              </div>
            ))}
          </div>
          <div className="smart-banner-actions">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={handleApplyPreview}
              disabled={!previewData.sessions.length || !available}
              id="btn-planner-apply-preview"
            >
              <CheckCircle2 size={14} /> Áp dụng thời khóa biểu
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPreviewData(null)}>
              Hủy
            </button>
          </div>
        </div>
      )}

      {/* Schedule Grid / Daily List */}
      {currentProfile.sessions.length === 0 ? (
        <div className="academy-empty">
          <p>
            Chưa có lịch tự học. Nhấn <strong>Tối ưu lại lịch</strong> để hệ thống tự xếp lịch tự học theo lịch thi, GPA mục tiêu và giờ rảnh (không trùng giờ học chính thức hay giờ ngủ).
          </p>
        </div>
      ) : viewMode === "week" ? (
        <div className="planner-week-grid">
          {[1, 2, 3, 4, 5, 6, 7].map((day) => {
            const daySessions = currentProfile.sessions.filter((s) => s.dayOfWeek === day);
            return (
              <div
                key={day}
                className="planner-day-col"
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragSessionId) {
                    moveSessionToDay(dragSessionId, day);
                    setDragSessionId(null);
                  }
                }}
              >
                <div className="planner-day-head">
                  <strong>{DAY_LABELS[day]}</strong>
                  <small className="font-mono">
                    {daySessions.reduce((a, b) => a + b.durationMinutes, 0)}p
                  </small>
                </div>
                <div className="planner-day-slots">
                  {daySessions.length === 0 ? (
                    <span className="academy-muted">Trống</span>
                  ) : (
                    daySessions.map((s) => {
                      const daysLeft =
                        s.daysToExam ??
                        examDaysMap.get(s.courseCode.trim().toUpperCase().replace(/\s+/g, "")) ??
                        null;
                      return (
                        <div
                          key={s.id}
                          draggable={!s.locked}
                          onDragStart={() => setDragSessionId(s.id)}
                          className={`planner-slot-card ${s.locked ? "is-locked" : ""} ${s.status === "done" ? "is-done" : s.status === "missed" ? "is-missed" : ""}`}
                        >
                          <div className="planner-slot-top">
                            <span className="font-mono planner-slot-time">
                              <Clock size={11} /> {s.startTime}–{s.endTime}
                            </span>
                            <div className="planner-slot-btns">
                              <button
                                type="button"
                                className="icon-only-btn"
                                onClick={() => updateSession(s.id, (p) => ({ ...p, locked: !p.locked }))}
                                title={s.locked ? "Mở khóa buổi" : "Khóa buổi học"}
                              >
                                {s.locked ? <Lock size={11} /> : <Unlock size={11} />}
                              </button>
                              <button
                                type="button"
                                className="icon-only-btn"
                                onClick={() =>
                                  onSaveProfile({
                                    ...currentProfile,
                                    sessions: currentProfile.sessions.filter((x) => x.id !== s.id),
                                  })
                                }
                                title="Xóa buổi"
                              >
                                <Trash2 size={11} />
                              </button>
                            </div>
                          </div>

                          <div className="planner-slot-course">
                            <span className="exam-code-badge font-mono">{s.courseCode}</span>
                            <strong>{s.courseName}</strong>
                          </div>
                          <p className="planner-slot-goal">{s.goal}</p>

                          <div className="planner-slot-meta font-mono">
                            <span>{s.pomodoroCount} Pomodoro ({s.durationMinutes}p)</span>
                            {s.targetScore10 && <span>Mục tiêu: {s.targetScore10.toFixed(1)}</span>}
                            {daysLeft !== null && <span>Thi: {daysLeft} ngày</span>}
                          </div>

                          <div className="planner-slot-actions">
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() =>
                                onStartPomodoro(s.courseCode, Math.min(60, Math.max(15, s.durationMinutes >= 50 ? 25 : s.durationMinutes)), s.goal)
                              }
                            >
                              <Play size={12} /> Bắt đầu tu luyện
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() =>
                                updateSession(s.id, (p) => ({
                                  ...p,
                                  status: p.status === "done" ? "planned" : "done",
                                }))
                              }
                            >
                              {s.status === "done" ? "Hoàn thành ✓" : "Đánh dấu xong"}
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="planner-day-list-wrap">
          <div className="planner-day-tabs">
            {[1, 2, 3, 4, 5, 6, 7].map((d) => (
              <button
                key={d}
                type="button"
                className={`academy-preset-chip ${selectedDay === d ? "is-active" : ""}`}
                onClick={() => setSelectedDay(d)}
              >
                {DAY_LABELS[d]}
              </button>
            ))}
          </div>
          <div className="planner-day-list">
            {currentProfile.sessions
              .filter((s) => s.dayOfWeek === selectedDay)
              .map((s) => (
                <div key={s.id} className="planner-slot-card">
                  <div className="planner-slot-top">
                    <span className="font-mono">
                      <CalendarClock size={13} /> {s.startTime}–{s.endTime} · {s.durationMinutes} phút ({s.pomodoroCount} Pomodoro)
                    </span>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => onStartPomodoro(s.courseCode, 25, s.goal)}
                    >
                      <Play size={12} /> Bắt đầu tu luyện
                    </button>
                  </div>
                  <strong>
                    [{s.courseCode}] {s.courseName}
                  </strong>
                  <p className="planner-slot-goal">{s.goal}</p>
                  <div className="planner-slot-edit-row">
                    <label>
                      Thời lượng (phút):
                      <input
                        type="number"
                        min={25}
                        max={180}
                        step={5}
                        className="input font-mono"
                        value={s.durationMinutes}
                        onChange={(e) => {
                          const dur = Math.max(25, Math.min(180, Number(e.target.value) || 50));
                          updateSession(s.id, (p) => ({
                            ...p,
                            durationMinutes: dur,
                            endTime: minutesToTime(timeToMinutes(p.startTime) + dur),
                            pomodoroCount: Math.max(1, Math.round(dur / 25)),
                          }));
                        }}
                      />
                    </label>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* Pomodoro Planned vs Actual Summary (Read-only sync with Học phủ cũ) */}
      {subjectProgress.length > 0 && (
        <div className="planner-progress-box">
          <h4>
            <Flame size={15} /> Tiến độ Tu luyện Pomodoro theo môn (Đồng bộ Học phủ · Mục tiêu ngày: {legacyDailyGoalMins}p)
          </h4>
          <div className="planner-progress-grid">
            {subjectProgress.map((sp) => {
              const mastery = sp.actualMins >= 300 ? "Thuần thục" : sp.actualMins >= 120 ? "Tinh thông" : sp.actualMins > 0 ? "Nhập môn" : "Chưa tu luyện";
              return (
                <div key={sp.key} className="planner-progress-item">
                  {sp.code && <span className="exam-code-badge font-mono">{sp.code}</span>}
                  <span>
                    {sp.name} · <small className="academy-muted">{mastery}</small>
                  </span>
                  <span className="font-mono">
                    Thực tế: <strong>{sp.actualMins}p</strong> ({sp.actualPoms} phiên) / Kế hoạch:{" "}
                    <strong>{sp.plannedMins}p</strong> ({sp.plannedPoms} phiên)
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
});
