import type { ExamDeadlineItem } from "./realms";
import { evaluateCourse, type UitCourseRecord } from "./uitGpaEngine";

export type StudyMode = "relaxed" | "balanced" | "sprint";
export type PreferredWindow = "morning" | "afternoon" | "evening";
export type StudyFocusType = "theory" | "practice" | "mock_exam" | "review_errors";

export interface TimeBlock {
  id: string;
  label: string;
  dayOfWeek: number; // 1 (Mon) .. 7 (Sun)
  startTime: string; // "HH:MM"
  endTime: string; // "HH:MM"
  kind: "class" | "sleep" | "personal";
  locked: boolean;
  courseCode?: string;
}

export interface StudySessionSlot {
  id: string;
  dayOfWeek: number; // 1 (Mon) .. 7 (Sun)
  date?: string; // YYYY-MM-DD
  startTime: string; // "HH:MM"
  endTime: string; // "HH:MM"
  durationMinutes: number;
  pomodoroCount: number;
  breakMinutes: number;
  courseCode: string;
  courseName: string;
  goal: string;
  focusType: StudyFocusType;
  targetScore10?: number | null;
  daysToExam?: number | null;
  priorityScore: number;
  locked: boolean;
  completedPomodoros: number;
  status: "planned" | "in_progress" | "done" | "missed";
}

export interface Availability {
  windowStart?: string;
  windowEnd?: string;
  restDays?: number[];
  sessionMinutes?: number;
  breakMinutes?: number;
  maxSessions?: number;
}

export interface StudyPlannerProfile extends Availability {
  mode: StudyMode;
  freeHoursPerDay: number;
  preferredWindows: PreferredWindow[];
  sleepStart: string; // "23:00"
  sleepEnd: string; // "06:30"
  blockedSlots: TimeBlock[];
  sessions: StudySessionSlot[];
  lastOptimizedHash?: string;
  updatedAt?: string;
}

export const DEFAULT_STUDY_PLANNER_PROFILE: StudyPlannerProfile = {
  mode: "balanced",
  freeHoursPerDay: 3,
  preferredWindows: ["evening", "afternoon"],
  sleepStart: "23:00",
  sleepEnd: "06:30",
  blockedSlots: [],
  sessions: [],
};

export const DAY_LABELS: Record<number, string> = {
  1: "Thứ 2",
  2: "Thứ 3",
  3: "Thứ 4",
  4: "Thứ 5",
  5: "Thứ 6",
  6: "Thứ 7",
  7: "Chủ nhật",
};

export function timeToMinutes(hhmm: string): number {
  const m = hhmm.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return 0;
  const h = Math.max(0, Math.min(23, Number(m[1])));
  const min = Math.max(0, Math.min(59, Number(m[2])));
  return h * 60 + min;
}

export function minutesToTime(totalMin: number): string {
  const clamped = ((Math.round(totalMin) % 1440) + 1440) % 1440;
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function intervalsOverlap(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && bStart < aEnd;
}

export function checkSlotConflict(params: {
  dayOfWeek: number;
  startMin: number;
  endMin: number;
  blockedSlots: TimeBlock[];
  sleepStart: string;
  sleepEnd: string;
}): { conflict: boolean; reason?: string } {
  const { dayOfWeek, startMin, endMin, blockedSlots, sleepStart, sleepEnd } = params;
  if (endMin <= startMin) {
    return { conflict: true, reason: "Giờ kết thúc phải sau giờ bắt đầu." };
  }

  // Check sleep window (may wrap midnight, e.g., 23:00 -> 06:30)
  const sStart = timeToMinutes(sleepStart || "23:00");
  const sEnd = timeToMinutes(sleepEnd || "06:30");
  if (sStart > sEnd) {
    // Wraps midnight: [sStart, 1440) and [0, sEnd)
    if (intervalsOverlap(startMin, endMin, sStart, 1440) || intervalsOverlap(startMin, endMin, 0, sEnd)) {
      return { conflict: true, reason: `Trùng giờ ngủ (${sleepStart}–${sleepEnd})` };
    }
  } else if (sStart < sEnd) {
    if (intervalsOverlap(startMin, endMin, sStart, sEnd)) {
      return { conflict: true, reason: `Trùng giờ ngủ (${sleepStart}–${sleepEnd})` };
    }
  }

  for (const b of blockedSlots) {
    if (b.dayOfWeek !== dayOfWeek) continue;
    const bStart = timeToMinutes(b.startTime);
    const bEnd = timeToMinutes(b.endTime);
    if (intervalsOverlap(startMin, endMin, bStart, bEnd)) {
      return { conflict: true, reason: `Trùng lịch "${b.label}" (${b.startTime}–${b.endTime})` };
    }
  }

  return { conflict: false };
}

export function vietnamMinutes(now = new Date()) {
  return timeToMinutes(now.toLocaleTimeString("en-GB",{timeZone:"Asia/Ho_Chi_Minh",hour:"2-digit",minute:"2-digit"}));
}

export function validateStudySchedule(params: Availability & {
  examDeadlines?: ExamDeadlineItem[];
  todayVn?: string;
  nowMinutes?: number;
  sessions: StudySessionSlot[];
  blockedSlots: TimeBlock[];
  sleepStart: string;
  sleepEnd: string;
  freeHoursPerDay: number;
}): {
  valid: boolean;
  conflicts: Array<{ sessionId: string; reason: string }>;
  overCapacityDays: number[];
} {
  const conflicts: Array<{ sessionId: string; reason: string }> = [];
  const minutesByDay = new Map<number, number>();
  const maxMinPerDay = Math.max(30, Math.round(params.freeHoursPerDay * 60));

  for (let i = 0; i < params.sessions.length; i++) {
    const s = params.sessions[i];
    const startMin = timeToMinutes(s.startTime);
    const endMin = timeToMinutes(s.endTime);
    const date = params.todayVn ? getVietnamWeekDates(params.todayVn)[s.dayOfWeek] : s.date;
    const invalidDate = date && params.todayVn && (date < params.todayVn ||
      (date === params.todayVn && startMin < (params.nowMinutes ?? 0)) || (s.date && date !== s.date));
    if (s.status==="planned" && (invalidDate || params.restDays?.includes(s.dayOfWeek) ||
        !Number.isInteger(s.dayOfWeek) || s.dayOfWeek<1 || s.dayOfWeek>7 ||
        (params.windowStart && startMin<timeToMinutes(params.windowStart)) ||
        (params.windowEnd && endMin>timeToMinutes(params.windowEnd)) ||
        endMin-startMin !== s.durationMinutes || (params.sessionMinutes && s.durationMinutes!==params.sessionMinutes) ||
        params.examDeadlines?.some(e=>!e.done && e.date===date) ||
        params.sessions.filter(other=>other.dayOfWeek===s.dayOfWeek).length>(params.maxSessions ?? 100))) {
      conflicts.push({sessionId:s.id, reason:"Ngoài thời gian rảnh, sai thời lượng hoặc trùng ngày thi / hạn nộp."});
    }
    const chk = checkSlotConflict({
      dayOfWeek: s.dayOfWeek,
      startMin,
      endMin,
      blockedSlots: params.blockedSlots,
      sleepStart: params.sleepStart,
      sleepEnd: params.sleepEnd,
    });
    if (chk.conflict) {
      conflicts.push({ sessionId: s.id, reason: chk.reason || "Xung đột lịch" });
    }

    // Check overlap with other study sessions on same day
    for (let j = i + 1; j < params.sessions.length; j++) {
      const o = params.sessions[j];
      if (o.dayOfWeek !== s.dayOfWeek) continue;
      if (intervalsOverlap(startMin, endMin+(params.breakMinutes??0), timeToMinutes(o.startTime), timeToMinutes(o.endTime)+(params.breakMinutes??0))) {
        conflicts.push({
          sessionId: o.id,
          reason: `Trùng với buổi học ${s.courseCode} (${s.startTime}–${s.endTime})`,
        });
      }
    }

    minutesByDay.set(s.dayOfWeek, (minutesByDay.get(s.dayOfWeek) ?? 0) + s.durationMinutes);
  }

  const overCapacityDays: number[] = [];
  for (const [day, mins] of minutesByDay.entries()) {
    if (mins > maxMinPerDay) overCapacityDays.push(day);
  }

  return {
    valid: conflicts.length === 0 && overCapacityDays.length === 0,
    conflicts,
    overCapacityDays,
  };
}

function normCode(v?: string): string {
  return (v ?? "").trim().toUpperCase().replace(/\s+/g, "");
}

function daysBetweenIso(todayIso: string, targetIso: string): number {
  const t1 = Date.parse(todayIso + "T00:00:00Z");
  const t2 = Date.parse(targetIso + "T00:00:00Z");
  if (!Number.isFinite(t1) || !Number.isFinite(t2)) return 99;
  return Math.round((t2 - t1) / 86400000);
}

function getWindowRanges(preferred: PreferredWindow[]): Array<[number, number]> {
  const map: Record<PreferredWindow, [number, number]> = {
    morning: [7 * 60, 11 * 60 + 30],
    afternoon: [13 * 60 + 30, 17 * 60 + 30],
    evening: [18 * 60 + 30, 22 * 60 + 30],
  };
  const list = preferred.length > 0 ? preferred : (["evening", "afternoon", "morning"] as PreferredWindow[]);
  const allOrder: PreferredWindow[] = [...list];
  for (const w of ["evening", "afternoon", "morning"] as PreferredWindow[]) {
    if (!allOrder.includes(w)) allOrder.push(w);
  }
  return allOrder.map((w) => map[w]);
}

export function getVietnamWeekDates(todayIso: string): Record<number, string> {
  const base = Date.parse(todayIso + "T00:00:00Z");
  if (!Number.isFinite(base)) return {};
  const d = new Date(base);
  const dow = (d.getUTCDay() + 6) % 7 + 1; // 1..7 (Mon..Sun)
  const out: Record<number, string> = {};
  for (let day = 1; day <= 7; day++) {
    const dt = new Date(base + (day - dow) * 86400000);
    out[day] = dt.toISOString().slice(0, 10);
  }
  return out;
}

export function generateDeterministicStudyPlan(params: Availability & {
  nowMinutes?: number;
  courses: UitCourseRecord[];
  examDeadlines: ExamDeadlineItem[];
  todayVn: string;
  mode: StudyMode;
  freeHoursPerDay: number;
  preferredWindows: PreferredWindow[];
  sleepStart: string;
  sleepEnd: string;
  blockedSlots: TimeBlock[];
  existingLockedSessions?: StudySessionSlot[];
  pomodoroMinutesBySubject?: Record<string, number>;
}): {
  sessions: StudySessionSlot[];
  warnings: string[];
} {
  const {
    courses,
    examDeadlines,
    todayVn,
    mode,
    freeHoursPerDay,
    preferredWindows,
    sleepStart,
    sleepEnd,
    blockedSlots,
    existingLockedSessions = [],
    pomodoroMinutesBySubject = {},
  } = params;

  const warnings: string[] = [];
  const weekDates = getVietnamWeekDates(todayVn);

  // Filter active study subjects (unlocked/projected/pending, or any course with upcoming exam)
  const examByKey = new Map<string, number>();
  for (const ex of examDeadlines) {
    if (ex.done) continue;
    const dl = daysBetweenIso(todayVn, ex.date);
    if (dl < 0) continue;
    for(const key of [normCode(ex.classCode),normCode(ex.courseCode)]) {
      if(key) examByKey.set(key,Math.min(dl,examByKey.get(key)??Infinity));
    }
  }

  const fallbackCourses = courses.filter(c=>!c.courseExempt && !c.specialGrade && c.status!=="official");
  if (fallbackCourses.length === 0) {
    return {
      sessions: [...existingLockedSessions],
      warnings: ["Chưa có môn học nào trong Bảng điểm để xếp lịch tự học."],
    };
  }

  // Score priority for each subject: target gap, credits, remaining weight ratio W, confirmed exam/project deadline, confidence, Pomodoro stats
  const ranked = fallbackCourses
    .map((c) => {
      const ev = evaluateCourse(c);
      const calDays =
        examByKey.get(normCode(c.classCode)) ?? examByKey.get(normCode(c.courseCode)) ?? null;
      const confirmedAssessmentDays =
        c.assessmentDeadline && /^\d{4}-\d{2}-\d{2}$/.test(c.assessmentDeadline)
          ? Math.max(0, daysBetweenIso(todayVn, c.assessmentDeadline))
          : null;
      const daysToExam =
        calDays !== null && confirmedAssessmentDays !== null
          ? Math.min(calDays, confirmedAssessmentDays)
          : calDays ?? confirmedAssessmentDays;
      const target10 = c.targetScore10 ?? c.manualFinal10 ?? 8.0;
      const currentRef = ev.score10 ?? ev.currentPace10 ?? 5.5;
      const gap = Math.max(0, target10 - currentRef);
      const remainingWeightBoost = ev.hasValidWeights ? ev.missingWeightRatio * 20 : 10;
      const confBoost = c.confidence === "low" ? 18 : c.confidence === "high" ? 0 : 8;
      const examBoost = daysToExam !== null ? Math.max(0, 40 - daysToExam * 1.5) : 5;
      const studiedMins = pomodoroMinutesBySubject[normCode(c.courseCode)] ?? 0;
      const studiedPenalty = Math.min(12, Math.floor(studiedMins / 60));

      const priorityScore = Math.round(
        c.credits * 6 + gap * 10 + remainingWeightBoost + confBoost + examBoost - studiedPenalty
      );

      return {
        course: c,
        target10,
        daysToExam,
        priorityScore,
      };
    })
    .sort((a, b) => b.priorityScore - a.priorityScore);

  const modeFactor = mode === "relaxed" ? 0.7 : mode === "sprint" ? 1.0 : 0.85;
  const sessionBlockMins = Math.max(10,Math.min(120,Math.round(params.sessionMinutes ?? 25)));
  const breakMinutes = Math.max(0,Math.min(60,Math.round(params.breakMinutes ?? 5)));
  const limit = Math.max(1,Math.min(40,Math.round(params.maxSessions ?? 12)));
  const dailyBudgetMins = Math.min(freeHoursPerDay*60, Math.max(sessionBlockMins,Math.floor(freeHoursPerDay * 60 * modeFactor)));
  const ranges: Array<[number,number]> = params.windowStart && params.windowEnd
    ? [[timeToMinutes(params.windowStart),timeToMinutes(params.windowEnd)]] : getWindowRanges(preferredWindows);

  const sessions: StudySessionSlot[] = [...existingLockedSessions];
  let courseCursor = 0;

  const focusRotation: Array<{ type: StudyFocusType; label: string }> = [
    { type: "theory", label: "Ôn trọng tâm lý thuyết & công thức" },
    { type: "practice", label: "Giải bài tập & lab trọng điểm" },
    { type: "mock_exam", label: "Luyện đề thi mẫu bấm giờ" },
    { type: "review_errors", label: "Tổng hợp & sửa lỗi sai" },
  ];

  for (let day = 1; day <= 7; day++) {
    const lockedToday = sessions.filter((s) => s.dayOfWeek === day);
    let usedToday = lockedToday.reduce((sum, s) => sum + s.durationMinutes, 0);

    const date = weekDates[day];
    // Học Lịch does not provide reliable end times. Reserve the entire event day.
    if(date<todayVn || params.restDays?.includes(day) || examDeadlines.some(e=>!e.done && e.date===date)) continue;
    const remaining = ranked.filter(r=>r.daysToExam===null || r.daysToExam>daysBetweenIso(todayVn,date));
    if (!remaining.length) continue;
    let count = lockedToday.length;
    for (const [winStart, winEnd] of ranges) {
      const first = date===todayVn ? Math.max(winStart,params.nowMinutes??0) : winStart;
      for (let cursor = first; cursor + sessionBlockMins <= winEnd; cursor += 5) {
        const dur = sessionBlockMins;
        if (usedToday + dur > dailyBudgetMins || count>=limit) break;

        const conflictBlocked = checkSlotConflict({
          dayOfWeek: day,
          startMin: cursor,
          endMin: cursor + dur,
          blockedSlots,
          sleepStart,
          sleepEnd,
        });
        if (conflictBlocked.conflict) continue;

        const overlapExisting = sessions.some(
          (s) =>
            s.dayOfWeek === day &&
            intervalsOverlap(cursor, cursor + dur + breakMinutes, timeToMinutes(s.startTime), timeToMinutes(s.endTime)+breakMinutes)
        );
        if (overlapExisting) continue;

        const picked = remaining[courseCursor % remaining.length];
        const focusIdx = (day + courseCursor) % focusRotation.length;
        const focus =
          picked.daysToExam !== null && picked.daysToExam <= 5
            ? focusRotation[2] // mock_exam when exam <= 5 days
            : focusRotation[focusIdx];
        courseCursor++;

        const pomodoroCount = 1;

        sessions.push({
          id: `st_${day}_${cursor}_${picked.course.courseCode}`,
          dayOfWeek: day,
          date: weekDates[day],
          startTime: minutesToTime(cursor),
          endTime: minutesToTime(cursor + dur),
          durationMinutes: dur,
          pomodoroCount,
          breakMinutes,
          courseCode: picked.course.courseCode,
          courseName: picked.course.name,
          goal: `${focus.label} (${picked.course.courseCode})`,
          focusType: focus.type,
          targetScore10: picked.target10,
          daysToExam: picked.daysToExam,
          priorityScore: picked.priorityScore,
          locked: false,
          completedPomodoros: 0,
          status: "planned",
        });
        count++;
        usedToday += dur;
        cursor += dur + breakMinutes - 5;
      }
    }
  }

  if (sessions.length === existingLockedSessions.length) {
    warnings.push("Không tìm thấy khung giờ trống phù hợp ngoài giờ học chính thức và giờ ngủ. Hãy tăng số giờ rảnh hoặc điều chỉnh khung giờ yêu thích.");
  }

  return {
    sessions: sessions.sort((a, b) => a.dayOfWeek - b.dayOfWeek || timeToMinutes(a.startTime) - timeToMinutes(b.startTime)),
    warnings,
  };
}
