import { randomUUID } from "node:crypto";
import type { ExamDeadlineItem } from "./realms";
import {
  buildValidIsoDate,
  formatCourseCodeDisplay,
  normalizeClassCode,
  isClassCode,
  type RawCourseRow,
  type RawScheduleRow,
} from "./smartCalendarParser";

export interface PlannedCalendarItem {
  tempId: string;
  courseCode?: string;
  classCode?: string;
  name: string;
  date: string; // YYYY-MM-DD
  examTime?: string;
  room?: string;
  examFormat?: string;
  note?: string;
  kind: "exam" | "event";
  source: "import" | "ai";
  confirmReason?: string;
}

export interface AmbiguousSessionGroup {
  groupId: string;
  courseCode: string;
  courseName: string;
  enrolledClassCode?: string;
  options: PlannedCalendarItem[];
}

export interface MatchPlanResult {
  readyItems: PlannedCalendarItem[];
  ambiguousGroups: AmbiguousSessionGroup[];
  needsConfirmation: PlannedCalendarItem[];
  unmatchedCount: number;
  unmatchedCodes: string[];
  invalidRows: Array<{ rowNumber: number; sheetName?: string; reason: string; rawText?: string }>;
}

export interface MergeSummary {
  createdCount: number;
  updatedCount: number;
  duplicateCount: number;
  unmatchedCount: number;
  invalidCount: number;
  usedAi: boolean;
  modelUsed?: string;
  cacheHit?: boolean;
}

function makeTempId(prefix: string, idx: number): string {
  return `${prefix}_${idx}_${Math.random().toString(36).slice(2, 7)}`;
}

function isStrictIsoDate(iso?: string): iso is string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const [y, m, d] = iso.split("-").map(Number);
  return buildValidIsoDate(y, m, d) === iso;
}

// Only verified section identifiers may select exam rows.
export function buildSmartMatchPlan(params: {
  scheduleRows: RawScheduleRow[];
  enrolledCourses: RawCourseRow[];
  source: "import" | "ai";
  initialInvalidRows?: Array<{ rowNumber: number; sheetName?: string; reason: string; rawText?: string }>;
}): MatchPlanResult {
  const { scheduleRows, enrolledCourses, source } = params;
  const invalidRows = [...(params.initialInvalidRows ?? [])];
  const enrolled = new Set(enrolledCourses.map(c => normalizeClassCode(c.classCode)).filter(isClassCode));
  const readyItems: PlannedCalendarItem[] = [];
  const needsConfirmation: PlannedCalendarItem[] = [];
  const sessions = new Map<string, PlannedCalendarItem[]>();
  const unmatchedSet = new Set<string>();
  let unmatchedCount = 0;

  scheduleRows.forEach((row, idx) => {
    const name = (row.name ?? "").trim();
    if (!isStrictIsoDate(row.date)) {
      invalidRows.push({
        rowNumber: row.rowNumber ?? idx + 1,
        sheetName: row.sheetName,
        reason: row.rawDate ? `Ngày không hợp lệ: "${row.rawDate}"` : "Thiếu hoặc sai định dạng ngày thi",
        rawText: [row.courseCode, name, row.rawDate].filter(Boolean).join(" — "),
      });
      return;
    }

    const normCode = row.courseCode?.trim();
    const normClass = normalizeClassCode(row.classCode);
    const displayCode = row.courseCode ? formatCourseCodeDisplay(row.courseCode) : undefined;
    const displayName = name || (displayCode ? `Thi môn ${displayCode}` : "");

    if (!displayName) {
      invalidRows.push({
        rowNumber: row.rowNumber ?? idx + 1,
        sheetName: row.sheetName,
        reason: "Thiếu tên môn học / tên sự kiện",
        rawText: row.date,
      });
      return;
    }

    const planned: PlannedCalendarItem = {
      tempId: makeTempId("cal", idx),
      courseCode: displayCode || undefined,
      classCode: normClass || undefined,
      name: displayName.slice(0, 120),
      date: row.date,
      examTime: row.examTime?.trim().slice(0, 40) || undefined,
      room: row.room?.trim().slice(0, 40) || undefined,
      examFormat: row.examFormat?.trim().slice(0, 40) || undefined,
      note: row.note?.trim().slice(0, 140) || undefined,
      kind: normClass || normCode || row.kind === "exam" ? "exam" : "event",
      source,
      confirmReason: row.confirmReason,
    };

    if (isClassCode(normClass) && !enrolled.has(normClass)) {
      unmatchedCount++;
      unmatchedSet.add(normClass);
      return;
    }
    if (row.needsConfirmation || (planned.kind === "exam" && !isClassCode(normClass))) {
      needsConfirmation.push({ ...planned, confirmReason: row.confirmReason || "Cần xác nhận mã lớp học phần." });
      return;
    }
    if (planned.kind === "event") {
      readyItems.push(planned);
      return;
    }
    const key = normClass + "|" + calendarName(planned.name);
    const group = sessions.get(key) ?? [];
    if (!group.some(x => x.date === planned.date && x.examTime === planned.examTime && x.room === planned.room)) {
      group.push(planned);
    }
    sessions.set(key, group);
  });

  const ambiguousGroups: AmbiguousSessionGroup[] = [];
  for (const [key, options] of sessions) {
    const first = options[0];
    if (options.length === 1) readyItems.push(first);
    else ambiguousGroups.push({
      groupId: key, courseCode: first.courseCode || first.classCode!,
      courseName: first.name, enrolledClassCode: first.classCode, options,
    });
  }

  readyItems.sort(compareExamItems);

  return {
    readyItems,
    ambiguousGroups,
    needsConfirmation,
    unmatchedCount,
    unmatchedCodes: Array.from(unmatchedSet).slice(0, 30),
    invalidRows,
  };
}

export function compareExamItems(
  a: { date: string; examTime?: string; name: string },
  b: { date: string; examTime?: string; name: string }
): number {
  const d = a.date.localeCompare(b.date);
  if (d !== 0) return d;
  const t = (a.examTime ?? "").localeCompare(b.examTime ?? "");
  if (t !== 0) return t;
  return a.name.localeCompare(b.name, "vi");
}

// Preserve accents and punctuation (e.g. C++ and C# are distinct events).
function calendarName(name: string): string {
  return name.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("vi");
}

function sameOptional(a?: string, b?: string): boolean {
  return (a ?? "").trim() === (b ?? "").trim();
}

/**
 * Idempotent merge of incoming planned items into existing persisted ExamDeadlineItem[].
 * - NEVER deletes or overwrites manual items.
 * - NEVER deletes existing items absent from the new file.
 * - Preserves `done` status of existing items.
 * - Deduplicates identical re-imports; updates date/time/room/format when same exam changed.
 */
export function mergeExamDeadlines(params: {
  existing: ExamDeadlineItem[];
  incoming: PlannedCalendarItem[];
  nowIso?: string;
}): {
  merged: ExamDeadlineItem[];
  createdCount: number;
  updatedCount: number;
  duplicateCount: number;
} {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const merged: ExamDeadlineItem[] = params.existing.map((item) => ({ ...item }));
  let createdCount = 0;
  let updatedCount = 0;
  let duplicateCount = 0;

  for (const inc of params.incoming) {
    if (!isStrictIsoDate(inc.date) || !inc.name.trim()) continue;
    const section = normalizeClassCode(inc.classCode);
    const sameIdentity = (ex: ExamDeadlineItem) =>
      normalizeClassCode(ex.classCode) === section &&
      calendarName(ex.name) === calendarName(inc.name) &&
      (section ? true : ex.date === inc.date && !ex.courseCode && !inc.courseCode);
    const candidates = merged.filter(sameIdentity);
    const exact = candidates.find(ex => ex.date === inc.date && sameOptional(ex.examTime, inc.examTime ?? ex.examTime));
    const match = exact ?? (candidates.length === 1 ? candidates[0] : undefined);
    const matchIdx = match ? merged.indexOf(match) : -1;

    if (matchIdx >= 0) {
      const ex = merged[matchIdx];
      // Never overwrite manual item
      if (ex.source !== "import" && ex.source !== "ai") {
        duplicateCount++;
        continue;
      }

      const unchanged =
        ex.date === inc.date &&
        sameOptional(ex.examTime, inc.examTime ?? ex.examTime) &&
        sameOptional(ex.room, inc.room ?? ex.room) &&
        sameOptional(ex.examFormat, inc.examFormat ?? ex.examFormat) &&
        sameOptional(ex.classCode, inc.classCode ?? ex.classCode) &&
        sameOptional(ex.note, inc.note ?? ex.note) &&
        sameOptional(ex.courseCode, inc.courseCode ?? ex.courseCode) &&
        ex.name.trim() === inc.name.trim();

      if (unchanged) {
        duplicateCount++;
      } else {
        merged[matchIdx] = {
          ...ex,
          name: inc.name.trim().slice(0, 120),
          courseCode: inc.courseCode ?? ex.courseCode,
          classCode: inc.classCode ?? ex.classCode,
          date: inc.date,
          examTime: inc.examTime ?? ex.examTime,
          room: inc.room ?? ex.room,
          examFormat: inc.examFormat ?? ex.examFormat,
          note: inc.note ?? ex.note,
          source: inc.source,
          kind: inc.kind,
          done: ex.done, // Always preserve completion status!
          updatedAt: nowIso,
        };
        updatedCount++;
      }
    } else {
      merged.push({
        id: randomUUID(),
        name: inc.name.trim().slice(0, 120),
        date: inc.date,
        done: false,
        courseCode: inc.courseCode,
        classCode: inc.classCode,
        examTime: inc.examTime,
        room: inc.room,
        examFormat: inc.examFormat,
        note: inc.note,
        source: inc.source,
        kind: inc.kind,
        updatedAt: nowIso,
      });
      createdCount++;
    }
  }

  merged.sort(compareExamItems);
  return { merged, createdCount, updatedCount, duplicateCount };
}
