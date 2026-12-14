import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  getVietnamDateKey,
  parsePreferences,
  type SmartCalendarCacheEntry,
  type SmartCalendarRateWindow,
} from "@/lib/realms";
import { extractWithGemini } from "@/lib/geminiCalendar";
import {
  MAX_UPLOAD_BYTES,
  isClassCode,
  parseDocumentDeterministic,
  parseManualCoursesText,
  type RawCourseRow,
  type RawScheduleRow,
} from "@/lib/smartCalendarParser";
import { buildSmartMatchPlan, mergeExamDeadlines } from "@/lib/smartCalendarMatcher";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const RATE_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const MAX_AI_CALLS_PER_WINDOW = 6;
const MAX_AI_CALLS_PER_DAY = 25;
const MAX_CACHE_ENTRIES = 8;

function sha256Hex(buf: Buffer): string {
  return createHash("sha256").update(buf).digest("hex");
}

function checkDbRateLimit(
  current: SmartCalendarRateWindow | undefined,
  nowMs: number,
  dayKey: string
): { allowed: boolean; nextWindow: SmartCalendarRateWindow; retryAfterSec?: number; reason?: string } {
  const prev = current ?? {
    windowStart: nowMs,
    windowCount: 0,
    dayKey,
    dayCount: 0,
  };

  const sameDay = prev.dayKey === dayKey;
  const dayCount = sameDay ? prev.dayCount : 0;
  if (dayCount >= MAX_AI_CALLS_PER_DAY) {
    return {
      allowed: false,
      nextWindow: prev,
      reason: `Tài khoản đã dùng hết ${MAX_AI_CALLS_PER_DAY} lượt đọc AI trong ngày hôm nay. Tệp Excel (.xlsx) / CSV nội bộ vẫn hoạt động không giới hạn.`,
    };
  }

  const inWindow = nowMs - prev.windowStart < RATE_WINDOW_MS;
  const windowStart = inWindow ? prev.windowStart : nowMs;
  const windowCount = inWindow ? prev.windowCount : 0;

  if (windowCount >= MAX_AI_CALLS_PER_WINDOW) {
    const retryAfterSec = Math.max(1, Math.ceil((RATE_WINDOW_MS - (nowMs - windowStart)) / 1000));
    return {
      allowed: false,
      nextWindow: prev,
      retryAfterSec,
      reason: `Bạn đang gửi yêu cầu AI hơi nhanh (tối đa ${MAX_AI_CALLS_PER_WINDOW} lượt / 10 phút). Vui lòng đợi ${retryAfterSec} giây hoặc dùng tệp Excel/CSV.`,
    };
  }

  return {
    allowed: true,
    nextWindow: {
      windowStart,
      windowCount: windowCount + 1,
      dayKey,
      dayCount: dayCount + 1,
    },
  };
}

function pruneCache(
  cache: Record<string, SmartCalendarCacheEntry>
): Record<string, SmartCalendarCacheEntry> {
  const entries = Object.entries(cache).sort((a, b) =>
    (b[1].createdAt ?? "").localeCompare(a[1].createdAt ?? "")
  );
  return Object.fromEntries(entries.slice(0, MAX_CACHE_ENTRIES));
}

function resolveGeminiMime(file: File, fileKind: string): string {
  if (file.type && (file.type === "application/pdf" || file.type.startsWith("image/"))) {
    return file.type;
  }
  const lower = file.name.toLowerCase();
  if (fileKind === "pdf" || lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  return "image/jpeg";
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Vui lòng đăng nhập để sử dụng Thiên Đạo Học Lịch." }, { status: 401 });
    }

    if (Number(request.headers.get("content-length")) > MAX_UPLOAD_BYTES + 65536) {
      return NextResponse.json({ error: "Tổng dung lượng A và B tối đa 4 MB." }, { status: 413 });
    }
    const formData = await request.formData();
    const scheduleEntry = formData.get("scheduleFile");
    const coursesEntry = formData.get("coursesFile");
    const manualCoursesText = String(formData.get("manualCoursesText") ?? "");
    if (manualCoursesText.length > 12000) {
      return NextResponse.json({ error: "Danh sách lớp quá dài. Hãy dùng tệp Excel." }, { status: 413 });
    }
    const allowAi = String(formData.get("allowAi") ?? "false") === "true";
    const autoCommit = String(formData.get("autoCommit") ?? "true") !== "false";

    const scheduleFile = scheduleEntry instanceof File && scheduleEntry.size > 0 ? scheduleEntry : null;
    const coursesFile = coursesEntry instanceof File && coursesEntry.size > 0 ? coursesEntry : null;

    if (!scheduleFile) {
      return NextResponse.json(
        { error: "Vui lòng chọn tệp Lịch thi / Sự kiện trước khi dò lịch." },
        { status: 400 }
      );
    }

    if (scheduleFile.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: "Tệp Lịch thi vượt quá giới hạn 4 MB." },
        { status: 413 }
      );
    }
    if (coursesFile && coursesFile.size + scheduleFile.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: "Tổng dung lượng A và B tối đa 4 MB." },
        { status: 413 }
      );
    }

    const prefs = parsePreferences(user.preferences);
    const ownerId = user.id;
    const cache: Record<string, SmartCalendarCacheEntry> = { ...(prefs.smartCalendarCache ?? {}) };
    let rateWindow = prefs.smartCalendarRateWindow;
    // Compare-and-swap prevents a slow OCR response overwriting newer user data.
    let version = user.preferences;
    const conflict = () => NextResponse.json({ error: "Dữ liệu vừa thay đổi. Vui lòng dò lại." }, { status: 409 });
    async function savePreferences(next: typeof prefs) {
      const preferences = JSON.stringify(next);
      const result = await prisma.user.updateMany({
        where: { id: ownerId, preferences: version }, data: { preferences },
      });
      if (result.count !== 1) return false;
      version = preferences;
      return true;
    }
    const saveAiState = () => savePreferences({
      ...prefs, smartCalendarCache: pruneCache(cache), smartCalendarRateWindow: rateWindow,
    });
    let usedAi = false;
    let cacheHit = false;
    let modelUsed: string | undefined;

    // 1. Read buffers & run deterministic parser first
    const scheduleBuf = Buffer.from(await scheduleFile.arrayBuffer());
    const scheduleHash = `sch2:${sha256Hex(scheduleBuf)}`;
    const scheduleDet = parseDocumentDeterministic(
      "schedule",
      scheduleFile.name,
      scheduleFile.type,
      scheduleBuf
    );

    let coursesBuf: Buffer | null = null;
    let coursesHash = "";
    let coursesDet: ReturnType<typeof parseDocumentDeterministic<"courses">> | null = null;
    if (coursesFile) {
      coursesBuf = Buffer.from(await coursesFile.arrayBuffer());
      coursesHash = `crs2:${sha256Hex(coursesBuf)}`;
      coursesDet = parseDocumentDeterministic(
        "courses",
        coursesFile.name,
        coursesFile.type,
        coursesBuf
      );
    }

    for (const parsed of [scheduleDet, coursesDet]) {
      if (!parsed) continue;
      if (parsed.fileKind === "xls" && parsed.needsAi && !parsed.sanitizedPreviewForAi) {
        return NextResponse.json({ error: "Hãy lưu tệp XLS nhị phân thành XLSX hoặc CSV." }, { status: 400 });
      }
      if (!parsed.ok && !parsed.needsAi && parsed.invalidRows.length) {
        return NextResponse.json({ error: parsed.invalidRows[0].reason }, { status: 400 });
      }
    }

    // Check which files need external AI (and whether cache already has them!)
    const scheduleCached = cache[scheduleHash];
    const coursesCached = coursesHash ? cache[coursesHash] : undefined;

    const scheduleNeedsAiCall = scheduleDet.needsAi && !scheduleCached;
    const coursesNeedsAiCall = Boolean(coursesDet?.needsAi && !coursesCached);

    if ((scheduleNeedsAiCall || coursesNeedsAiCall) && !allowAi) {
      const filesNeedingAi: Array<{ name: string; reason: string }> = [];
      if (scheduleNeedsAiCall) {
        filesNeedingAi.push({
          name: scheduleFile.name,
          reason: scheduleDet.aiReason ?? "Cần Gemini AI để trích xuất bảng biểu.",
        });
      }
      if (coursesNeedsAiCall && coursesFile && coursesDet) {
        filesNeedingAi.push({
          name: coursesFile.name,
          reason: coursesDet.aiReason ?? "Cần Gemini AI để trích xuất danh sách môn.",
        });
      }
      return NextResponse.json({
        status: "ai_consent_required",
        filesNeedingAi,
        notice:
          "Tài liệu này cần gửi đến dịch vụ Google Gemini AI bên ngoài để đọc cấu trúc (dữ liệu văn bản sẽ được lọc bỏ MSSV, email, số điện thoại). Ảnh/PDF sẽ được gửi nguyên tệp. Hãy cắt hoặc che thông tin cá nhân trước khi đồng ý.",
      });
    }

    // 2. Resolve Schedule rows (Deterministic -> Cache -> Gemini AI)
    let scheduleRows: RawScheduleRow[] = scheduleDet.items;
    let scheduleInvalid = [...scheduleDet.invalidRows];

    if (scheduleDet.needsAi) {
      if (scheduleCached && scheduleCached.kind === "schedule" && Array.isArray(scheduleCached.items)) {
        scheduleRows = scheduleCached.items as RawScheduleRow[];
        usedAi = true;
        cacheHit = true;
        modelUsed = scheduleCached.model;
      } else {
        const nowMs = Date.now();
        const dayKey = getVietnamDateKey(new Date(nowMs));
        const limit = checkDbRateLimit(rateWindow, nowMs, dayKey);
        if (!limit.allowed) {
          return NextResponse.json(
            { error: limit.reason, code: "RATE_LIMITED" },
            { status: 429 }
          );
        }
        rateWindow = limit.nextWindow;
        if (!await saveAiState()) return conflict();

        const aiRes = await extractWithGemini({
          kind: "schedule",
          mimeType: resolveGeminiMime(scheduleFile, scheduleDet.fileKind),
          fileBuffer: scheduleDet.sanitizedPreviewForAi ? undefined : scheduleBuf,
          sanitizedText: scheduleDet.sanitizedPreviewForAi,
        });

        if (!aiRes.ok) {
          const status =
            aiRes.errorCode === "QUOTA_EXCEEDED"
              ? 429
              : aiRes.errorCode === "SERVICE_UNAVAILABLE"
                ? 503
                : aiRes.errorCode === "MISSING_API_KEY"
                  ? 503
                  : 502;
          return NextResponse.json(
            { error: aiRes.errorMessage, code: aiRes.errorCode, modelUsed: aiRes.modelUsed },
            { status }
          );
        }

        scheduleRows = aiRes.items;
        scheduleInvalid = [];
        usedAi = true;
        modelUsed = aiRes.modelUsed;
        cache[scheduleHash] = {
          kind: "schedule",
          createdAt: new Date().toISOString(),
          model: aiRes.modelUsed,
          items: scheduleRows,
        };
        if (!await saveAiState()) return conflict();
      }
    } else if (!scheduleDet.ok && scheduleInvalid.length > 0 && scheduleRows.length === 0) {
      return NextResponse.json(
        { error: scheduleInvalid[0].reason, invalidRows: scheduleInvalid },
        { status: 400 }
      );
    }

    // 3. Resolve Enrolled Courses (Manual text + Courses file Deterministic/Cache/AI)
    const manualCourses = parseManualCoursesText(manualCoursesText);
    let fileCourses: RawCourseRow[] = coursesDet?.items ?? [];

    if (coursesFile && coursesDet?.needsAi && coursesBuf) {
      if (coursesCached && coursesCached.kind === "courses" && Array.isArray(coursesCached.items)) {
        fileCourses = coursesCached.items as RawCourseRow[];
        usedAi = true;
        cacheHit = true;
        modelUsed = modelUsed ?? coursesCached.model;
      } else {
        const nowMs = Date.now();
        const dayKey = getVietnamDateKey(new Date(nowMs));
        const limit = checkDbRateLimit(rateWindow, nowMs, dayKey);
        if (!limit.allowed) {
          return NextResponse.json(
            { error: limit.reason, code: "RATE_LIMITED" },
            { status: 429 }
          );
        }
        rateWindow = limit.nextWindow;
        if (!await saveAiState()) return conflict();

        const aiRes = await extractWithGemini({
          kind: "courses",
          mimeType: resolveGeminiMime(coursesFile, coursesDet.fileKind),
          fileBuffer: coursesDet.sanitizedPreviewForAi ? undefined : coursesBuf,
          sanitizedText: coursesDet.sanitizedPreviewForAi,
        });

        if (!aiRes.ok) {
          const status = aiRes.errorCode === "QUOTA_EXCEEDED" ? 429 : 503;
          return NextResponse.json(
            { error: aiRes.errorMessage, code: aiRes.errorCode, modelUsed: aiRes.modelUsed },
            { status }
          );
        }

        fileCourses = aiRes.items;
        usedAi = true;
        modelUsed = aiRes.modelUsed;
        cache[coursesHash] = {
          kind: "courses",
          createdAt: new Date().toISOString(),
          model: aiRes.modelUsed,
          items: fileCourses,
        };
        if (!await saveAiState()) return conflict();
      }
    }

    const allEnrolledCourses: RawCourseRow[] = [...fileCourses, ...manualCourses];

    const classCodes = [...new Set(allEnrolledCourses.map(c => c.classCode || "").filter(isClassCode))];
    const enrolledText = classCodes.join("\n");
    if (enrolledText.length > 12000) return NextResponse.json({ error: "Danh sách lớp quá dài." }, { status: 400 });

    // 4. Deterministic Smart Matching Engine (NEVER delegated to AI)
    const plan = buildSmartMatchPlan({
      scheduleRows,
      enrolledCourses: allEnrolledCourses,
      source: usedAi ? "ai" : "import",
      initialInvalidRows: scheduleInvalid,
    });

    const hasAmbiguity = plan.ambiguousGroups.length > 0 || plan.needsConfirmation.length > 0;
    const prunedCache = pruneCache(cache);

    // 5. Auto-commit immediately when data is unambiguous & user enabled autoCommit
    const comparison = {
      classCodes,
      matchedCodes: [...new Set(plan.readyItems.map(i => i.classCode).filter(Boolean))],
      unmatchedCodes: plan.unmatchedCodes,
    };
    if (request.signal.aborted) return NextResponse.json({ error: "Đã hủy." }, { status: 409 });
    if (autoCommit && !hasAmbiguity && plan.readyItems.length > 0) {
      const existing = Array.isArray(prefs.examDeadlines) ? prefs.examDeadlines : [];
      const { merged, createdCount, updatedCount, duplicateCount } = mergeExamDeadlines({
        existing,
        incoming: plan.readyItems,
      });

      const nextPrefs = {
        ...prefs,
        examDeadlines: merged,
        enrolledCoursesText: enrolledText || prefs.enrolledCoursesText,
        smartCalendarCache: prunedCache,
        smartCalendarRateWindow: rateWindow,
      };

      if (!await savePreferences(nextPrefs)) return conflict();

      return NextResponse.json({
        ...comparison,
        status: "committed",
        deadlines: merged,
        summary: {
          createdCount,
          updatedCount,
          duplicateCount,
          unmatchedCount: plan.unmatchedCount,
          invalidCount: plan.invalidRows.length,
          usedAi,
          modelUsed,
          cacheHit,
        },
        invalidRows: plan.invalidRows.slice(0, 20),
      });
    }

    return NextResponse.json({
      ...comparison,
      status: hasAmbiguity || plan.readyItems.length ? "needs_review" : "no_match",
      plan,
      summary: {
        createdCount: 0,
        updatedCount: 0,
        duplicateCount: 0,
        unmatchedCount: plan.unmatchedCount,
        invalidCount: plan.invalidRows.length,
        usedAi,
        modelUsed,
        cacheHit,
      },
    });
  } catch (err) {
    console.error("POST /api/smart-calendar/import error:", err);
    return NextResponse.json(
      { error: "Không thể xử lý tài liệu lịch thi lúc này." },
      { status: 500 }
    );
  }
}
