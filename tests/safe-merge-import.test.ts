import test from "node:test";
import assert from "node:assert/strict";

import {
  applySafeMergeImport,
  classifySafeMergeImportBatch,
  findDuplicateCourseGroups,
  mergeDuplicateCourseGroups,
  normalizeSemesterLabel,
  UNCONFIGURED_UIT_WEIGHTS,
  type ImportCandidateRow,
  type UitCourseRecord,
} from "../src/lib/uitGpaEngine";

test("P0 Safe Merge Import: normalizes semester labels (HK hiện tại, 1/2026-2027, HK1 2026-2027)", () => {
  assert.equal(normalizeSemesterLabel("1/2026-2027", "HK1 2026-2027"), "HK1 2026-2027");
  assert.equal(normalizeSemesterLabel("HK hiện tại", "HK1 2026-2027"), "HK1 2026-2027");
  assert.equal(normalizeSemesterLabel("Học kỳ 1 2026-2027", "HK1 2026-2027"), "HK1 2026-2027");
  assert.equal(normalizeSemesterLabel("2/2026-2027", "HK1 2026-2027"), "HK2 2026-2027");
});

test("P0 Safe Merge Import: preserves extracted grades (MA003 GK=10, MA006 GK=10, SS006 GK=6.5, score 0 vs null)", () => {
  const incoming: ImportCandidateRow[] = [
    {
      semester: "1/2026-2027",
      courseCode: "MA003",
      classCode: "MA003.R12.CTTA",
      name: "Đại số tuyến tính",
      credits: 3,
      qt: null,
      gk: 10,
      th: null,
      da: null,
      ck: null,
      total10: null,
      status: "projected",
    },
    {
      semester: "1/2026-2027",
      courseCode: "MA006",
      classCode: "MA006.R11.CTTA",
      name: "Giải tích",
      credits: 3,
      qt: null,
      gk: 10,
      th: null,
      da: null,
      ck: null,
      total10: null,
      status: "projected",
    },
    {
      semester: "1/2026-2027",
      courseCode: "SS006",
      classCode: "SS006.R11.CTTA",
      name: "Pháp luật đại cương",
      credits: 2,
      qt: 0, // Must preserve 0, NOT convert to null!
      gk: 6.5,
      th: null,
      da: null,
      ck: null,
      total10: null,
      status: "projected",
    },
  ];

  const res = applySafeMergeImport({
    existingCourses: [],
    incomingRows: incoming,
    defaultSemester: "HK1 2026-2027",
    idFactory: (i) => `c_${i}`,
  });

  assert.equal(res.addedCourses.length, 3);
  const ma003 = res.nextCourses.find((c) => c.courseCode === "MA003")!;
  const ma006 = res.nextCourses.find((c) => c.courseCode === "MA006")!;
  const ss006 = res.nextCourses.find((c) => c.courseCode === "SS006")!;

  assert.equal(ma003.semester, "HK1 2026-2027");
  assert.equal(ma003.scores.gk, 10);
  assert.equal(ma003.scores.qt, null);
  assert.equal(ma006.scores.gk, 10);
  assert.equal(ss006.scores.qt, 0);
  assert.equal(ss006.scores.gk, 6.5);

  // Re-importing the exact same image must be idempotent (0 new rows, 0 duplicates)
  const reimport = applySafeMergeImport({
    existingCourses: res.nextCourses,
    incomingRows: incoming,
    defaultSemester: "HK1 2026-2027",
  });
  assert.equal(reimport.addedCourses.length, 0);
  assert.equal(reimport.nextCourses.length, 3);
});

test("P0 Safe Merge Import: fills null cells on existing courses, protects conflicts & locked courses, keeps IT001 LT/TH separate", () => {
  const existing: UitCourseRecord[] = [
    {
      id: "ex_ma003",
      semester: "HK hiện tại",
      courseCode: "MA003",
      classCode: "MA003.R12.CTTA",
      name: "Đại số tuyến tính",
      credits: 3,
      status: "pending",
      locked: false,
      weights: { ...UNCONFIGURED_UIT_WEIGHTS },
      scores: { qt: 8, gk: null, th: null, da: null, ck: null },
    },
    {
      id: "ex_ss006",
      semester: "HK1 2026-2027",
      courseCode: "SS006",
      classCode: "SS006.R11.CTTA",
      name: "Pháp luật đại cương",
      credits: 2,
      status: "projected",
      locked: false,
      weights: { ...UNCONFIGURED_UIT_WEIGHTS },
      scores: { qt: null, gk: 7.0, th: null, da: null, ck: null },
    },
    {
      id: "ex_it001_lt",
      semester: "HK1 2026-2027",
      courseCode: "IT001",
      classCode: "IT001.R11.CTTA",
      name: "Nhập môn lập trình (LT)",
      credits: 3,
      status: "pending",
      locked: false,
      weights: { ...UNCONFIGURED_UIT_WEIGHTS },
      scores: { qt: null, gk: null, th: null, da: null, ck: null },
    },
  ];

  const incoming: ImportCandidateRow[] = [
    // Matches ex_ma003 despite "1/2026-2027" vs "HK hiện tại" -> fills GK=10, keeps QT=8!
    {
      semester: "1/2026-2027",
      courseCode: "MA003",
      classCode: "MA003.R12.CTTA",
      name: "Đại số tuyến tính",
      credits: 3,
      qt: null,
      gk: 10,
      th: null,
      da: null,
      ck: null,
      total10: null,
      status: "projected",
    },
    // Conflicts with ex_ss006 (old GK=7.0 vs incoming GK=6.5) -> default keeps 7.0!
    {
      semester: "1/2026-2027",
      courseCode: "SS006",
      classCode: "SS006.R11.CTTA",
      name: "Pháp luật đại cương",
      credits: 2,
      qt: null,
      gk: 6.5,
      th: null,
      da: null,
      ck: null,
      total10: null,
      status: "projected",
    },
    // Distinct IT001 practice class -> MUST be added as a separate row!
    {
      semester: "1/2026-2027",
      courseCode: "IT001",
      classCode: "IT001.R11.CTTA.2",
      name: "Nhập môn lập trình (TH)",
      credits: 1,
      qt: null,
      gk: null,
      th: 9.0,
      da: null,
      ck: null,
      total10: null,
      status: "projected",
    },
  ];

  const cls = classifySafeMergeImportBatch(existing, incoming, "HK1 2026-2027");
  assert.equal(cls.mergeableRows.length, 1);
  assert.equal(cls.conflictRows.length, 1);
  assert.equal(cls.newRows.length, 1);

  const merged = applySafeMergeImport({
    existingCourses: existing,
    incomingRows: incoming,
    defaultSemester: "HK1 2026-2027",
  });
  assert.equal(merged.nextCourses.length, 4); // 3 existing + 1 IT001 TH
  const ma003 = merged.nextCourses.find((c) => c.id === "ex_ma003")!;
  assert.equal(ma003.scores.qt, 8);
  assert.equal(ma003.scores.gk, 10);

  const ss006 = merged.nextCourses.find((c) => c.id === "ex_ss006")!;
  assert.equal(ss006.scores.gk, 7.0); // Conflict kept old score by default!

  const it001Rows = merged.nextCourses.filter((c) => c.courseCode === "IT001");
  assert.equal(it001Rows.length, 2);
});

test("P0 Duplicate Merge: detects & merges 12-row 36-TC duplicates back to 9-row 27-TC while keeping IT001 LT/TH separate", () => {
  const mk = (id: string, sem: string, code: string, cls: string, cr: number, gk: number | null = null): UitCourseRecord => ({
    id,
    semester: sem,
    courseCode: code,
    classCode: cls,
    name: code,
    credits: cr,
    status: gk !== null ? "projected" : "pending",
    locked: false,
    weights: { ...UNCONFIGURED_UIT_WEIGHTS },
    scores: { qt: null, gk, th: null, da: null, ck: null },
  });

  const twelveRows: UitCourseRecord[] = [
    mk("1", "HK hiện tại", "CS005", "CS005.R11", 1),
    mk("2", "HK hiện tại", "IT001", "IT001.R11.CTTA", 3),
    mk("3", "HK hiện tại", "IT001", "IT001.R11.CTTA.2", 1),
    mk("4", "HK hiện tại", "SS003", "SS003.R11", 2),
    mk("5", "HK hiện tại", "SS006", "SS006.R11.CTTA", 2, null),
    mk("6", "HK hiện tại", "MA003", "MA003.R12.CTTA", 3, null),
    mk("7", "HK hiện tại", "MA006", "MA006.R11.CTTA", 3, null),
    mk("8", "HK hiện tại", "IEL04", "IEL04.R11", 6),
    mk("9", "HK hiện tại", "IEL05", "IEL05.R11", 6),
    // 3 duplicate rows from "1/2026-2027" with scores!
    mk("10", "1/2026-2027", "MA003", "MA003.R12.CTTA", 3, 10),
    mk("11", "1/2026-2027", "MA006", "MA006.R11.CTTA", 3, 10),
    mk("12", "1/2026-2027", "SS006", "SS006.R11.CTTA", 2, 6.5),
  ];

  const groups = findDuplicateCourseGroups(twelveRows, "HK1 2026-2027");
  assert.equal(groups.length, 3); // MA003, MA006, SS006 — NOT IT001!

  const { nextCourses, removedCount } = mergeDuplicateCourseGroups(twelveRows, "HK1 2026-2027");
  assert.equal(removedCount, 3);
  assert.equal(nextCourses.length, 9);
  assert.equal(nextCourses.reduce((s, c) => s + c.credits, 0), 27);
  assert.equal(nextCourses.find((c) => c.courseCode === "MA003")?.scores.gk, 10);
  assert.equal(nextCourses.find((c) => c.courseCode === "MA006")?.scores.gk, 10);
  assert.equal(nextCourses.find((c) => c.courseCode === "SS006")?.scores.gk, 6.5);
  assert.equal(nextCourses.filter((c) => c.courseCode === "IT001").length, 2);
});
