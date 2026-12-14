import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { parsePreferences } from "@/lib/realms";
import {
  buildValidIsoDate,
  formatClassCodeDisplay,
  formatCourseCodeDisplay,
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

  const classCode =
    typeof obj.classCode === "string" && obj.classCode.trim()
      ? formatClassCodeDisplay(obj.classCode)
      : undefined;
  const courseCode =
    typeof obj.courseCode === "string" && obj.courseCode.trim()
      ? formatCourseCodeDisplay(obj.courseCode)
      : undefined;

  return {
    tempId: `cfm_${idx}`,
    classCode,
    courseCode,
    name,
    date,
    examTime:
      typeof obj.examTime === "string" && obj.examTime.trim()
        ? obj.examTime.trim().slice(0, 48)
        : undefined,
    room: typeof obj.room === "string" && obj.room.trim() ? obj.room.trim().slice(0, 40) : undefined,
    examFormat:
      typeof obj.examFormat === "string" && obj.examFormat.trim()
        ? obj.examFormat.trim().slice(0, 40)
        : undefined,
    note: typeof obj.note === "string" && obj.note.trim() ? obj.note.trim().slice(0, 140) : undefined,
    kind: classCode || courseCode ? "exam" : "event",
    source: obj.source === "ai" ? "ai" : "import",
  };
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
    }

    const body = (await request.json()) as {
      items?: unknown[];
      enrolledCoursesText?: string;
      matchedClassCount?: number;
      unmatchedClassCount?: number;
      unmatchedScheduleCount?: number;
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

    const sanitized: PlannedCalendarItem[] = [];
    for (let i = 0; i < Math.min(body.items.length, 300); i++) {
      const item = sanitizeIncomingItem(body.items[i], i);
      if (item) sanitized.push(item);
    }

    if (sanitized.length === 0) {
      return NextResponse.json(
        { error: "Tất cả các mục được gửi lên đều thiếu tên hoặc sai ngày." },
        { status: 400 }
      );
    }

    const prefs = parsePreferences(user.preferences);
    const existing = Array.isArray(prefs.examDeadlines) ? prefs.examDeadlines : [];
    const { merged, createdCount, updatedCount, duplicateCount } = mergeExamDeadlines({
      existing,
      incoming: sanitized,
    });

    const summary = {
      createdCount,
      updatedCount,
      duplicateCount,
      matchedClassCount: Number(body.matchedClassCount ?? 0),
      unmatchedClassCount: Number(body.unmatchedClassCount ?? 0),
      unmatchedScheduleCount: Number(body.unmatchedScheduleCount ?? 0),
      invalidCount: Number(body.invalidCount ?? 0),
      usedAi: Boolean(body.usedAi),
      modelUsed: typeof body.modelUsed === "string" ? body.modelUsed : undefined,
      cacheHit: Boolean(body.cacheHit),
    };

    // Never report green success if 0 items created and 0 updated!
    if (createdCount === 0 && updatedCount === 0) {
      return NextResponse.json({
        ok: true,
        status: "no_changes",
        deadlines: merged,
        summary,
      });
    }

    const nextPrefs = {
      ...prefs,
      examDeadlines: merged,
      enrolledCoursesText:
        typeof body.enrolledCoursesText === "string" && body.enrolledCoursesText.trim()
          ? body.enrolledCoursesText.slice(0, 12000)
          : prefs.enrolledCoursesText,
    };

    await prisma.user.update({
      where: { id: user.id },
      data: { preferences: JSON.stringify(nextPrefs) },
    });

    return NextResponse.json({
      ok: true,
      status: "committed",
      deadlines: merged,
      summary,
    });
  } catch (err) {
    console.error("POST /api/smart-calendar/commit error:", err);
    return NextResponse.json(
      { error: "Không thể lưu lịch thi vào cơ sở dữ liệu." },
      { status: 500 }
    );
  }
}
