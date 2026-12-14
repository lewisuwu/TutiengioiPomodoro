import { randomUUID } from "node:crypto";
import type { ExamDeadlineItem } from "./realms";
import {
  buildValidIsoDate,
  foldVi,
  formatCourseCodeDisplay,
  normalizeClassCode,
  normalizeCourseCode,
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

/**
 * Deterministic Smart Matching Engine.
 * - Matches schedule rows against enrolled courses by normalized courseCode (+ classCode when both have it).
 * - Preserves standalone events (no courseCode and not flagged as missing/ambiguous).
 * - Flags missing-code exam rows for explicit user confirmation instead of guessing.
 * - Detects multiple matching sessions for the same courseCode when classCode cannot uniquely resolve them.
 */
export function buildSmartMatchPlan(params: {
  scheduleRows: RawScheduleRow[];
  enrolledCourses: RawCourseRow[];
  source: "import" | "ai";
  initialInvalidRows?: Array<{ rowNumber: number; sheetName?: string; reason: string; rawText?: string }>;
}): MatchPlanResult {
  const { scheduleRows, enrolledCourses, source } = params;
  const invalidRows = [...(params.initialInvalidRows ?? [])];
  const hasEnrolledFilter = enrolledCourses.length > 0;

  // Index enrolled courses by normalized courseCode
  const enrolledMap = new Map<string, RawCourseRow[]>();
  for (const c of enrolledCourses) {
    const code = normalizeCourseCode(c.courseCode);
    if (!code) continue;
    const list = enrolledMap.get(code) ?? [];
    list.push({
      courseCode: formatCourseCodeDisplay(c.courseCode),
      classCode: c.classCode ? normalizeClassCode(c.classCode) : undefined,
      name: c.name?.trim(),
    });
    enrolledMap.set(code, list);
  }

  const readyItems: PlannedCalendarItem[] = [];
  const needsConfirmation: PlannedCalendarItem[] = [];
  const matchedByCourse = new Map<string, { enrolled: RawCourseRow[]; candidates: PlannedCalendarItem[] }>();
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

    const normCode = normalizeCourseCode(row.courseCode);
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
      kind: normCode ? "exam" : "event",
      source,
      confirmReason: row.confirmReason,
    };

    // Case 1: Ambiguous / missing courseCode flagged during parse/OCR -> ask user confirmation!
    if (row.needsConfirmation || (!normCode && row.kind === "exam")) {
      needsConfirmation.push({
        ...planned,
        kind: normCode ? "exam" : "event",
        confirmReason:
          row.confirmReason ||
          "Dữ liệu thiếu mã môn hoặc có dấu hiệu mơ hồ — vui lòng xác nhận trước khi lưu.",
      });
      return;
    }

    // Case 2: No courseCode -> genuine standalone event
    if (!normCode) {
      readyItems.push({ ...planned, kind: "event" });
      return;
    }

    // Case 3: Has courseCode
    if (!hasEnrolledFilter) {
      // No enrolled course filter provided -> accept all valid exam rows
      readyItems.push({ ...planned, kind: "exam" });
      return;
    }

    const enrolledList = enrolledMap.get(normCode);
    if (!enrolledList || enrolledList.length === 0) {
      unmatchedCount++;
      unmatchedSet.add(displayCode || normCode);
      return;
    }

    // Check classCode match when BOTH enrolled entry and schedule row have classCode
    const enrolledWithClass = enrolledList.filter((e) => Boolean(e.classCode));
    if (enrolledWithClass.length > 0 && normClass) {
      const exactClassMatch = enrolledWithClass.find((e) => e.classCode === normClass);
      if (!exactClassMatch) {
        unmatchedCount++;
        return;
      }
      // Enrich missing course name from enrolled list if needed
      if (!name && exactClassMatch.name) {
        planned.name = exactClassMatch.name;
      }
      readyItems.push({ ...planned, kind: "exam" });
      return;
    }

    // Otherwise group by normalized courseCode to check for multiple ambiguous sessions
    const bucket = matchedByCourse.get(normCode) ?? { enrolled: enrolledList, candidates: [] };
    if (!name && enrolledList[0]?.name) {
      planned.name = enrolledList[0].name;
    }
    bucket.candidates.push({ ...planned, kind: "exam" });
    matchedByCourse.set(normCode, bucket);
  });

  // Resolve grouped matched courses: deduplicate exact identical rows, flag multiple distinct sessions as ambiguous
  const ambiguousGroups: AmbiguousSessionGroup[] = [];
  for (const [normCode, { enrolled, candidates }] of matchedByCourse.entries()) {
    // Deduplicate identical rows inside the same file
    const uniqueCandidates: PlannedCalendarItem[] = [];
    const sigs = new Set<string>();
    for (const cand of candidates) {
      const sig = [
        normCode,
        cand.classCode ?? "",
        cand.date,
        cand.examTime ?? "",
        cand.room ?? "",
      ].join("|");
      if (!sigs.has(sig)) {
        sigs.add(sig);
        uniqueCandidates.push(cand);
      }
    }

    if (uniqueCandidates.length === 1) {
      readyItems.push(uniqueCandidates[0]);
    } else if (uniqueCandidates.length > 1) {
      // Multiple distinct exam sessions for the same course without resolving classCode -> let user choose
      ambiguousGroups.push({
        groupId: `grp_${normCode}`,
        courseCode: uniqueCandidates[0].courseCode ?? normCode,
        courseName: uniqueCandidates[0].name,
        enrolledClassCode: enrolled.find((e) => e.classCode)?.classCode,
        options: uniqueCandidates.sort((a, b) => a.date.localeCompare(b.date)),
      });
    }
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
    const incCode = normalizeCourseCode(inc.courseCode);
    const incClass = normalizeClassCode(inc.classCode);
    const incNameFold = foldVi(inc.name);

    // Find matching existing non-manual item (never overwrite manual items!)
    let matchIdx = -1;

    if (incCode) {
      // 1. Exact courseCode + classCode match among imported/ai items
      if (incClass) {
        matchIdx = merged.findIndex(
          (ex) =>
            ex.source !== "manual" &&
            normalizeCourseCode(ex.courseCode) === incCode &&
            normalizeClassCode(ex.classCode) === incClass
        );
      }
      // 2. Unique courseCode match when classCode absent on either side
      if (matchIdx < 0) {
        const sameCodeIndices = merged
          .map((ex, idx) => ({ ex, idx }))
          .filter(
            ({ ex }) =>
              ex.source !== "manual" &&
              normalizeCourseCode(ex.courseCode) === incCode &&
              (!incClass || !normalizeClassCode(ex.classCode))
          );
        if (sameCodeIndices.length === 1) {
          matchIdx = sameCodeIndices[0].idx;
        }
      }
      // 3. Check if an identical manual item already exists (avoid duplicate without overwriting it)
      if (matchIdx < 0) {
        const manualExact = merged.find(
          (ex) =>
            ex.source === "manual" &&
            ex.date === inc.date &&
            ((ex.courseCode && normalizeCourseCode(ex.courseCode) === incCode) ||
              foldVi(ex.name) === incNameFold)
        );
        if (manualExact) {
          duplicateCount++;
          continue;
        }
      }
    } else {
      // Event without courseCode: match by normalized name + date (or same non-manual event name)
      const exactEvent = merged.findIndex(
        (ex) =>
          !normalizeCourseCode(ex.courseCode) &&
          foldVi(ex.name) === incNameFold &&
          ex.date === inc.date
      );
      if (exactEvent >= 0) {
        matchIdx = exactEvent;
      } else {
        const sameEventName = merged.findIndex(
          (ex) =>
            ex.source !== "manual" &&
            !normalizeCourseCode(ex.courseCode) &&
            foldVi(ex.name) === incNameFold
        );
        if (sameEventName >= 0) {
          matchIdx = sameEventName;
        }
      }
    }

    if (matchIdx >= 0) {
      const ex = merged[matchIdx];
      // Never overwrite manual item
      if (ex.source === "manual") {
        duplicateCount++;
        continue;
      }

      const unchanged =
        ex.date === inc.date &&
        sameOptional(ex.examTime, inc.examTime) &&
        sameOptional(ex.room, inc.room) &&
        sameOptional(ex.examFormat, inc.examFormat) &&
        sameOptional(ex.classCode, inc.classCode) &&
        sameOptional(ex.note, inc.note) &&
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
