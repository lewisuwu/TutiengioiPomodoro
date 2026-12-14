import { withAcademicContext } from "@/lib/uit/runtime";
import { mergePreferences } from "@/lib/mergePreferences";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  getVietnamDateKey,
  parsePreferences,
  type SmartCalendarRateWindow,
} from "@/lib/realms";
import { callGeminiGenerateContent } from "@/lib/geminiClient";
import {
  generateDeterministicStudyPlan, vietnamMinutes, type Availability,
  validateStudySchedule,
  type PreferredWindow,
  type StudyMode,
  type StudySessionSlot,
  type TimeBlock,
} from "@/lib/studyPlannerEngine";
import type { UitCourseRecord } from "@/lib/uitGpaEngine";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const RATE_WINDOW_MS = 10 * 60 * 1000;
const MAX_AI_CALLS_PER_WINDOW = 8;
const MAX_AI_CALLS_PER_DAY = 30;
const GEMINI_TIMEOUT_MS = 20_000;

function checkRateLimit(
  current: SmartCalendarRateWindow | undefined,
  nowMs: number,
  dayKey: string
): { allowed: boolean; nextWindow: SmartCalendarRateWindow; reason?: string } {
  const prev = current ?? { windowStart: nowMs, windowCount: 0, dayKey, dayCount: 0 };
  const dayCount = prev.dayKey === dayKey ? prev.dayCount : 0;
  if (dayCount >= MAX_AI_CALLS_PER_DAY) {
    return {
      allowed: false,
      nextWindow: prev,
      reason: `Đã đạt giới hạn ${MAX_AI_CALLS_PER_DAY} lượt AI trong ngày. Đã tạo lịch tự học bằng thuật toán nội bộ.`,
    };
  }
  const inWindow = nowMs - prev.windowStart < RATE_WINDOW_MS;
  const windowStart = inWindow ? prev.windowStart : nowMs;
  const windowCount = inWindow ? prev.windowCount : 0;
  if (windowCount >= MAX_AI_CALLS_PER_WINDOW) {
    return {
      allowed: false,
      nextWindow: prev,
      reason: "Thao tác AI quá nhanh. Đã tạo lịch tự học bằng thuật toán nội bộ.",
    };
  }
  return {
    allowed: true,
    nextWindow: { windowStart, windowCount: windowCount + 1, dayKey, dayCount: dayCount + 1 },
  };
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
    }

    const body = (await request.json()) as Availability & {
      courses?: UitCourseRecord[];
      mode?: StudyMode;
      freeHoursPerDay?: number;
      preferredWindows?: PreferredWindow[];
      sleepStart?: string;
      sleepEnd?: string;
      blockedSlots?: TimeBlock[];
      existingLockedSessions?: StudySessionSlot[];
      useAi?: boolean;
    };

    const availability: Availability = {
      sessionMinutes:body.sessionMinutes??25, breakMinutes:body.breakMinutes??5, maxSessions:body.maxSessions??12,
      windowStart:body.windowStart, windowEnd:body.windowEnd, restDays:body.restDays??[],
    };
    const clock = /^([01]\d|2[0-3]):[0-5]\d$/;
    if (!body.windowStart || !body.windowEnd || !clock.test(body.windowStart) || !clock.test(body.windowEnd) ||
        body.windowStart>=body.windowEnd || !Array.isArray(availability.restDays) ||
        ![availability.sessionMinutes,availability.breakMinutes,availability.maxSessions].every(Number.isInteger) ||
        !Number.isFinite(body.freeHoursPerDay)) {
      return NextResponse.json({error:"Hãy xác nhận thời gian rảnh và thời lượng mỗi phiên."},{status:400});
    }
    const prefs = parsePreferences(user.preferences);
    const courses =
      Array.isArray(body.courses) && body.courses.length > 0
        ? body.courses.slice(0, 120)
        : prefs.gpaProfile?.courses ?? [];

    const mode: StudyMode =
      body.mode === "relaxed" || body.mode === "sprint" ? body.mode : "balanced";
    const freeHoursPerDay = Math.max(
      1,
      Math.min(12, Number(body.freeHoursPerDay) || prefs.studyPlannerProfile?.freeHoursPerDay || 3)
    );
    const preferredWindows: PreferredWindow[] =
      Array.isArray(body.preferredWindows) && body.preferredWindows.length > 0
        ? body.preferredWindows
        : prefs.studyPlannerProfile?.preferredWindows ?? ["evening", "afternoon"];
    const sleepStart =
      typeof body.sleepStart === "string" && /^\d{1,2}:\d{2}$/.test(body.sleepStart)
        ? body.sleepStart
        : prefs.studyPlannerProfile?.sleepStart ?? "23:00";
    const sleepEnd =
      typeof body.sleepEnd === "string" && /^\d{1,2}:\d{2}$/.test(body.sleepEnd)
        ? body.sleepEnd
        : prefs.studyPlannerProfile?.sleepEnd ?? "06:30";
    const blockedSlots = Array.isArray(body.blockedSlots)
      ? body.blockedSlots.slice(0, 80)
      : prefs.studyPlannerProfile?.blockedSlots ?? [];
    const existingLockedSessions = Array.isArray(body.existingLockedSessions)
      ? body.existingLockedSessions.filter((s) => s.locked).slice(0, 60)
      : [];

    // Aggregate actual completed Pomodoro minutes per subject for this user
    const completedRows = await prisma.focusSession.findMany({
      where: { userId: user.id, status: "COMPLETED", mode: "FOCUS" },
      select: { subjectCode: true, plannedMinutes: true },
    });
    const pomodoroMinutesBySubject: Record<string, number> = {};
    for (const r of completedRows) {
      const code = (r.subjectCode ?? "").trim().toUpperCase().replace(/\s+/g, "");
      if (!code) continue;
      pomodoroMinutesBySubject[code] = (pomodoroMinutesBySubject[code] ?? 0) + r.plannedMinutes;
    }

    const todayVn = getVietnamDateKey();
    const generated = generateDeterministicStudyPlan({
      ...availability, nowMinutes:vietnamMinutes(),
      courses,
      examDeadlines: prefs.examDeadlines ?? [],
      todayVn,
      mode,
      freeHoursPerDay,
      preferredWindows,
      sleepStart,
      sleepEnd,
      blockedSlots,
      existingLockedSessions,
      pomodoroMinutesBySubject,
    });

    let sessions = generated.sessions;
    const warnings = [...generated.warnings];
    let usedAi = false;
    let modelUsed: string | undefined;

    const apiKey = (process.env.GEMINI_API_KEY ?? "").trim();

    if (body.useAi && apiKey && sessions.length > 0) {
      const nowMs = Date.now();
      const limit = checkRateLimit(prefs.aiAdvisorRateWindow, nowMs, todayVn);
      if (!limit.allowed) {
        warnings.push(limit.reason ?? "Vượt giới hạn AI, sử dụng lịch thuật toán nội bộ.");
      } else {
        await mergePreferences(user, { ...prefs, aiAdvisorRateWindow: limit.nextWindow });

        try {
          const compactSlots = sessions.slice(0, 24).map((s) => ({
            id: s.id,
            day: s.dayOfWeek,
            time: `${s.startTime}-${s.endTime}`,
            code: s.courseCode,
            name: s.courseName,
            daysToExam: s.daysToExam,
            target10: s.targetScore10,
            currentGoal: s.goal,
          }));
          const ai = await callGeminiGenerateContent({
            tier: "lite",
            timeoutMs: GEMINI_TIMEOUT_MS,
            requiredCapabilities: { json: true },
          body: withAcademicContext({
              system_instruction: {
                parts: [
                  {
                    text: [
                      "You are Thiên Đạo Học Trình AI Study Coach for UIT students.",
                      "Given pre-verified conflict-free study slots, refine each slot's `goal` into a concise, actionable Vietnamese study objective (max 70 chars, e.g. 'Ôn chương 3 + giải 2 đề trắc nghiệm IT001').",
                      "NEVER change time, duration, or courseCode. Return JSON: {\"goals\":[{\"id\":\"...\",\"goal\":\"...\"}]}",
                    ].join("\n"),
                  },
                ],
              },
              contents: [{ role: "user", parts: [{ text: JSON.stringify({ mode, slots: compactSlots }) }] }],
              generationConfig: {
                temperature: 0.3,
                maxOutputTokens: 1024,
                responseMimeType: "application/json",
              },
            }, prefs.gpaProfile, prefs.academicKnowledge?.profile),
          });
          if (ai.ok && ai.text) {
            const parsed = JSON.parse(ai.text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, ""));
            const goalMap = new Map<string, string>();
            for (const g of Array.isArray(parsed?.goals) ? parsed.goals : []) {
              if (g && typeof g.id === "string" && typeof g.goal === "string" && g.goal.trim()) {
                goalMap.set(g.id, g.goal.trim().slice(0, 90));
              }
            }
            if (goalMap.size > 0) {
              sessions = sessions.map((s) => (goalMap.has(s.id) ? { ...s, goal: goalMap.get(s.id)! } : s));
              usedAi = true;
              modelUsed = ai.modelUsed;
            }
          } else if (!ai.ok) {
            warnings.push(ai.errorMessage ?? `Gemini AI tạm không khả dụng (HTTP ${ai.status}), đã dùng lịch tối ưu nội bộ.`);
          }
        } catch {
          warnings.push("Không kết nối được Gemini AI, đã dùng lịch tối ưu nội bộ.");
        }
      }
    }

    const validation = validateStudySchedule({
      ...availability, todayVn, examDeadlines:prefs.examDeadlines, nowMinutes:vietnamMinutes(),
      sessions,
      blockedSlots,
      sleepStart,
      sleepEnd,
      freeHoursPerDay,
    });

    return NextResponse.json({
      ok: true,
      sessions,
      warnings,
      validation,
      pomodoroMinutesBySubject,
      usedAi,
      modelUsed,
    });
  } catch (err) {
    console.error("POST /api/study-planner/generate error:", err);
    return NextResponse.json({ error: "Không thể tạo thời khóa biểu tự học lúc này." }, { status: 500 });
  }
}
