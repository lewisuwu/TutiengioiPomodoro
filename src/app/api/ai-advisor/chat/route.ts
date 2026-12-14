import { createHash } from "node:crypto";
import { mergePreferences } from "@/lib/mergePreferences";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  getVietnamDateKey,
  parsePreferences,
  type SmartCalendarRateWindow,
} from "@/lib/realms";
import {
  callGeminiWithTextRecovery,
  type GeminiRoutingMode,
} from "@/lib/geminiClient";
import {
  appendTurnToSharedState,
  buildLayeredGeminiRequest,
  createInitialConversationState,
  upsertTaskCheckpoint,
  type TaskCheckpoint,
} from "@/lib/sharedContextEngine";
import {
  computeFullGpaReport,
  optimizeGpaTarget,
  verifyAiProposedPlan,
  type OptimizerCourseProposal,
  type UitCourseRecord,
} from "@/lib/uitGpaEngine";
import { buildMultiCourseStrategyReport } from "@/lib/multiCoursePriorityEngine";
import {
  generateDeterministicStudyPlan,
  validateStudySchedule,
  type StudyMode,
  type StudySessionSlot,
} from "@/lib/studyPlannerEngine";
import { buildRuntimeAcademicContext } from "@/lib/uit/context-builder";
import { createInitialAcademicKnowledgeState } from "@/lib/uit/knowledge-provider";
import { sanitizeUntrustedSourceText } from "@/lib/uit/source-registry";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const RATE_WINDOW_MS = 10 * 60 * 1000;
const MAX_CHAT_PER_WINDOW = 12;
const MAX_CHAT_PER_DAY = 60;
const GEMINI_TIMEOUT_MS = 28_000;
const MAX_INLINE_IMAGE_BYTES = 2.5 * 1024 * 1024;

interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

function checkChatRateLimit(
  current: SmartCalendarRateWindow | undefined,
  nowMs: number,
  dayKey: string
): { allowed: boolean; nextWindow: SmartCalendarRateWindow; reason?: string } {
  const prev = current ?? { windowStart: nowMs, windowCount: 0, dayKey, dayCount: 0 };
  const dayCount = prev.dayKey === dayKey ? prev.dayCount : 0;
  if (dayCount >= MAX_CHAT_PER_DAY) {
    return {
      allowed: false,
      nextWindow: prev,
      reason: `Bạn đã dùng hết ${MAX_CHAT_PER_DAY} lượt hỏi AI Quân Sư hôm nay. Bảng tính GPA & Target Optimizer vẫn hoạt động bình thường.`,
    };
  }
  const inWindow = nowMs - prev.windowStart < RATE_WINDOW_MS;
  const windowStart = inWindow ? prev.windowStart : nowMs;
  const windowCount = inWindow ? prev.windowCount : 0;
  if (windowCount >= MAX_CHAT_PER_WINDOW) {
    return {
      allowed: false,
      nextWindow: prev,
      reason: "Bạn đang hỏi AI hơi nhanh (tối đa 12 lượt / 10 phút). Vui lòng đợi ít phút.",
    };
  }
  return {
    allowed: true,
    nextWindow: { windowStart, windowCount: windowCount + 1, dayKey, dayCount: dayCount + 1 },
  };
}

function daysBetweenIso(todayIso: string, targetIso: string): number {
  const t1 = Date.parse(todayIso + "T00:00:00Z");
  const t2 = Date.parse(targetIso + "T00:00:00Z");
  if (!Number.isFinite(t1) || !Number.isFinite(t2)) return 0;
  return Math.round((t2 - t1) / 86400000);
}

function fmtGpa(v: number | null | undefined): string {
  return v !== null && v !== undefined && Number.isFinite(v) ? v.toFixed(2) : "—";
}

/**
 * Deterministic offline advisor response when Gemini API key is absent or returns 429/503,
 * ensuring the user ALWAYS receives mathematically verified UIT GPA guidance.
 */
function buildDeterministicFallbackReply(params: {
  reason: string;
  targetGpa4: number;
  report: ReturnType<typeof computeFullGpaReport>;
  optimizer: ReturnType<typeof optimizeGpaTarget>;
  upcomingExams: Array<{ name: string; courseCode?: string; daysLeft: number; date: string }>;
}): { reply: string; verifiedPlan?: { title: string; verifiedGpa4: number | null; verifiedGpa10: number | null; proposals: OptimizerCourseProposal[] } } {
  const { reason, targetGpa4, report, optimizer, upcomingExams } = params;
  const lines: string[] = [
    `> ⚠️ **Chế độ Quân Sư Nội Bộ (Deterministic)** — ${reason}`,
    "",
    `### Kết quả tính theo dữ liệu đã nhập · Hệ 4 tham khảo`,
    `- **ĐTBC (toàn khóa, gồm cả không đạt):** Hệ 4 \`${fmtGpa(report.officialDtbc.gpa4)}\` · Hệ 10 \`${fmtGpa(report.officialDtbc.gpa10)}\` (độ bao phủ: ${report.officialDtbc.creditsAttempted}/${report.officialDtbc.totalEligibleCreditsInScope} TC)`,
    `- **ĐTBCTL (chỉ môn đạt ≥ 5.0):** Hệ 4 \`${fmtGpa(report.officialDtbctl.gpa4)}\` · Hệ 10 \`${fmtGpa(report.officialDtbctl.gpa10)}\` (${report.officialDtbctl.creditsPassed} TC đạt)`,
    `- **Dự kiến trong phạm vi đã chọn:** Hệ 4 \`${fmtGpa(optimizer.projectedGpa4)}\` (trần tối đa: \`${fmtGpa(optimizer.maxPossibleGpa4)}\`)`,
    `- **Đánh giá mục tiêu ${targetGpa4.toFixed(2)} (theo GPA thô):** ${optimizer.reason}`,
  ];

  if (optimizer.nearThresholdCourses.length > 0) {
    lines.push("", "### Môn sát ngưỡng nâng bậc điểm chữ");
    for (const c of optimizer.nearThresholdCourses.slice(0, 4)) {
      lines.push(
        `- **${c.courseCode} — ${c.name}** (${c.credits} TC): đang \`${c.currentScore10.toFixed(1)}\`, chỉ thiếu **+${c.delta10.toFixed(1)}** để lên **${c.nextLetter}** (\`${c.nextMin10.toFixed(1)}\`)${c.minFinalNeeded !== null ? ` · Cuối kỳ tối thiểu (bước 0.5): \`${c.minFinalNeeded.toFixed(1)}\`` : ""}`
      );
    }
  }

  if (upcomingExams.length > 0) {
    lines.push("", "### Lịch thi sắp tới (ưu tiên phân bổ Pomodoro)");
    for (const ex of upcomingExams.slice(0, 5)) {
      lines.push(
        `- **${ex.courseCode ? `[${ex.courseCode}] ` : ""}${ex.name}**: ${ex.daysLeft === 0 ? "Hôm nay!" : `Còn ${ex.daysLeft} ngày`} (${ex.date})`
      );
    }
  }

  const balanced = optimizer.plans.find((p) => p.id === "balanced");
  if (balanced?.meetsTarget && balanced.proposals.length > 0) {
    lines.push("", "### Phương án Cân bằng (đã kiểm chứng toán học)");
    lines.push("| Mã môn | Tên môn | TC | Mục tiêu hệ 10 | Điểm chữ | Cuối kỳ tối thiểu |");
    lines.push("|---|---|---:|---:|:---:|---:|");
    for (const p of balanced.proposals) {
      lines.push(
        `| ${p.courseCode} | ${p.name} | ${p.credits} | ${p.targetScore10.toFixed(1)} | **${p.targetLetter}** (${p.targetPoint4.toFixed(1)}) | ${p.requiredFinalScore !== null ? (p.feasibleFinal ? p.requiredFinalScore.toFixed(1) : `>${p.requiredFinalScore.toFixed(1)}`) : "—"} |`
      );
    }
    return {
      reply: lines.join("\n"),
      verifiedPlan: {
        title: "Phương án Cân bằng (UIT Optimizer)",
        verifiedGpa4: balanced.achievedGpa4,
        verifiedGpa10: balanced.achievedGpa10,
        proposals: balanced.proposals,
      },
    };
  }

  return { reply: lines.join("\n") };
}

/** Extract optional ```gpa-plan JSON block from Gemini reply and verify it deterministically */
function extractAndVerifyAiPlan(
  replyText: string,
  courses: UitCourseRecord[],
  scope: string,
  targetGpa4: number
): {
  cleanedReply: string;
  verifiedPlan?: {
    title: string;
    verifiedGpa4: number | null;
    verifiedGpa10: number | null;
    proposals: OptimizerCourseProposal[];
    rejectedNotes: string[];
  };
} {
  const match = replyText.match(/```gpa-plan\s*([\s\S]*?)```/i);
  if (!match) return { cleanedReply: replyText };

  try {
    const parsed = JSON.parse(match[1].trim());
    const rawList: Array<{ courseCode: string; targetScore10: number }> = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.proposals)
        ? parsed.proposals
        : [];
    if (!rawList.length || rawList.length > courses.length || rawList.some(item =>
      typeof item?.courseCode !== "string" || !Number.isFinite(item.targetScore10) ||
      item.targetScore10 < 0 || item.targetScore10 > 10)) {
      return { cleanedReply: "Đề xuất điểm không hợp lệ. Hãy dùng phương án từ bộ tối ưu nội bộ." };
    }

    const verified = verifyAiProposedPlan({ courses, proposed: rawList, scope });
    if (verified.validProposals.length !== rawList.length || verified.rejectedNotes.length) {
      return { cleanedReply: "Đề xuất không phù hợp bảng điểm. " + verified.rejectedNotes.join(" ") };
    }
    if (verified.verifiedRawGpa4 === null || verified.verifiedRawGpa4 < targetGpa4) {
      return { cleanedReply: "Bộ tính nội bộ chưa xác nhận đạt mục tiêu " + targetGpa4 +
        ". GPA thô của đề xuất là " + (verified.verifiedRawGpa4 ?? "chưa đủ dữ liệu") + "." };
    }

    return {
      cleanedReply: "GPA thô do bộ tính nội bộ xác minh là " + verified.verifiedRawGpa4 + ".",
      verifiedPlan: {
        title: typeof parsed?.title === "string" ? parsed.title.slice(0, 60) : "Phương án đề xuất từ Thiên Đạo Quân Sư",
        verifiedGpa4: verified.verifiedGpa4,
        verifiedGpa10: verified.verifiedGpa10,
        proposals: verified.validProposals,
        rejectedNotes: verified.rejectedNotes,
      },
    };
  } catch {
    return { cleanedReply: "Đề xuất điểm không đúng định dạng. Hãy thử lại." };
  }
}

function extractAndVerifyStudyPlan(params: {
  replyText: string;
  courses: UitCourseRecord[];
  examDeadlines: import("@/lib/realms").ExamDeadlineItem[];
  todayVn: string;
  studyProfile: import("@/lib/studyPlannerEngine").StudyPlannerProfile | undefined;
  pomodoroMinutesBySubject: Record<string, number>;
}): {
  cleanedReply: string;
  verifiedStudyPlan?: {
    title: string;
    mode: StudyMode;
    freeHoursPerDay: number;
    sessions: StudySessionSlot[];
  };
} {
  const match = params.replyText.match(/```study-plan\s*([\s\S]*?)```/i);
  if (!match) return { cleanedReply: params.replyText };
  const cleanedReply = params.replyText.replace(/```study-plan\s*[\s\S]*?```/i, "").trim();

  try {
    const parsed = JSON.parse(match[1].trim());
    const mode: StudyMode =
      parsed?.mode === "relaxed" || parsed?.mode === "sprint" ? parsed.mode : "balanced";
    const sp = params.studyProfile;
    if (!sp?.freeHoursPerDay || !sp.windowStart || !sp.windowEnd || !sp.preferredWindows?.length) {
      return { cleanedReply: "Hãy xác nhận khung giờ và thời lượng tự học ở Thời khóa biểu trước khi lập lịch." };
    }
    const freeHoursPerDay = sp.freeHoursPerDay;
    const now = new Date(Date.now() + 7 * 3600_000);
    const nowMinutes = now.getUTCHours() * 60 + now.getUTCMinutes();
    const generated = generateDeterministicStudyPlan({
      ...sp, nowMinutes,
      courses: params.courses,
      examDeadlines: params.examDeadlines,
      todayVn: params.todayVn,
      mode,
      freeHoursPerDay,
      preferredWindows: sp.preferredWindows,
      sleepStart: sp?.sleepStart ?? "23:00",
      sleepEnd: sp?.sleepEnd ?? "06:30",
      blockedSlots: sp?.blockedSlots ?? [],
      existingLockedSessions: (sp?.sessions ?? []).filter((s) => s.locked),
      pomodoroMinutesBySubject: params.pomodoroMinutesBySubject,
    });
    if (generated.sessions.length === 0 || !validateStudySchedule({
      ...sp, nowMinutes, todayVn: params.todayVn, examDeadlines: params.examDeadlines,
      sessions: generated.sessions,
    }).valid) return { cleanedReply: "Chưa tìm thấy lịch phù hợp với thời gian đã xác nhận." };
    return {
      cleanedReply,
      verifiedStudyPlan: {
        title:
          typeof parsed?.title === "string" && parsed.title.trim()
            ? parsed.title.trim().slice(0, 60)
            : `Lịch tự học (${mode === "sprint" ? "Tăng tốc" : mode === "relaxed" ? "Thư thái" : "Cân bằng"} · ${freeHoursPerDay}h/ngày)`,
        mode,
        freeHoursPerDay,
        sessions: generated.sessions,
      },
    };
  } catch {
    return { cleanedReply };
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Vui lòng đăng nhập để hỏi Thiên Đạo Quân Sư." }, { status: 401 });
    }

    if (Number(request.headers.get("content-length")) > 4_200_000) {
      return NextResponse.json({ error: "Dữ liệu quá lớn." }, { status: 413 });
    }
    const body = (await request.json().catch(() => null)) as {
      message?: string;
      history?: ChatTurn[];
      courses?: UitCourseRecord[];
      targetGpa4?: number;
      scope?: "cumulative" | string;
      imageBase64?: string;
      imageMimeType?: string;
      conversationId?: string;
      requestId?: string;
      routingMode?: GeminiRoutingMode;
      manualModelId?: string;
      resumeCheckpointId?: string;
      resetConversation?: boolean;
    };

    if (!body || typeof body !== "object" || Array.isArray(body) ||
        (body.conversationId != null && typeof body.conversationId !== "string") ||
        (body.imageBase64 != null && typeof body.imageBase64 !== "string")) {
      return NextResponse.json({ error: "Dữ liệu không hợp lệ." }, { status: 400 });
    }
    const userMessage = typeof body.message === "string" ? body.message.trim().slice(0, 2000) : "";
    if (!userMessage && !body.imageBase64 && !body.resumeCheckpointId) {
      return NextResponse.json({ error: "Vui lòng nhập câu hỏi hoặc dán ảnh bảng điểm." }, { status: 400 });
    }

    // Validate inline pasted image size
    if (body.imageBase64 && Buffer.byteLength(body.imageBase64, "base64") > MAX_INLINE_IMAGE_BYTES) {
      return NextResponse.json({ error: "Ảnh đính kèm vượt quá giới hạn 2.5 MB." }, { status: 413 });
    }

    const image = body.imageBase64 ? Buffer.from(body.imageBase64, "base64") : null;
    if (image) {
      const isImage = (body.imageMimeType === "image/jpeg" && image.subarray(0, 3).toString("hex") === "ffd8ff")
        || (body.imageMimeType === "image/png" && image.subarray(0, 8).toString("hex") === "89504e470d0a1a0a")
        || (body.imageMimeType === "image/webp" && image.toString("ascii", 0, 4) === "RIFF" && image.toString("ascii", 8, 12) === "WEBP");
      if (!isImage) return NextResponse.json({ error: "Định dạng ảnh không hợp lệ." }, { status: 400 });
    }
    const prefs = parsePreferences(user.preferences);
    const existingState =
      !body.resetConversation &&
      prefs.aiAdvisorState &&
      (!body.conversationId || prefs.aiAdvisorState.conversationId === body.conversationId)
        ? prefs.aiAdvisorState
        : createInitialConversationState(body.conversationId);

    const conversationId = existingState.conversationId;
    const suppliedId =
      typeof body.requestId === "string" && body.requestId.trim()
        ? body.requestId.trim().slice(0, 64)
        : `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

    const routingMode: GeminiRoutingMode =
      body.routingMode === "economy" ||
      body.routingMode === "advanced" ||
      body.routingMode === "manual" ||
      body.routingMode === "auto"
        ? body.routingMode
        : existingState.routingMode ?? "auto";
    const manualModelId =
      typeof body.manualModelId === "string" && body.manualModelId.trim()
        ? body.manualModelId.trim()
        : existingState.manualModelId;

    const resumedCheckpoint = body.resumeCheckpointId && Object.hasOwn(existingState.checkpoints, body.resumeCheckpointId)
      ? existingState.checkpoints[body.resumeCheckpointId] : undefined;
    if (body.resumeCheckpointId && !resumedCheckpoint) {
      return NextResponse.json({ error: "Không tìm thấy tác vụ trong hội thoại này." }, { status: 409 });
    }
    const requestId = resumedCheckpoint?.requestId ?? suppliedId;
    const prior = existingState.messages.find(m => m.requestId === requestId && m.role === "assistant");
    if (prior) return NextResponse.json({ ok: true, usedAi: prior.usedAi, modelUsed: prior.modelUsed,
      requestId, conversationId, reply: prior.content, recovered: true });
    const attachmentHash = image ? createHash("sha256").update(image).digest("hex") : undefined;
    if (resumedCheckpoint && resumedCheckpoint.partialResults.attachmentHash !== attachmentHash) {
      return NextResponse.json({ error: "Vui lòng đính kèm đúng ảnh ban đầu để tiếp tục." }, { status: 409 });
    }
    const effectiveUserMessage =
      resumedCheckpoint?.pendingPrompt || userMessage ||
      "Hãy phân tích ảnh bảng điểm này và tư vấn chiến lược nâng GPA theo mục tiêu của tôi.";
    if (Array.isArray(body.courses) && body.courses.length>120) {
      return NextResponse.json({error:"Quân Sư nhận tối đa 120 học phần. Bảng điểm vẫn tính toàn bộ dữ liệu."},{status:413});
    }
    const courses: UitCourseRecord[] =
      Array.isArray(body.courses)
        ? body.courses.slice(0, 120)
        : prefs.gpaProfile?.courses ?? [];
    const targetGpa4 =
      typeof body.targetGpa4 === "number" && Number.isFinite(body.targetGpa4)
        ? Math.max(0, Math.min(4.0, body.targetGpa4))
        : prefs.gpaProfile?.targetGpa4 ?? 3.6;
    const scope = typeof body.scope === "string" && body.scope.trim() ? body.scope.trim() : prefs.gpaProfile?.scope ?? "dtbc";

    if (courses.some(c => !c || typeof c.id !== "string" || typeof c.name !== "string" ||
      typeof c.courseCode !== "string" || typeof c.semester !== "string" || !Number.isInteger(c.credits) || c.credits < 0 || c.credits > 100 ||
      !c.scores || !c.weights || Object.values(c.scores).some(v => v !== null &&
        (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > 10)))) {
      return NextResponse.json({ error: "Bảng điểm không hợp lệ." }, { status: 400 });
    }
    // Deterministic GPA Engine & Target Optimizer run FIRST on server!
    const report = computeFullGpaReport(courses);
    const optimizer = optimizeGpaTarget({ courses, targetGpa4, scope });

    const todayVn = getVietnamDateKey();
    const upcomingExams = (prefs.examDeadlines ?? [])
      .filter((e) => !e.done)
      .map((e) => ({
        name: e.name,
        courseCode: e.courseCode,
        classCode: e.classCode,
        date: e.date,
        examTime: e.examTime,
        room: e.room,
        daysLeft: daysBetweenIso(todayVn, e.date),
      }))
      .filter((e) => e.daysLeft >= -1)
      .sort((a, b) => a.daysLeft - b.daysLeft)
      .slice(0, 12);

    // Compact 7-day Pomodoro stats & per-subject breakdown strictly for logged-in user.id
    const sevenDaysAgo = new Date(Date.now() - 7 * 86400000);
    const [recentFocus, subjectSessions] = await Promise.all([
      prisma.focusSession.aggregate({
        where: { userId: user.id, status: "COMPLETED", startedAt: { gte: sevenDaysAgo } },
        _sum: { plannedMinutes: true },
        _count: { id: true },
      }),
      prisma.focusSession.findMany({
        where: { userId: user.id, status: "COMPLETED", mode: "FOCUS" },
        select: { subjectCode: true, plannedMinutes: true },
      }),
    ]);
    const pomodoroMinutesBySubject: Record<string, number> = {};
    for (const s of subjectSessions) {
      const code = (s.subjectCode ?? "").trim().toUpperCase().replace(/\s+/g, "");
      if (!code) continue;
      pomodoroMinutesBySubject[code] = (pomodoroMinutesBySubject[code] ?? 0) + s.plannedMinutes;
    }

    const apiKey = (process.env.GEMINI_API_KEY ?? "").trim();

    if (!apiKey) {
      const fb = buildDeterministicFallbackReply({
        reason: "Máy chủ chưa cấu hình GEMINI_API_KEY.",
        targetGpa4,
        report,
        optimizer,
        upcomingExams,
      });
      return NextResponse.json({
        ok: true,
        reply: fb.reply,
        verifiedPlan: fb.verifiedPlan,
        usedAi: false,
        fallbackReason: "MISSING_API_KEY",
      });
    }

    // DB-backed rate limit per user
    const nowMs = Date.now();
    const limit = checkChatRateLimit(prefs.aiAdvisorRateWindow, nowMs, todayVn);
    if (!limit.allowed) {
      const fb = buildDeterministicFallbackReply({
        reason: limit.reason ?? "Vượt giới hạn tốc độ tạm thời.",
        targetGpa4,
        report,
        optimizer,
        upcomingExams,
      });
      return NextResponse.json(
        {
          ok: true,
          reply: fb.reply,
          verifiedPlan: fb.verifiedPlan,
          usedAi: false,
          fallbackReason: "RATE_LIMITED",
        },
        { status: 200 }
      );
    }

    const examDaysByCourseKey: Record<string, number> = {};
    const examDateByCourseKey: Record<string, string> = {};
    for (const ex of upcomingExams) {
      const code = (ex.courseCode ?? "").trim().toUpperCase().replace(/\s+/g, "");
      if (code && examDaysByCourseKey[code] === undefined) {
        examDaysByCourseKey[code] = ex.daysLeft;
        examDateByCourseKey[code] = ex.date;
      }
    }
    const multiCourseStrategy = buildMultiCourseStrategyReport({
      courses,
      targetGpa4,
      scope,
      examDaysByCourseKey,
      examDateByCourseKey,
    });

    const knowledgeState = prefs.academicKnowledge ?? createInitialAcademicKnowledgeState();
    const safeUserMessage = sanitizeUntrustedSourceText(effectiveUserMessage, 2500);

    const runtimeCtx = buildRuntimeAcademicContext({
      query: safeUserMessage,
      todayVn,
      profile: knowledgeState.profile,

      scope,
      targetGpa4,
      courses,
      report,
      optimizer,
      multiCourseStrategy,
      upcomingExams,
      pomodoroLast7d: {
        sessions: recentFocus._count.id ?? 0,
        minutes: recentFocus._sum.plannedMinutes ?? 0,
      },
      pomodoroMinutesBySubject,
      studyPlanner: prefs.studyPlannerProfile
        ? {
            mode: prefs.studyPlannerProfile.mode,
            freeHoursPerDay: prefs.studyPlannerProfile.freeHoursPerDay,
            preferredWindows: prefs.studyPlannerProfile.preferredWindows,
            sleep: `${prefs.studyPlannerProfile.sleepStart}-${prefs.studyPlannerProfile.sleepEnd}`,
            blockedCount: prefs.studyPlannerProfile.blockedSlots.length,
            plannedSessionsCount: prefs.studyPlannerProfile.sessions.length,
          }
        : undefined,
    });

    const fingerprint = createHash("sha256").update(JSON.stringify({
      version: runtimeCtx.academicRulesVersion, courses, targetGpa4, scope, profile: knowledgeState.profile,
    })).digest("hex");
    if (resumedCheckpoint && resumedCheckpoint.partialResults.fingerprint !== fingerprint) {
      return NextResponse.json({ error: "Hồ sơ hoặc quy chế đã thay đổi. Gửi lại câu hỏi để tính theo dữ liệu mới." }, { status: 409 });
    }
    await mergePreferences(user, { ...prefs, aiAdvisorRateWindow: limit.nextWindow });
    // Prefer persisted shared conversation messages; fall back to client history if fresh
    const recentMessagesSource =
      existingState.messages.length > 0
        ? existingState.messages.map((m) => ({ role: m.role, content: m.content }))
        : Array.isArray(body.history)
          ? body.history.filter(m => m && ["user", "assistant"].includes(m.role) && typeof m.content === "string")
          : [];

    const layered = buildLayeredGeminiRequest({
      coreInstructions: runtimeCtx.systemInstruction,
      academicFacts: { ...runtimeCtx.snapshot, conversationId, requestId,
        taskId: resumedCheckpoint?.taskId ?? ("cp_" + requestId), pendingStep: "reply" },
      conversationSummary: existingState.summary,
      recentMessages: recentMessagesSource,
      currentMessage: safeUserMessage,
      imageBase64: body.imageBase64,
      imageMimeType: body.imageMimeType,
    });

    const ai = await callGeminiWithTextRecovery({
      tier: routingMode === "advanced" ? "advanced" : "lite",
      routingMode,
      manualModelId,
      requiredCapabilities: body.imageBase64 ? { image: true } : undefined,
      timeoutMs: GEMINI_TIMEOUT_MS,
      signal: request.signal,
      body: {
        systemInstruction: { parts: [{ text: layered.systemText }] },
        contents: layered.contents,
        generationConfig: {
          temperature: 0.35,
          maxOutputTokens: 2048,
        },
      },
    });

    const nowIso = new Date().toISOString();

    if (!ai.ok) {
      const checkpoint: TaskCheckpoint = {
          taskId: resumedCheckpoint?.taskId ?? `cp_${requestId}`,
          requestId,
          conversationId,
          kind: "chat",
          totalSteps: 1,
          completedSteps: 0,
          pendingStepIds: ["reply"],
          partialResults: { fingerprint, attachmentHash },
          pendingPrompt: safeUserMessage,
          status: ai.status === 429 ? "paused_quota" : "in_progress",
          lastModel: ai.modelUsed,
          academicRulesVersion: runtimeCtx.academicRulesVersion,
          retryAfterMs: ai.retryAfterMs,
          updatedAt: nowIso,
        };
      const pausedState = upsertTaskCheckpoint({ ...existingState, routingMode, manualModelId }, checkpoint);
      await mergePreferences(user, { ...prefs, aiAdvisorState: pausedState });

      const fb = buildDeterministicFallbackReply({
        reason: ai.errorMessage ?? `Gemini AI trả về lỗi HTTP ${ai.status}.`,
        targetGpa4,
        report,
        optimizer,
        upcomingExams,
      });
      return NextResponse.json({
        ok: true,
        reply: fb.reply,
        verifiedPlan: fb.verifiedPlan,
        usedAi: false,
        conversationId,
        requestId,
        contextVersion: pausedState.contextVersion,
        contextPreserved: true,
        modelUsed: ai.modelUsed,
        switched: ai.switched,
        switchHistory: ai.switchHistory,
        fallbackReason: ai.errorCode ?? `HTTP_${ai.status}`,
        retryAfterMs: ai.retryAfterMs,
        checkpoint,
      });
    }

    const modelUsed = ai.modelUsed;
    const rawReply = ai.text.trim();
    if (!rawReply) {
      const fb = buildDeterministicFallbackReply({
        reason: "Gemini AI không trả về nội dung.",
        targetGpa4,
        report,
        optimizer,
        upcomingExams,
      });
      return NextResponse.json({
        ok: true,
        reply: fb.reply,
        verifiedPlan: fb.verifiedPlan,
        usedAi: false,
        conversationId,
        requestId,
        contextVersion: existingState.contextVersion,
        contextPreserved: true,
      });
    }

    const { cleanedReply: afterGpa, verifiedPlan } = extractAndVerifyAiPlan(rawReply, courses, scope, targetGpa4);
    const { cleanedReply, verifiedStudyPlan } = extractAndVerifyStudyPlan({
      replyText: afterGpa,
      courses,
      examDeadlines: prefs.examDeadlines ?? [],
      todayVn,
      studyProfile: prefs.studyPlannerProfile,
      pomodoroMinutesBySubject,
    });

    // Persist normalized Shared Conversation State per user.id (idempotent by requestId)
    let nextState = appendTurnToSharedState({
      state: existingState,
      requestId,
      userMessage: {
        id: `u_${requestId}`,
        requestId,
        role: "user",
        content: effectiveUserMessage,
        createdAt: nowIso,
        hasAttachment: Boolean(body.imageBase64),
      },
      assistantMessage: {
        id: `a_${requestId}`,
        requestId,
        role: "assistant",
        content: cleanedReply,
        createdAt: nowIso,
        usedAi: true,
        modelUsed,
        switched: ai.switched,
        switchReason: ai.switchReason,
        recovered: ai.recovered,
      },
      switchHistory: ai.switchHistory,
      routingMode,
      manualModelId,
      academicRulesVersion: runtimeCtx.academicRulesVersion,
      nowIso,
    });

    if (resumedCheckpoint) {
      nextState = upsertTaskCheckpoint(nextState, {
        ...resumedCheckpoint,
        completedSteps: resumedCheckpoint.totalSteps,
        pendingStepIds: [],
        status: "completed",
        lastModel: modelUsed,
        academicRulesVersion: runtimeCtx.academicRulesVersion,
        updatedAt: nowIso,
      });
    }

    await mergePreferences(user, {
          ...prefs,
          aiAdvisorState: nextState,
        });

    return NextResponse.json({
      ok: true,
      reply: cleanedReply,
      verifiedPlan,
      verifiedStudyPlan,
      usedAi: true,
      conversationId,
      requestId,
      contextVersion: nextState.contextVersion,
      academicRulesVersion: runtimeCtx.academicRulesVersion,
      contextPreserved: true,
      modelUsed,
      primaryModel: ai.primaryModel,
      fallbackModels: ai.fallbackModels,
      switched: Boolean(ai.switched),
      switchReason: ai.switchReason,
      switchHistory: ai.switchHistory,
      recovered: Boolean(ai.recovered || resumedCheckpoint),
      usageMetadata: ai.usageMetadata,
    });
  } catch {
    return NextResponse.json(
      { error: "Không thể kết nối Thiên Đạo Quân Sư lúc này." },
      { status: 500 }
    );
  }
}
