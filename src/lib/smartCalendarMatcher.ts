import { randomUUID } from "node:crypto";
import type { ExamDeadlineItem } from "./realms";
import {
  buildValidIsoDate,
  foldVi,
  formatClassCodeDisplay,
  formatCourseCodeDisplay,
  normalizeClassCode,
  normalizeCourseCode,
  type RawCourseRow,
  type RawScheduleRow,
} from "./smartCalendarParser";

export interface PlannedCalendarItem {
  tempId: string;
  classCode?: string; // PRIMARY KEY
  courseCode?: string; // SUPPLEMENTARY
  name: string;
  date: string; // YYYY-MM-DD
  examTime?: string;
  room?: string;
  examFormat?: string;
  note?: string;
  kind: "exam" | "event";
  source: "import" | "ai";
  confirmReason?: string;
  sheetName?: string;
  rowNumber?: number;
}

export interface EnrolledClassStatus {
  id: string;
  classCode: string; // Empty string if unreadable/missing
  courseCode?: string;
  name?: string;
  matched: boolean;
  matchedCount: number;
  reason?: string;
  sourceLabel?: string;
}

export interface AmbiguousSessionGroup {
  groupId: string;
  classCode: string;
  courseCode?: string;
  courseName: string;
  options: PlannedCalendarItem[];
}

export interface MatchPlanResult {
  enrolledClasses: EnrolledClassStatus[];
  readyItems: PlannedCalendarItem[];
  ambiguousGroups: AmbiguousSessionGroup[];
  needsConfirmation: PlannedCalendarItem[];
  unmatchedEnrolledClasses: EnrolledClassStatus[];
  unmatchedScheduleCount: number;
  totalScheduleRows: number;
  invalidRows: Array<{ rowNumber: number; sheetName?: string; reason: string; rawText?: string }>;
}

export interface MergeSummary {
  createdCount: number;
  updatedCount: number;
  duplicateCount: number;
  matchedClassCount: number;
  unmatchedClassCount: number;
  unmatchedScheduleCount: number;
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
 * Deterministic Exact Class Code Matching Engine.
 *
 * CORE INVARIANTS:
 * 1. `classCode` (Mã lớp học phần) is the PRIMARY matching key — exact match preserving all suffixes.
 * 2. `courseCode` (Mã môn học) is supplementary metadata ONLY — NEVER matches another class of the same course.
 * 3. NEVER guesses or fabricates missing class codes.
 * 4. Genuine standalone events (no classCode AND no courseCode, not flagged ambiguous) are auto-kept.
 * 5. Unmatched or unreadable enrolled class codes are reported explicitly with diagnostic reasons for manual edit.
 */
export function buildSmartMatchPlan(params: {
  scheduleRows: RawScheduleRow[];
  enrolledCourses: RawCourseRow[];
  source: "import" | "ai";
  initialInvalidRows?: Array<{ rowNumber: number; sheetName?: string; reason: string; rawText?: string }>;
}): MatchPlanResult {
  const { scheduleRows, enrolledCourses, source } = params;
  const invalidRows = [...(params.initialInvalidRows ?? [])];
  const hasEnrolledList = enrolledCourses.length > 0;

  const readyItems: PlannedCalendarItem[] = [];
  const needsConfirmation: PlannedCalendarItem[] = [];
  const ambiguousGroups: AmbiguousSessionGroup[] = [];

  // 1. Validate & partition File A schedule rows
  const validExamRowsByClass = new Map<string, PlannedCalendarItem[]>();
  const classCodesByCourse = new Map<string, Set<string>>();
  let totalValidScheduleRows = 0;
  let totalValidExamRows = 0;

  scheduleRows.forEach((row, idx) => {
    const name = (row.name ?? "").trim();
    if (!isStrictIsoDate(row.date)) {
      invalidRows.push({
        rowNumber: row.rowNumber ?? idx + 1,
        sheetName: row.sheetName,
        reason: row.rawDate ? `Ngày không hợp lệ: "${row.rawDate}"` : "Thiếu hoặc sai định dạng ngày thi",
        rawText: [row.classCode, row.courseCode, name, row.rawDate].filter(Boolean).join(" — "),
      });
      return;
    }

    const normClass = normalizeClassCode(row.classCode);
    const displayClass = formatClassCodeDisplay(row.classCode);
    const normCourse = normalizeCourseCode(row.courseCode);
    const displayCourse = row.courseCode ? formatCourseCodeDisplay(row.courseCode) : undefined;
    const displayName =
      name ||
      (displayCourse ? `Thi môn ${displayCourse}` : displayClass ? `Thi lớp ${displayClass}` : "");

    if (!displayName) {
      invalidRows.push({
        rowNumber: row.rowNumber ?? idx + 1,
        sheetName: row.sheetName,
        reason: "Thiếu tên môn học / tên sự kiện",
        rawText: row.date,
      });
      return;
    }

    totalValidScheduleRows++;

    const planned: PlannedCalendarItem = {
      tempId: makeTempId("cal", idx),
      classCode: displayClass || undefined,
      courseCode: displayCourse || undefined,
      name: displayName.slice(0, 120),
      date: row.date,
      examTime: row.examTime?.trim().slice(0, 48) || undefined,
      room: row.room?.trim().slice(0, 40) || undefined,
      examFormat: row.examFormat?.trim().slice(0, 40) || undefined,
      note: row.note?.trim().slice(0, 140) || undefined,
      kind: normClass || normCourse ? "exam" : "event",
      source,
      confirmReason: row.confirmReason,
      sheetName: row.sheetName,
      rowNumber: row.rowNumber,
    };

    // Flagged ambiguous/missing classCode in exam table -> require explicit user confirmation
    if (row.needsConfirmation || (!normClass && !normCourse && row.kind === "exam")) {
      needsConfirmation.push({
        ...planned,
        confirmReason:
          row.confirmReason ||
          "Thiếu mã lớp học phần trong bảng lịch thi — vui lòng xác nhận trước khi lưu.",
      });
      return;
    }

    // Standalone event: genuinely has NO classCode AND NO courseCode
    if (!normClass && !normCourse) {
      readyItems.push({ ...planned, kind: "event" });
      return;
    }

    // Exam row
    totalValidExamRows++;
    if (normClass) {
      const list = validExamRowsByClass.get(normClass) ?? [];
      list.push({ ...planned, kind: "exam" });
      validExamRowsByClass.set(normClass, list);

      if (normCourse) {
        const set = classCodesByCourse.get(normCourse) ?? new Set<string>();
        set.add(displayClass);
        classCodesByCourse.set(normCourse, set);
      }
    } else if (!hasEnrolledList) {
      // No File B filter and row has courseCode only
      readyItems.push({ ...planned, kind: "exam" });
    }
  });

  // 2. If NO File B enrolled list was provided -> include all valid schedule rows directly
  if (!hasEnrolledList) {
    for (const rows of validExamRowsByClass.values()) {
      for (const r of rows) readyItems.push(r);
    }
    readyItems.sort(compareExamItems);
    return {
      enrolledClasses: [],
      readyItems,
      ambiguousGroups,
      needsConfirmation,
      unmatchedEnrolledClasses: [],
      unmatchedScheduleCount: 0,
      totalScheduleRows: totalValidScheduleRows,
      invalidRows,
    };
  }

  // 3. Exact Class Code Matching against File B (PRIMARY KEY = classCode)
  const enrolledClasses: EnrolledClassStatus[] = [];
  const unmatchedEnrolledClasses: EnrolledClassStatus[] = [];
  const matchedClassKeys = new Set<string>();
  let matchedExamRowCount = 0;

  enrolledCourses.forEach((enrolled, idx) => {
    const normClass = normalizeClassCode(enrolled.classCode);
    const displayClass = formatClassCodeDisplay(enrolled.classCode);
    const normCourse = normalizeCourseCode(enrolled.courseCode);
    const displayCourse = enrolled.courseCode ? formatCourseCodeDisplay(enrolled.courseCode) : undefined;
    const entryId = `enr_${idx}`;

    // Missing/unreadable classCode in File B -> NEVER guess from courseCode!
    if (!normClass) {
      const otherClasses = normCourse ? Array.from(classCodesByCourse.get(normCourse) ?? []) : [];
      const reason = displayCourse
        ? otherClasses.length > 0
          ? `Không đọc được mã lớp học phần (chỉ thấy mã môn ${displayCourse}; file lịch thi có các lớp: ${otherClasses.slice(0, 4).join(", ")}). Vui lòng nhập đúng mã lớp.`
          : `Không đọc được mã lớp học phần (chỉ có mã môn ${displayCourse}). Vui lòng nhập chính xác mã lớp.`
        : "Không đọc được mã lớp học phần từ tài liệu danh sách lớp.";
      const status: EnrolledClassStatus = {
        id: entryId,
        classCode: "",
        courseCode: displayCourse,
        name: enrolled.name?.trim(),
        matched: false,
        matchedCount: 0,
        reason,
        sourceLabel: enrolled.sourceLabel,
      };
      enrolledClasses.push(status);
      unmatchedEnrolledClasses.push(status);
      return;
    }

    const candidates = validExamRowsByClass.get(normClass) ?? [];
    if (candidates.length === 0) {
      // Exact classCode not found in File A -> NEVER fall back to another class of same courseCode!
      const sameCourseOtherClasses = normCourse
        ? Array.from(classCodesByCourse.get(normCourse) ?? [])
        : [];
      let reason: string;
      if (validExamRowsByClass.size === 0) {
        reason =
          "File lịch thi A không đọc được cột Mã lớp học phần nào để đối chiếu. Kiểm tra lại tiêu đề cột Mã lớp trong file A.";
      } else if (sameCourseOtherClasses.length > 0) {
        reason = `Không tìm thấy mã lớp ${displayClass} trong file lịch thi (có lớp khác cùng mã môn ${displayCourse}: ${sameCourseOtherClasses.slice(0, 4).join(", ")} — không tự ghép sang lớp khác).`;
      } else {
        reason = `Không tìm thấy mã lớp ${displayClass} trong ${totalValidExamRows} dòng lịch thi của file A. Kiểm tra ký tự/hậu tố mã lớp hoặc sửa thủ công.`;
      }

      const status: EnrolledClassStatus = {
        id: entryId,
        classCode: displayClass,
        courseCode: displayCourse,
        name: enrolled.name?.trim(),
        matched: false,
        matchedCount: 0,
        reason,
        sourceLabel: enrolled.sourceLabel,
      };
      enrolledClasses.push(status);
      unmatchedEnrolledClasses.push(status);
      return;
    }

    // Deduplicate identical rows for this exact classCode within File A
    const uniqueCandidates: PlannedCalendarItem[] = [];
    const seenSig = new Set<string>();
    for (const cand of candidates) {
      const enriched: PlannedCalendarItem = {
        ...cand,
        courseCode: cand.courseCode || displayCourse,
        name:
          cand.name && !cand.name.startsWith("Thi lớp ")
            ? cand.name
            : enrolled.name?.trim() || cand.name,
      };
      const sig = [
        normClass,
        enriched.date,
        enriched.examTime ?? "",
        enriched.room ?? "",
        enriched.examFormat ?? "",
      ].join("|");
      if (!seenSig.has(sig)) {
        seenSig.add(sig);
        uniqueCandidates.push(enriched);
      }
    }

    // Avoid counting same enrolled classCode twice if File B duplicated it
    if (!matchedClassKeys.has(normClass)) {
      matchedClassKeys.add(normClass);
      matchedExamRowCount += candidates.length;

      // Check if multiple conflicting rows share the exact same classCode AND same date (e.g. split rooms)
      const uniqueDates = new Set(uniqueCandidates.map((c) => c.date));
      if (uniqueCandidates.length > 1 && uniqueDates.size === 1) {
        ambiguousGroups.push({
          groupId: `grp_${normClass}`,
          classCode: displayClass,
          courseCode: uniqueCandidates[0].courseCode ?? displayCourse,
          courseName: uniqueCandidates[0].name,
          options: uniqueCandidates,
        });
      } else {
        // Distinct exam dates for the same class (e.g. theory + practice) or single exact match
        for (const item of uniqueCandidates) {
          readyItems.push(item);
        }
      }
    }

    enrolledClasses.push({
      id: entryId,
      classCode: displayClass,
      courseCode: uniqueCandidates[0]?.courseCode ?? displayCourse,
      name: uniqueCandidates[0]?.name ?? enrolled.name?.trim(),
      matched: true,
      matchedCount: uniqueCandidates.length,
      sourceLabel: enrolled.sourceLabel,
    });
  });

  readyItems.sort(compareExamItems);
  const unmatchedScheduleCount = Math.max(0, totalValidExamRows - matchedExamRowCount);

  return {
    enrolledClasses,
    readyItems,
    ambiguousGroups,
    needsConfirmation,
    unmatchedEnrolledClasses,
    unmatchedScheduleCount,
    totalScheduleRows: totalValidScheduleRows,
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
 * Idempotent merge keyed primarily by exact Class Code (`classCode`).
 * - NEVER deletes or overwrites manual items.
 * - NEVER deletes existing items absent from the new file.
 * - Preserves `done` status of existing items.
 * - Updates date/time/room/format when same classCode exam changes.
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
    const incClass = normalizeClassCode(inc.classCode);
    const incCode = normalizeCourseCode(inc.courseCode);
    const incNameFold = foldVi(inc.name);

    let matchIdx = -1;

    if (incClass) {
      // 1. Primary key: exact classCode match among non-manual items
      const sameClassIndices = merged
        .map((ex, idx) => ({ ex, idx }))
        .filter(
          ({ ex }) => ex.source !== "manual" && normalizeClassCode(ex.classCode) === incClass
        );
      if (sameClassIndices.length === 1) {
        matchIdx = sameClassIndices[0].idx;
      } else if (sameClassIndices.length > 1) {
        const byDate = sameClassIndices.find(({ ex }) => ex.date === inc.date);
        if (byDate) matchIdx = byDate.idx;
      }

      // Check manual exact duplicate without overwriting manual item
      if (matchIdx < 0) {
        const manualExact = merged.find(
          (ex) =>
            ex.source === "manual" &&
            ex.date === inc.date &&
            ((ex.classCode && normalizeClassCode(ex.classCode) === incClass) ||
              foldVi(ex.name) === incNameFold)
        );
        if (manualExact) {
          duplicateCount++;
          continue;
        }
      }
    } else if (incCode) {
      // Fallback when incoming exam has courseCode but no classCode
      const sameCode = merged.findIndex(
        (ex) =>
          ex.source !== "manual" &&
          !normalizeClassCode(ex.classCode) &&
          normalizeCourseCode(ex.courseCode) === incCode
      );
      if (sameCode >= 0) matchIdx = sameCode;
    } else {
      // Standalone event without classCode & courseCode
      const exactEvent = merged.findIndex(
        (ex) =>
          !normalizeClassCode(ex.classCode) &&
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
            !normalizeClassCode(ex.classCode) &&
            !normalizeCourseCode(ex.courseCode) &&
            foldVi(ex.name) === incNameFold
        );
        if (sameEventName >= 0) matchIdx = sameEventName;
      }
    }

    if (matchIdx >= 0) {
      const ex = merged[matchIdx];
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
        sameOptional(ex.courseCode, inc.courseCode) &&
        sameOptional(ex.note, inc.note) &&
        ex.name.trim() === inc.name.trim();

      if (unchanged) {
        duplicateCount++;
      } else {
        merged[matchIdx] = {
          ...ex,
          name: inc.name.trim().slice(0, 120),
          classCode: inc.classCode ?? ex.classCode,
          courseCode: inc.courseCode ?? ex.courseCode,
          date: inc.date,
          examTime: inc.examTime ?? ex.examTime,
          room: inc.room ?? ex.room,
          examFormat: inc.examFormat ?? ex.examFormat,
          note: inc.note ?? ex.note,
          source: inc.source,
          kind: inc.kind,
          done: ex.done, // Preserve completion status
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
        classCode: inc.classCode,
        courseCode: inc.courseCode,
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
