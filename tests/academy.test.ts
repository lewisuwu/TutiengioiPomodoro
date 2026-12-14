import assert from "node:assert/strict";
import test from "node:test";
import {
  applyAddOnlyImport,
  computeFullGpaReport,
  computeMissingComponentTargets,
  computeRequiredFinalScore,
  convertUitScore10,
  DEFAULT_UIT_WEIGHTS,
  evaluateCourse,
  getEffectiveComponents,
  optimizeGpaTarget,
  round1,
  UNCONFIGURED_UIT_WEIGHTS,
  verifyAiProposedPlan,
  type ImportCandidateRow,
  type UitCourseRecord,
} from "../src/lib/uitGpaEngine";
import {
  checkSlotConflict,
  generateDeterministicStudyPlan,
  validateStudySchedule,
} from "../src/lib/studyPlannerEngine";

function makeCourse(overrides: Partial<UitCourseRecord>): UitCourseRecord {
  return {
    id: overrides.id ?? "c1",
    semester: overrides.semester ?? "HK1 2025-2026",
    courseCode: overrides.courseCode ?? "IT001",
    name: overrides.name ?? "Nhập môn lập trình",
    credits: overrides.credits ?? 4,
    status: overrides.status ?? "projected",
    locked: overrides.locked ?? false,
    weights: overrides.weights ?? { ...DEFAULT_UIT_WEIGHTS },
    scores: overrides.scores ?? { qt: null, gk: null, th: null, da: null, ck: null },
    manualFinal10: overrides.manualFinal10 ?? null,
    ...overrides,
  };
}

test("QA Fixture 1: UIT 790/QĐ-ĐHCNTT mapping & strict [0, 10] rejection", () => {
  const cases: Array<[number, number, string, boolean]> = [
    [2.9, 0.0, "F", false],
    [3.0, 1.0, "D", false],
    [4.0, 1.5, "D+", false],
    [4.9, 1.5, "D+", false],
    [5.0, 2.0, "C", true],
    [6.0, 2.5, "B", true],
    [7.0, 3.0, "B+", true],
    [7.95, 3.5, "A", true],
    [8.0, 3.5, "A", true],
    [8.9, 3.5, "A", true],
    [9.0, 4.0, "A+", true],
    [10.0, 4.0, "A+", true],
  ];
  for (const [s10, pt4, letter, passed] of cases) {
    const res = convertUitScore10(s10);
    assert.equal(res.point4, pt4, `score ${s10} -> point4`);
    assert.equal(res.letter, letter, `score ${s10} -> letter`);
    assert.equal(res.passed, passed, `score ${s10} -> passed`);
  }

  assert.throws(() => convertUitScore10(-0.1), RangeError);
  assert.throws(() => convertUitScore10(10.1), RangeError);
  assert.throws(() => convertUitScore10(Number.NaN), RangeError);
  assert.throws(() => convertUitScore10(Number.POSITIVE_INFINITY), RangeError);
});

test("QA Fixture 2: Partial scores (null vs 0), K=4, max=10, official=null, 0.5-step solver", () => {
  const partialCourse = makeCourse({
    id: "f2",
    status: "official",
    weights: { qt: 20, gk: 20, th: 20, da: 0, ck: 40 },
    scores: { qt: 10, gk: 10, th: null, da: null, ck: null },
  });
  const ev = evaluateCourse(partialCourse);
  assert.equal(ev.knownContribution, 4);
  assert.equal(ev.missingWeightRatio, 0.6);
  assert.equal(ev.minReachable10, 4.0);
  assert.equal(ev.maxReachable10, 10.0);
  assert.equal(ev.officialScore10, null);
  assert.equal(ev.score10, null);

  const solve = computeMissingComponentTargets(partialCourse, 9.0);
  assert.equal(solve.hasValidWeights, true);
  assert.equal(solve.feasible, true);
  assert.equal(solve.isCombination, true);
  assert.ok(Math.abs((solve.requiredMissingAvgRaw ?? 0) - 5 / 0.6) < 1e-9);
  assert.equal(solve.missingComponents.length, 2);

  // Verify 0.5-step combination satisfies round1(K + sum(s_i * w_i)) >= 9.0
  let recomputed = ev.knownContribution;
  for (const mc of solve.missingComponents) {
    assert.ok(mc.neededScore !== null && mc.neededScore >= 0 && mc.neededScore <= 10);
    assert.equal((mc.neededScore * 2) % 1, 0, "must be on 0.5 step");
    recomputed += mc.neededScore * (mc.weightPct / 100);
  }
  assert.ok(round1(recomputed) >= 9.0, `recomputed ${recomputed} rounded ${round1(recomputed)} >= 9.0`);

  // Strict 0 vs null: all 0s is a real score 0.0, NOT null
  const zeroCourse = makeCourse({
    id: "f2_zero",
    status: "official",
    weights: { qt: 20, gk: 20, th: 20, da: 0, ck: 40 },
    scores: { qt: 0, gk: 0, th: 0, da: null, ck: 0 },
  });
  const evZero = evaluateCourse(zeroCourse);
  assert.equal(evZero.officialScore10, 0);
  assert.equal(evZero.letter, "F");
  assert.equal(evZero.point4, 0);
});

test("QA Fixture 3: Decimal half-up simulation (8.55 -> 8.6, A) & no re-rounding official", () => {
  const c = makeCourse({
    id: "f3",
    weights: { qt: 20, gk: 30, th: 0, da: 0, ck: 50 },
    scores: { qt: 8, gk: 9, th: null, da: null, ck: 8.5 },
  });
  const ev = evaluateCourse(c);
  assert.ok(Math.abs((ev.rawScore10 ?? 0) - 8.55) < 1e-9);
  assert.equal(ev.score10, 8.6);
  assert.equal(ev.letter, "A");
  assert.equal(ev.point4, 3.5);
});

test("QA Fixture 4: ĐTBHK vs ĐTBCTL, GDTC/M/I/BL exclusion, and null on 0 denominator", () => {
  const courses: UitCourseRecord[] = [
    makeCourse({ id: "c1", semester: "HK1 2025-2026", courseCode: "IT001", credits: 3, status: "official", locked: true, manualFinal10: 9.0 }),
    makeCourse({ id: "c2", semester: "HK1 2025-2026", courseCode: "MA006", credits: 2, status: "official", locked: true, manualFinal10: 4.0 }),
    makeCourse({ id: "c3", semester: "HK1 2025-2026", courseCode: "PE001", credits: 2, status: "official", locked: true, manualFinal10: 8.0, excludedFromGpa: true }),
    makeCourse({ id: "c4", semester: "HK1 2025-2026", courseCode: "EN001", credits: 4, status: "official", locked: true, specialGrade: "M" }),
    makeCourse({ id: "c5", semester: "HK1 2025-2026", courseCode: "IT003", credits: 4, status: "official", locked: true, specialGrade: "I" }),
    makeCourse({ id: "c6", semester: "HK1 2025-2026", courseCode: "IT004", credits: 3, status: "official", locked: true, specialGrade: "BL" }),
  ];

  const report = computeFullGpaReport(courses);
  // ĐTBHK: (9*3 + 4*2)/5 = 35/5 = 7.00; scale 4: (4.0*3 + 1.5*2)/5 = 15/5 = 3.00
  assert.equal(report.semesters[0].official.gpa10, 7.0);
  assert.equal(report.semesters[0].official.gpa4, 3.0);
  assert.equal(report.semesters[0].official.creditsAttempted, 5);
  assert.equal(report.semesters[0].official.excludedCredits, 13);

  // ĐTBCTL (only passed): only IT001 (3 TC, 9.0 -> 4.0)
  assert.equal(report.officialDtbctl.gpa4, 4.0);
  assert.equal(report.officialDtbctl.gpa10, 9.0);
  assert.equal(report.officialDtbctl.creditsAttempted, 3);
  assert.equal(report.officialDtbctl.creditsPassed, 3);

  // Zero denominator returns null
  const emptyReport = computeFullGpaReport([
    makeCourse({ id: "e1", courseCode: "PE001", credits: 2, excludedFromGpa: true, status: "official", manualFinal10: 7.0 }),
  ]);
  assert.equal(emptyReport.officialDtbc.gpa4, null);
  assert.equal(emptyReport.officialDtbc.gpa10, null);
  assert.equal(emptyReport.officialDtbctl.gpa4, null);
});

test("QA Fixture 5: Retake (HK1=4, HK2=8) keeps per-semester ĐTBHK & highest for ĐTBC/ĐTBCTL", () => {
  const courses: UitCourseRecord[] = [
    makeCourse({ id: "r1", semester: "HK1 2025-2026", courseCode: "IT002", credits: 3, status: "official", locked: true, manualFinal10: 4.0 }),
    makeCourse({ id: "r2", semester: "HK2 2025-2026", courseCode: "IT002", credits: 3, status: "official", locked: true, manualFinal10: 8.0, isRetake: true }),
  ];
  const report = computeFullGpaReport(courses);
  const hk1 = report.semesters.find((s) => s.semester === "HK1 2025-2026");
  const hk2 = report.semesters.find((s) => s.semester === "HK2 2025-2026");
  assert.equal(hk1?.official.gpa4, 1.5);
  assert.equal(hk2?.official.gpa4, 3.5);
  assert.equal(report.officialDtbc.gpa4, 3.5);
  assert.equal(report.officialDtbc.creditsAttempted, 3);
  assert.equal(report.officialDtbctl.gpa4, 3.5);
  assert.equal(report.officialDtbctl.creditsAttempted, 3);
});

test("QA Fixture 6: 6 sample courses (16 TC), raw vs display GPA, and raw-threshold DP optimizer", () => {
  const baseCourses: UitCourseRecord[] = [
    makeCourse({ id: "s1", courseCode: "IT001", name: "NMLT", credits: 4, manualFinal10: 9 }),
    makeCourse({ id: "s2", courseCode: "SS006", name: "Tư tưởng HCM", credits: 2, manualFinal10: 8 }),
    makeCourse({ id: "s3", courseCode: "SS007", name: "Pháp luật", credits: 2, manualFinal10: 8 }),
    makeCourse({ id: "s4", courseCode: "MA006", name: "Giải tích", credits: 4, manualFinal10: 8 }),
    makeCourse({ id: "s5", courseCode: "CS005", name: "Giới thiệu KHMT", credits: 1, manualFinal10: 9 }),
    makeCourse({ id: "s6", courseCode: "MA003", name: "Đại số", credits: 3, manualFinal10: 8 }),
  ];

  const r0 = computeFullGpaReport(baseCourses);
  assert.equal(r0.projectedDtbc.creditsAttempted, 16);
  assert.ok(Math.abs((r0.projectedDtbc.rawGpa4 ?? 0) - 3.65625) < 1e-9);
  assert.equal(r0.projectedDtbc.gpa4, 3.66);
  assert.equal(r0.projectedDtbc.gpa10, 8.31);

  // Raise HCM (2) + Đại số (3) to 9 -> 3.8125
  const r1 = computeFullGpaReport(
    baseCourses.map((c) => (c.id === "s2" || c.id === "s6" ? { ...c, manualFinal10: 9 } : c))
  );
  assert.ok(Math.abs((r1.projectedDtbc.rawGpa4 ?? 0) - 3.8125) < 1e-9);

  // Also raise Pháp luật (2) to 9 -> 3.875
  const r2 = computeFullGpaReport(
    baseCourses.map((c) => (c.id === "s2" || c.id === "s6" || c.id === "s3" ? { ...c, manualFinal10: 9 } : c))
  );
  assert.ok(Math.abs((r2.projectedDtbc.rawGpa4 ?? 0) - 3.875) < 1e-9);

  // All 9 -> 4.0
  const r3 = computeFullGpaReport(baseCourses.map((c) => ({ ...c, manualFinal10: 9 })));
  assert.equal(r3.projectedDtbc.rawGpa4, 4.0);

  // DP Optimizer default raw-GPA mode: target 3.66 must produce rawGpa4 >= 3.66 (not rely on 3.65625 rounding)
  const opt = optimizeGpaTarget({ courses: baseCourses, targetGpa4: 3.66, scope: "dtbc" });
  assert.equal(opt.feasible, true);
  assert.equal(opt.matchMode, "raw");
  const safePlan = opt.plans.find((p) => p.id === "safe")!;
  assert.equal(safePlan.meetsTarget, true);
  assert.ok((safePlan.achievedRawGpa4 ?? 0) >= 3.66 - 1e-9);
});

test("QA Fixture 7: Weight validation, summer semester merge, locked courses, and AI verifier", () => {
  // Weights != 100% or CK=0 or missing TH when hasPracticeCredits
  const badSum = makeCourse({ id: "w1", weights: { qt: 20, gk: 20, th: 20, da: 0, ck: 35 } });
  assert.equal(getEffectiveComponents(badSum).hasValidWeights, false);

  const noCk = makeCourse({ id: "w2", weights: { qt: 50, gk: 50, th: 0, da: 0, ck: 0 } });
  assert.equal(getEffectiveComponents(noCk).hasValidWeights, false);

  const missingTh = makeCourse({
    id: "w3",
    hasPracticeCredits: true,
    weights: { qt: 20, gk: 30, th: 0, da: 0, ck: 50 },
  });
  assert.equal(getEffectiveComponents(missingTh).hasValidWeights, false);

  const unconfigured = makeCourse({ id: "w4", weights: { ...UNCONFIGURED_UIT_WEIGHTS } });
  assert.equal(computeMissingComponentTargets(unconfigured, 8.0).hasValidWeights, false);

  // Custom weights (10% QT + 30% DA + 60% CK) -> single missing CK solved on 0.5 step
  const customCourse = makeCourse({
    id: "u2",
    courseCode: "SE104",
    weights: { ...UNCONFIGURED_UIT_WEIGHTS },
    customComponents: [
      { id: "c_qt", name: "Quá trình", weight: 10, score: 9.0, isFinal: false },
      { id: "c_da", name: "Đồ án nhóm", weight: 30, score: 8.0, isFinal: false },
      { id: "c_ck", name: "Thi cuối kỳ", weight: 60, score: null, isFinal: true },
    ],
  });
  const missingCustom = computeMissingComponentTargets(customCourse, 8.0);
  assert.equal(missingCustom.hasValidWeights, true);
  assert.equal(missingCustom.missingComponents.length, 1);
  // K = 3.3, CK=7.5 -> 3.3+4.5=7.8; CK=8.0 -> 3.3+4.8=8.1 >= 8.0 -> 0.5 step requires 8.0!
  assert.equal(missingCustom.missingComponents[0].neededScore, 8.0);
  assert.equal(computeRequiredFinalScore(customCourse, 8.0).required, 8.0);

  // Summer semester merges into previous main semester for ĐTBHK
  const summerReport = computeFullGpaReport([
    makeCourse({ id: "m1", semester: "HK2 2025-2026", courseCode: "IT001", credits: 4, status: "official", manualFinal10: 8.0 }),
    makeCourse({ id: "m2", semester: "HK Hè 2025-2026", courseCode: "IT002", credits: 4, status: "official", manualFinal10: 9.0 }),
  ]);
  assert.equal(summerReport.semesters.length, 1);
  assert.equal(summerReport.semesters[0].semester, "HK2 2025-2026");
  assert.deepEqual(summerReport.semesters[0].mergedSummerSemesters, ["HK Hè 2025-2026"]);
  assert.equal(summerReport.semesters[0].official.gpa4, 3.75);

  // Impossible target & AI verifier rejects locked courses & out-of-range
  const lockedSet: UitCourseRecord[] = [
    makeCourse({ id: "l1", courseCode: "IT001", credits: 4, status: "official", locked: true, manualFinal10: 6.5 }),
    makeCourse({ id: "l2", courseCode: "IT002", credits: 4, status: "projected", locked: false, scores: { qt: 8.0, gk: 7.5, th: 8.0, da: null, ck: null } }),
  ];
  const impossible = optimizeGpaTarget({ courses: lockedSet, targetGpa4: 3.9, scope: "dtbc" });
  assert.equal(impossible.feasible, false);
  assert.ok((impossible.maxPossibleGpa4 ?? 0) < 3.9);

  const verified = verifyAiProposedPlan({
    courses: lockedSet,
    proposed: [
      { courseCode: "IT001", targetScore10: 10 },
      { courseCode: "IT002", targetScore10: 12.5 },
    ],
  });
  assert.equal(verified.validProposals.length, 0);
  const valid = verifyAiProposedPlan({courses:lockedSet,proposed:[{courseCode:"IT002",targetScore10:8}]});
  assert.equal(valid.validProposals.length, 1);
  assert.equal(valid.validProposals[0].targetScore10, 8);
  assert.equal(valid.verifiedRawGpa4, 3);
  assert.ok(verified.rejectedNotes.length >= 2);
});

test("Study Planner avoids official classes, sleep hours, and respects freeHoursPerDay", () => {
  const sleepConflict = checkSlotConflict({
    dayOfWeek: 1,
    startMin: 23 * 60 + 15,
    endMin: 23 * 60 + 45,
    blockedSlots: [],
    sleepStart: "23:00",
    sleepEnd: "06:30",
  });
  assert.equal(sleepConflict.conflict, true);

  const classConflict = checkSlotConflict({
    dayOfWeek: 1,
    startMin: 8 * 60,
    endMin: 9 * 60,
    blockedSlots: [
      { id: "b1", label: "IT001", dayOfWeek: 1, startTime: "07:30", endTime: "11:30", kind: "class", locked: true },
    ],
    sleepStart: "23:00",
    sleepEnd: "06:30",
  });
  assert.equal(classConflict.conflict, true);

  const courses: UitCourseRecord[] = [
    makeCourse({ id: "1", courseCode: "IT001", name: "NMLT", credits: 4, targetScore10: 8.5 }),
    makeCourse({ id: "2", courseCode: "MA006", name: "Giải tích", credits: 4, targetScore10: 8.0 }),
  ];

  const gen = generateDeterministicStudyPlan({
    courses,
    examDeadlines: [{ id: "e1", name: "NMLT", courseCode: "IT001", date: "2026-12-20", done: false }],
    todayVn: "2026-12-14",
    mode: "balanced",
    freeHoursPerDay: 3,
    preferredWindows: ["evening", "afternoon"],
    sleepStart: "23:00",
    sleepEnd: "06:30",
    blockedSlots: [
      { id: "b1", label: "IT001", dayOfWeek: 1, startTime: "18:00", endTime: "20:00", kind: "class", locked: true },
    ],
  });
  assert.ok(gen.sessions.length > 0);
  const val = validateStudySchedule({
    sessions: gen.sessions,
    blockedSlots: [
      { id: "b1", label: "IT001", dayOfWeek: 1, startTime: "18:00", endTime: "20:00", kind: "class", locked: true },
    ],
    sleepStart: "23:00",
    sleepEnd: "06:30",
    freeHoursPerDay: 3,
  });
  assert.equal(val.valid, true);
});

test("V1.1 Section 8.4: Non-centralized final project course in GPA & Study Planner (no fake exam date)", () => {
  const projectCourse = makeCourse({
    id: "p1",
    courseCode: "SE104",
    name: "Nhập môn CNPM",
    credits: 4,
    assessmentType: "project",
    // No assessmentDeadline and no examDeadlines -> must NOT fabricate a fake exam date
    weights: { qt: 20, gk: 0, th: 30, da: 0, ck: 50 },
    scores: { qt: 9.0, gk: null, th: 8.5, da: null, ck: null },
  });

  const opt = optimizeGpaTarget({ courses: [projectCourse], targetGpa4: 3.5, scope: "dtbc" });
  assert.equal(opt.feasible, true);
  // Missing components must ONLY include positive-weight missing cells (CK), NOT 0%-weight GK or DA
  const balancedProp = opt.plans.find((p) => p.id === "balanced")!.proposals[0];
  assert.equal(balancedProp.missingComponents.length, 1);
  assert.equal(balancedProp.missingComponents[0].key, "ck");

  const plan = generateDeterministicStudyPlan({
    courses: [projectCourse],
    examDeadlines: [], // Not in centralized exam schedule
    todayVn: "2026-12-14",
    mode: "balanced",
    freeHoursPerDay: 2,
    preferredWindows: ["evening"],
    sleepStart: "23:00",
    sleepEnd: "06:30",
    blockedSlots: [],
  });
  assert.ok(plan.sessions.length > 0, "Non-centralized course must still be scheduled in Study Planner");
  assert.equal(plan.sessions[0].daysToExam, null, "Must not fabricate a fake exam date");
});

test("V1.1 Section 8.4: Multi-image ADD-ONLY import (A:6 -> B:+2/3old -> C:+1/diffScore -> re-import C idempotent)", () => {
  const mkRow = (
    courseCode: string,
    overrides: Partial<ImportCandidateRow> = {}
  ): ImportCandidateRow => ({
    semester: overrides.semester ?? "HK1 2025-2026",
    courseCode,
    classCode: overrides.classCode,
    name: overrides.name ?? `Môn ${courseCode}`,
    credits: overrides.credits ?? 3,
    qt: overrides.qt ?? null,
    gk: overrides.gk ?? null,
    th: overrides.th ?? null,
    da: overrides.da ?? null,
    ck: overrides.ck ?? null,
    total10: overrides.total10 ?? null,
    status: overrides.status ?? "pending",
    sourceImage: overrides.sourceImage ?? "img.png",
  });

  // Image A: 6 courses (even if image has scores, ADD-ONLY leaves new scores null)
  const imgA: ImportCandidateRow[] = [
    mkRow("IT001", { total10: 9.0, sourceImage: "A.png" }),
    mkRow("IT002", { total10: 8.0, sourceImage: "A.png" }),
    mkRow("MA006", { sourceImage: "A.png" }),
    mkRow("MA003", { sourceImage: "A.png" }),
    mkRow("SS006", { sourceImage: "A.png" }),
    mkRow("SS007", { sourceImage: "A.png" }),
  ];
  const stepA = applyAddOnlyImport([], imgA, (i) => `a_${i}`);
  assert.equal(stepA.nextCourses.length, 6);
  assert.equal(stepA.addedCourses.length, 6);
  for (const c of stepA.nextCourses) {
    assert.equal(c.manualFinal10, null);
    assert.equal(c.scores.ck, null);
  }

  // User enters real score 0 on IT001 and 8.5 on IT002
  const afterUserEdit = stepA.nextCourses.map((c) =>
    c.courseCode === "IT001"
      ? { ...c, scores: { ...c.scores, qt: 0 }, manualFinal10: 0, status: "official" as const, locked: true }
      : c.courseCode === "IT002"
        ? { ...c, manualFinal10: 8.5, status: "official" as const, locked: true }
        : c
  );

  // Image B: 2 new courses + 3 existing courses (with different/empty scores) -> total 8, old unchanged, new null
  const imgB: ImportCandidateRow[] = [
    mkRow("IT001", { total10: 9.5, sourceImage: "B.png" }),
    mkRow("IT002", { total10: null, sourceImage: "B.png" }),
    mkRow("MA006", { sourceImage: "B.png" }),
    mkRow("CS005", { total10: 9.0, sourceImage: "B.png" }),
    mkRow("SE104", { sourceImage: "B.png" }),
  ];
  const stepB = applyAddOnlyImport(afterUserEdit, imgB, (i) => `b_${i}`);
  assert.equal(stepB.nextCourses.length, 8);
  assert.equal(stepB.addedCourses.length, 2);
  assert.equal(stepB.classification.existingSkipped.length, 3);
  // Real score 0 and 8.5 preserved; missing old courses (MA003, SS006, SS007) not deleted
  const it001 = stepB.nextCourses.find((c) => c.courseCode === "IT001")!;
  const it002 = stepB.nextCourses.find((c) => c.courseCode === "IT002")!;
  assert.equal(it001.manualFinal10, 0);
  assert.equal(it001.scores.qt, 0);
  assert.equal(it002.manualFinal10, 8.5);
  assert.equal(stepB.nextCourses.find((c) => c.courseCode === "CS005")!.manualFinal10, null);

  // Image C: different score on existing + 1 new course with score + duplicate in same batch -> total 9
  const imgC: ImportCandidateRow[] = [
    mkRow("IT002", { total10: 6.0, sourceImage: "C.png" }),
    mkRow("PH002", { total10: 8.5, sourceImage: "C.png" }),
    mkRow("PH002", { total10: 8.5, sourceImage: "C_dup.png" }), // duplicate in same batch
  ];
  const stepC = applyAddOnlyImport(stepB.nextCourses, imgC, (i) => `c_${i}`);
  assert.equal(stepC.nextCourses.length, 9);
  assert.equal(stepC.addedCourses.length, 1);
  assert.equal(stepC.classification.batchDuplicates.length, 1);
  assert.equal(stepC.nextCourses.find((c) => c.courseCode === "PH002")!.manualFinal10, null);
  assert.equal(stepC.nextCourses.find((c) => c.courseCode === "IT002")!.manualFinal10, 8.5);

  // Re-import C -> idempotent (0 added, no changes)
  const stepC2 = applyAddOnlyImport(stepC.nextCourses, imgC, (i) => `c2_${i}`);
  assert.equal(stepC2.addedCourses.length, 0);
  assert.equal(stepC2.nextCourses.length, 9);

  // Same courseCode in a DIFFERENT semester is NOT merged with old semester
  const diffSem = applyAddOnlyImport(
    stepC.nextCourses,
    [mkRow("IT001", { semester: "HK2 2025-2026", sourceImage: "D.png" })],
    (i) => `d_${i}`
  );
  assert.equal(diffSem.addedCourses.length, 1);
  assert.equal(diffSem.nextCourses.length, 10);
});

test("P0 Hotfix: Centralized Gemini client normalizes models/ prefix, handles 404/429 without cascade, and bounds 503 retry", async () => {
  const {
    buildGeminiGenerateUrl,
    callGeminiGenerateContent,
    normalizeGeminiModelId,
    resetGeminiRouterHealth,
  } = await import("../src/lib/geminiClient");

  // Prevent models/models/ 404
  assert.equal(normalizeGeminiModelId("models/gemini-2.5-flash-lite"), "gemini-2.5-flash-lite");
  assert.equal(normalizeGeminiModelId("  /models/gemini-2.5-flash  "), "gemini-2.5-flash");
  assert.equal(
    buildGeminiGenerateUrl("models/gemini-2.5-flash-lite"),
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent"
  );

  const prevKey = process.env.GEMINI_API_KEY;
  const prevAuto = process.env.GEMINI_AUTO_ROUTING;
  process.env.GEMINI_API_KEY = "test-placeholder-key";
  process.env.GEMINI_AUTO_ROUTING = "false";
  try {
    // 404 must NOT retry when auto-routing is disabled
    let calls404 = 0;
    const res404 = await callGeminiGenerateContent({
      tier: "lite",
      body: { contents: [] },
      fetchImpl: (async () => {
        calls404++;
        return new Response("Not Found", { status: 404 });
      }) as typeof fetch,
    });
    assert.equal(res404.ok, false);
    assert.equal(res404.status, 404);
    assert.equal(res404.errorCode, "NOT_FOUND");
    assert.equal(calls404, 1);

    // 429 must NOT retry when auto-routing is disabled
    resetGeminiRouterHealth(); // Independent transport case after a 404 cooldown.
    let calls429 = 0;
    const res429 = await callGeminiGenerateContent({
      tier: "lite",
      body: { contents: [] },
      fetchImpl: (async () => {
        calls429++;
        return new Response("Quota", { status: 429 });
      }) as typeof fetch,
    });
    assert.equal(res429.ok, false);
    assert.equal(res429.status, 429);
    assert.equal(res429.errorCode, "ALL_MODELS_EXHAUSTED");
    assert.equal(calls429, 1);

    // 503 retries bounded (1 initial + 1 retry when maxRetries503=1) then succeeds
    resetGeminiRouterHealth(); // Independent transport case after a 429 cooldown.
    let calls503 = 0;
    const res503 = await callGeminiGenerateContent({
      tier: "lite",
      body: { contents: [] },
      maxRetries503: 1,
      fetchImpl: (async () => {
        calls503++;
        if (calls503 === 1) return new Response("Busy", { status: 503 });
        return new Response(
          JSON.stringify({ candidates: [{ content: { parts: [{ text: "ok" }] } }] }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }) as typeof fetch,
    });
    assert.equal(res503.ok, true);
    assert.equal(res503.text, "ok");
    assert.equal(calls503, 2);
  } finally {
    if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevKey;
    if (prevAuto === undefined) delete process.env.GEMINI_AUTO_ROUTING;
    else process.env.GEMINI_AUTO_ROUTING = prevAuto;
  }
});
