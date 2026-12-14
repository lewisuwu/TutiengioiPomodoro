import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { parsePreferences } from "@/lib/realms";
import {
  buildValidIsoDate,
  formatCourseCodeDisplay,
  normalizeClassCode,
  parseManualCoursesText,
  isClassCode,
} from "@/lib/smartCalendarParser";
import { mergeExamDeadlines, type PlannedCalendarItem } from "@/lib/smartCalendarMatcher";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function sanitizeIncomingItem(raw: unknown, idx: number): PlannedCalendarItem | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const name = typeof obj.name === "string" ? obj.name.trim().slice(0, 120) : "";
  const date = typeof obj.date === "string" ? obj.date.trim() : "";
  if (!name || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const [y, m, d] = date.split("-").map(Number);
  if (buildValidIsoDate(y, m, d) !== date) return null;

  const courseCode =
    typeof obj.courseCode === "string" && obj.courseCode.trim()
      ? formatCourseCodeDisplay(obj.courseCode)
      : undefined;
  const classCode =
    typeof obj.classCode === "string" && obj.classCode.trim()
      ? normalizeClassCode(obj.classCode)
      : undefined;

  return {
    tempId: `cfm_${idx}`,
    courseCode,
    classCode,
    name,
    date,
    examTime: typeof obj.examTime === "string" && obj.examTime.trim() ? obj.examTime.trim().slice(0, 40) : undefined,
    room: typeof obj.room === "string" && obj.room.trim() ? obj.room.trim().slice(0, 40) : undefined,
    examFormat:
      typeof obj.examFormat === "string" && obj.examFormat.trim()
        ? obj.examFormat.trim().slice(0, 40)
        : undefined,
    note: typeof obj.note === "string" && obj.note.trim() ? obj.note.trim().slice(0, 140) : undefined,
    kind: classCode || courseCode || obj.kind === "exam" ? "exam" : "event",
    source: obj.source === "ai" ? "ai" : "import",
  };
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
    }

    if (Number(request.headers.get("content-length")) > 512 * 1024) {
      return NextResponse.json({ error: "Yêu cầu quá lớn." }, { status: 413 });
    }
    const body = (await request.json()) as {
      items?: unknown[];
      enrolledCoursesText?: string;
      unmatchedCount?: number;
      invalidCount?: number;
      usedAi?: boolean;
      modelUsed?: string;
      cacheHit?: boolean;
    };

    if (!Array.isArray(body.items) || body.items.length === 0) {
      return NextResponse.json(
        { error: "Không có mục lịch hợp lệ nào được chọn để lưu." },
        { status: 400 }
      );
    }

    const enrolledText = typeof body.enrolledCoursesText === "string" ? body.enrolledCoursesText : "";
    const enrolled = new Set(parseManualCoursesText(enrolledText).map(c => c.classCode));
    if (body.items.length > 300 || enrolledText.length > 12000) {
      return NextResponse.json({ error: "Tối đa 300 lịch mỗi lần xác nhận." }, { status: 413 });
    }
    const sanitized: PlannedCalendarItem[] = [];
    for (const [index, raw] of body.items.entries()) {
      const item = sanitizeIncomingItem(raw, index);
      if (!item || (item.kind === "exam" && (!item.classCode || !isClassCode(item.classCode) || !enrolled.has(item.classCode)))) {
        return NextResponse.json({ error: "Kiểm tra tên, ngày và mã lớp. Mọi lịch thi phải khớp mã lớp trong B." }, { status: 400 });
      }
      sanitized.push(item);
    }

    const prefs = parsePreferences(user.preferences);
    const existing = Array.isArray(prefs.examDeadlines) ? prefs.examDeadlines : [];
    const { merged, createdCount, updatedCount, duplicateCount } = mergeExamDeadlines({
      existing,
      incoming: sanitized,
    });

    const nextPrefs = {
      ...prefs,
      examDeadlines: merged,
      enrolledCoursesText: [...enrolled].join("\n") || prefs.enrolledCoursesText,
    };

    const saved = await prisma.user.updateMany({
      where: { id: user.id, preferences: user.preferences },
      data: { preferences: JSON.stringify(nextPrefs) },
    });
    if (!saved.count) return NextResponse.json({ error: "Dữ liệu vừa thay đổi. Vui lòng dò lại." }, { status: 409 });

    return NextResponse.json({
      ok: true,
      deadlines: merged,
      summary: {
        createdCount,
        updatedCount,
        duplicateCount,
        unmatchedCount: Number(body.unmatchedCount ?? 0),
        invalidCount: Number(body.invalidCount ?? 0),
        usedAi: Boolean(body.usedAi),
        modelUsed: typeof body.modelUsed === "string" ? body.modelUsed : undefined,
        cacheHit: Boolean(body.cacheHit),
      },
    });
  } catch (err) {
    console.error("POST /api/smart-calendar/commit error:", err);
    return NextResponse.json(
      { error: "Không thể lưu lịch thi vào cơ sở dữ liệu." },
      { status: 500 }
    );
  }
}
