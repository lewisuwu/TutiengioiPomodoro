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
  formatClassCodeDisplay,
  formatCourseCodeDisplay,
  MAX_UPLOAD_BYTES,
  parseDocumentDeterministic,
  parseManualCoursesText,
  type RawCourseRow,
  type RawScheduleRow,
} from "@/lib/smartCalendarParser";
import { buildSmartMatchPlan, mergeExamDeadlines } from "@/lib/smartCalendarMatcher";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const RATE_WINDOW_MS = 10 * 60 * 1000;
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

function parseOverrideClasses(raw: string): RawCourseRow[] | null {
  if (!raw.trim()) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    const list: RawCourseRow[] = [];
    for (let i = 0; i < Math.min(parsed.length, 300); i++) {
      const row = parsed[i];
      if (!row || typeof row !== "object") continue;
      const obj = row as Record<string, unknown>;
      const classCode =
        typeof obj.classCode === "string" ? formatClassCodeDisplay(obj.classCode) : "";
      const courseCode =
        typeof obj.courseCode === "string" ? formatCourseCodeDisplay(obj.courseCode) : "";
      const name = typeof obj.name === "string" ? obj.name.trim().slice(0, 120) : undefined;
      if (!classCode && !courseCode && !name) continue;
      list.push({
        classCode: classCode || undefined,
        courseCode: courseCode || undefined,
        name,
        sourceLabel: typeof obj.sourceLabel === "string" ? obj.sourceLabel : "Đã chỉnh sửa",
      });
    }
    return list;
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: "Vui lòng đăng nhập để sử dụng Thiên Đạo Học Lịch." },
        { status: 401 }
      );
    }

    const formData = await request.formData();
    const scheduleEntry = formData.get("scheduleFile");
    const coursesEntry = formData.get("coursesFile");
    const manualCoursesText = String(formData.get("manualCoursesText") ?? "").slice(0, 12000);
    const overrideClassesRaw = String(formData.get("overrideClassesJson") ?? "").slice(0, 32000);
    const allowAi = String(formData.get("allowAi") ?? "false") === "true";
    const autoCommit = String(formData.get("autoCommit") ?? "true") !== "false";

    const scheduleFile =
      scheduleEntry instanceof File && scheduleEntry.size > 0 ? scheduleEntry : null;
    const coursesFile =
      coursesEntry instanceof File && coursesEntry.size > 0 ? coursesEntry : null;

    if (!scheduleFile) {
      return NextResponse.json(
        { error: "Vui lòng chọn tệp Lịch thi / Sự kiện (File A) trước khi dò lịch." },
        { status: 400 }
      );
    }

    if (scheduleFile.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: "Tệp Lịch thi vượt quá giới hạn 4 MB." },
        { status: 413 }
      );
    }
    if (coursesFile && coursesFile.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: "Tệp Danh sách lớp học phần vượt quá giới hạn 4 MB." },
        { status: 413 }
      );
    }

    const prefs = parsePreferences(user.preferences);
    const cache: Record<string, SmartCalendarCacheEntry> = { ...(prefs.smartCalendarCache ?? {}) };
    let rateWindow = prefs.smartCalendarRateWindow;
    let prefsDirty = false;
    let usedAi = false;
    let cacheHit = false;
    let modelUsed: string | undefined;

    // 1. Parse File A (Schedule) deterministically first
    const scheduleBuf = Buffer.from(await scheduleFile.arrayBuffer());
    const scheduleHash = `sch2:${sha256Hex(scheduleBuf)}`;
    const scheduleDet = parseDocumentDeterministic(
      "schedule",
      scheduleFile.name,
      scheduleFile.type,
      scheduleBuf
    );

    // 2. Check if user passed edited class codes (overrideClassesJson -> 0 extra AI quota for File B!)
    const overrideClasses = parseOverrideClasses(overrideClassesRaw);

    let coursesBuf: Buffer | null = null;
    let coursesHash = "";
    let coursesDet: ReturnType<typeof parseDocumentDeterministic<"courses">> | null = null;
    if (!overrideClasses && coursesFile) {
      coursesBuf = Buffer.from(await coursesFile.arrayBuffer());
      coursesHash = `crs2:${sha256Hex(coursesBuf)}`;
      coursesDet = parseDocumentDeterministic(
        "courses",
        coursesFile.name,
        coursesFile.type,
        coursesBuf
      );
    }

    const scheduleCached = cache[scheduleHash];
    const coursesCached = coursesHash ? cache[coursesHash] : undefined;

    const scheduleNeedsAiCall = scheduleDet.needsAi && !scheduleCached;
    const coursesNeedsAiCall = Boolean(!overrideClasses && coursesDet?.needsAi && !coursesCached);

    if ((scheduleNeedsAiCall || coursesNeedsAiCall) && !allowAi) {
      const filesNeedingAi: Array<{ name: string; reason: string }> = [];
      if (scheduleNeedsAiCall) {
        filesNeedingAi.push({
          name: scheduleFile.name,
          reason: scheduleDet.aiReason ?? "Cần Gemini AI để trích xuất bảng lịch thi.",
        });
      }
      if (coursesNeedsAiCall && coursesFile && coursesDet) {
        filesNeedingAi.push({
          name: coursesFile.name,
          reason: coursesDet.aiReason ?? "Cần Gemini AI để trích xuất cột Mã lớp học phần.",
        });
      }
      return NextResponse.json({
        status: "ai_consent_required",
        filesNeedingAi,
        notice:
          "Tài liệu này cần gửi đến dịch vụ Google Gemini AI bên ngoài để đọc chính xác Mã lớp học phần / Lịch thi (văn bản sẽ được lọc bỏ MSSV, email, SĐT). Bạn có đồng ý tiếp tục không?",
      });
    }

    // 3. Resolve Schedule rows (Deterministic -> Cache -> Gemini AI)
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
        prefsDirty = true;

        const aiRes = await extractWithGemini({
          kind: "schedule",
          mimeType: resolveGeminiMime(scheduleFile, scheduleDet.fileKind),
          fileBuffer: scheduleDet.sanitizedPreviewForAi ? undefined : scheduleBuf,
          sanitizedText: scheduleDet.sanitizedPreviewForAi,
        });

        await prisma.user.update({
          where: { id: user.id },
          data: {
            preferences: JSON.stringify({
              ...prefs,
              smartCalendarRateWindow: rateWindow,
            }),
          },
        });

        if (!aiRes.ok) {
          const status =
            aiRes.errorCode === "QUOTA_EXCEEDED"
              ? 429
              : aiRes.errorCode === "SERVICE_UNAVAILABLE" || aiRes.errorCode === "MISSING_API_KEY"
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
      }
    } else if (!scheduleDet.ok && scheduleInvalid.length > 0 && scheduleRows.length === 0) {
      return NextResponse.json(
        { error: scheduleInvalid[0].reason, invalidRows: scheduleInvalid },
        { status: 400 }
      );
    }

    // 4. Resolve File B Enrolled Classes (Override -> Deterministic -> Cache -> Gemini AI + Manual text)
    let allEnrolledClasses: RawCourseRow[] = [];
    if (overrideClasses) {
      allEnrolledClasses = overrideClasses;
    } else {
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
          prefsDirty = true;

          const aiRes = await extractWithGemini({
            kind: "courses",
            mimeType: resolveGeminiMime(coursesFile, coursesDet.fileKind),
            fileBuffer: coursesDet.sanitizedPreviewForAi ? undefined : coursesBuf,
            sanitizedText: coursesDet.sanitizedPreviewForAi,
          });

          if (!aiRes.ok) {
            await prisma.user.update({
              where: { id: user.id },
              data: {
                preferences: JSON.stringify({
                  ...prefs,
                  smartCalendarRateWindow: rateWindow,
                }),
              },
            });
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
        }
      }
      allEnrolledClasses = [...fileCourses, ...manualCourses];
    }

    // 5. Deterministic Exact Class Code Matching (NEVER delegated to AI)
    const plan = buildSmartMatchPlan({
      scheduleRows,
      enrolledCourses: allEnrolledClasses,
      source: usedAi ? "ai" : "import",
      initialInvalidRows: scheduleInvalid,
    });

    const matchedClassCount = plan.enrolledClasses.filter((c) => c.matched).length;
    const unmatchedClassCount = plan.unmatchedEnrolledClasses.length;
    const needsUserReview =
      !autoCommit ||
      unmatchedClassCount > 0 ||
      plan.ambiguousGroups.length > 0 ||
      plan.needsConfirmation.length > 0 ||
      plan.readyItems.length === 0;

    const prunedCache = pruneCache(cache);

    // 6. Auto-commit ONLY when unambiguous AND at least 1 schedule item matched!
    if (!needsUserReview && plan.readyItems.length > 0) {
      const existing = Array.isArray(prefs.examDeadlines) ? prefs.examDeadlines : [];
      const { merged, createdCount, updatedCount, duplicateCount } = mergeExamDeadlines({
        existing,
        incoming: plan.readyItems,
      });

      const nextPrefs = {
        ...prefs,
        examDeadlines: merged,
        enrolledCoursesText: manualCoursesText.trim() || prefs.enrolledCoursesText,
        smartCalendarCache: prunedCache,
        smartCalendarRateWindow: rateWindow,
      };

      // Persist only if deadlines changed OR cache/rateWindow changed
      if (createdCount > 0 || updatedCount > 0 || prefsDirty) {
        await prisma.user.update({
          where: { id: user.id },
          data: { preferences: JSON.stringify(nextPrefs) },
        });
      }

      const summary = {
        createdCount,
        updatedCount,
        duplicateCount,
        matchedClassCount,
        unmatchedClassCount,
        unmatchedScheduleCount: plan.unmatchedScheduleCount,
        invalidCount: plan.invalidRows.length,
        usedAi,
        modelUsed,
        cacheHit,
      };

      // NEVER report green "committed" success if 0 items were created and 0 updated!
      if (createdCount === 0 && updatedCount === 0) {
        return NextResponse.json({
          status: "no_changes",
          deadlines: merged,
          plan,
          summary,
          invalidRows: plan.invalidRows.slice(0, 20),
        });
      }

      return NextResponse.json({
        status: "committed",
        deadlines: merged,
        plan,
        summary,
        invalidRows: plan.invalidRows.slice(0, 20),
      });
    }

    // Save cache/rateWindow even when returning preview so re-matching after inline edit costs 0 AI quota!
    if (prefsDirty) {
      await prisma.user.update({
        where: { id: user.id },
        data: {
          preferences: JSON.stringify({
            ...prefs,
            smartCalendarCache: prunedCache,
            smartCalendarRateWindow: rateWindow,
          }),
        },
      });
    }

    return NextResponse.json({
      status: "needs_review",
      plan,
      summary: {
        createdCount: 0,
        updatedCount: 0,
        duplicateCount: 0,
        matchedClassCount,
        unmatchedClassCount,
        unmatchedScheduleCount: plan.unmatchedScheduleCount,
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
