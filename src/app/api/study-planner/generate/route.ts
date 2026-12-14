import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  getVietnamDateKey,
  parsePreferences,
  type SmartCalendarRateWindow,
} from "@/lib/realms";
import { DEFAULT_GEMINI_MODEL } from "@/lib/geminiCalendar";
import {
  generateDeterministicStudyPlan,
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

    const body = (await request.json()) as {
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
    const primaryModel = (process.env.GEMINI_MODEL ?? "").trim() || DEFAULT_GEMINI_MODEL;

    if (body.useAi && apiKey && sessions.length > 0) {
      const nowMs = Date.now();
      const limit = checkRateLimit(prefs.aiAdvisorRateWindow, nowMs, todayVn);
      if (!limit.allowed) {
        warnings.push(limit.reason ?? "Vượt giới hạn AI, sử dụng lịch thuật toán nội bộ.");
      } else {
        await prisma.user.update({
          where: { id: user.id },
          data: { preferences: JSON.stringify({ ...prefs, aiAdvisorRateWindow: limit.nextWindow }) },
        });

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
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(primaryModel)}:generateContent`;
          const aiRes = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
            body: JSON.stringify({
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
            }),
            signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
          });
          if (aiRes.ok) {
            const payload = (await aiRes.json()) as {
              candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
            };
            const raw = payload?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
            const parsed = JSON.parse(raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, ""));
            const goalMap = new Map<string, string>();
            for (const g of Array.isArray(parsed?.goals) ? parsed.goals : []) {
              if (g && typeof g.id === "string" && typeof g.goal === "string" && g.goal.trim()) {
                goalMap.set(g.id, g.goal.trim().slice(0, 90));
              }
            }
            if (goalMap.size > 0) {
              sessions = sessions.map((s) => (goalMap.has(s.id) ? { ...s, goal: goalMap.get(s.id)! } : s));
              usedAi = true;
              modelUsed = primaryModel;
            }
          } else if (aiRes.status === 429 || aiRes.status === 503) {
            warnings.push(`Gemini AI tạm bận (HTTP ${aiRes.status}), đã dùng lịch tối ưu nội bộ.`);
          }
        } catch {
          warnings.push("Không kết nối được Gemini AI, đã dùng lịch tối ưu nội bộ.");
        }
      }
    }

    const validation = validateStudySchedule({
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
