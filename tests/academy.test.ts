import assert from "node:assert/strict";
import test from "node:test";
import {
  computeFullGpaReport,
  computeMissingComponentTargets,
  convertUitScore10,
  DEFAULT_UIT_WEIGHTS,
  optimizeGpaTarget,
  verifyAiProposedPlan,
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

test("UIT 790/QĐ-ĐHCNTT conversion & 1-decimal rounding", () => {
  assert.equal(convertUitScore10(7.95).letter, "A");
  assert.equal(convertUitScore10(7.95).point4, 3.5);
  assert.equal(convertUitScore10(9.0).letter, "A+");
  assert.equal(convertUitScore10(5.0).passed, true);
  assert.equal(convertUitScore10(4.9).passed, false);
  assert.equal(convertUitScore10(4.9).letter, "D+");
});

test("UIT credit-weighted GPA, conditional exclusion, and retake highest score", () => {
  const courses: UitCourseRecord[] = [
    makeCourse({ id: "1", courseCode: "IT001", credits: 4, status: "official", locked: true, manualFinal10: 5.5 }), // C (2.0)
    makeCourse({ id: "2", courseCode: "IT001", credits: 4, status: "official", locked: true, manualFinal10: 8.5 }), // A (3.5) retake keeps highest
    makeCourse({ id: "3", courseCode: "MA006", credits: 4, status: "official", locked: true, manualFinal10: 9.2 }), // A+ (4.0)
    makeCourse({ id: "4", courseCode: "PE001", credits: 2, status: "official", locked: true, manualFinal10: 5.0, excludedFromGpa: true }),
  ];
  const report = computeFullGpaReport(courses);
  // Cumulative: (3.5*4 + 4.0*4) / 8 = 3.75 (PE001 excluded, IT001 5.5 deduplicated)
  assert.equal(report.officialCumulative.gpa4, 3.75);
  assert.equal(report.officialCumulative.creditsAttempted, 8);
  assert.equal(report.officialCumulative.excludedCredits, 2);
});

test("Target Optimizer respects locked courses, detects infeasibility, and computes missing components", () => {
  const courses: UitCourseRecord[] = [
    makeCourse({ id: "1", courseCode: "IT001", credits: 4, status: "official", locked: true, manualFinal10: 6.5 }), // B (2.5)
    makeCourse({
      id: "2",
      courseCode: "IT002",
      credits: 4,
      status: "projected",
      locked: false,
      scores: { qt: 8.0, gk: 7.5, th: 8.0, da: null, ck: null },
    }),
  ];
  const feasibleRes = optimizeGpaTarget({ courses, targetGpa4: 2.95, scope: "cumulative" });
  assert.equal(feasibleRes.feasible, true);
  assert.equal(feasibleRes.plans.length, 3);
  assert.ok(feasibleRes.plans[1].proposals[0].missingComponents.length > 0);

  const impossibleRes = optimizeGpaTarget({ courses, targetGpa4: 3.9, scope: "cumulative" });
  assert.equal(impossibleRes.feasible, false);
  assert.ok(impossibleRes.maxPossibleGpa4 < 3.9);

  // Missing weights detection
  const noWeightsCourse = makeCourse({
    id: "3",
    weights: { qt: 0, gk: 0, th: 0, da: 0, ck: 0 },
  });
  assert.equal(computeMissingComponentTargets(noWeightsCourse, 8.0).hasValidWeights, false);

  // AI plan verifier rejects locked course & clamps > 10
  const verified = verifyAiProposedPlan({
    courses,
    proposed: [
      { courseCode: "IT001", targetScore10: 10 },
      { courseCode: "IT002", targetScore10: 12.5 },
    ],
  });
  assert.equal(verified.validProposals.length, 1);
  assert.ok(verified.validProposals[0].targetScore10 <= 10);
  assert.ok(verified.rejectedNotes.length >= 1);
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

test("Custom per-course UIT weights and unconfigured weights (no forced 20-20-20-40)", () => {
  // Unconfigured course (all weights 0) must NOT pretend to have valid weights
  const unconfigured = makeCourse({
    id: "u1",
    courseCode: "SE104",
    weights: { qt: 0, gk: 0, th: 0, da: 0, ck: 0 },
    scores: { qt: 8, gk: null, th: null, da: null, ck: null },
  });
  const missingUnconf = computeMissingComponentTargets(unconfigured, 8.0);
  assert.equal(missingUnconf.hasValidWeights, false);
  assert.equal(missingUnconf.missingComponents.length, 0);

  // Custom evaluation components (e.g., 10% QT + 30% Đồ án + 60% Cuối kỳ)
  const customCourse = makeCourse({
    id: "u2",
    courseCode: "SE104",
    weights: { qt: 0, gk: 0, th: 0, da: 0, ck: 0 },
    customComponents: [
      { id: "c_qt", name: "Quá trình", weight: 10, score: 9.0, isFinal: false },
      { id: "c_da", name: "Đồ án nhóm", weight: 30, score: 8.0, isFinal: false },
      { id: "c_ck", name: "Thi cuối kỳ", weight: 60, score: null, isFinal: true },
    ],
  });
  const missingCustom = computeMissingComponentTargets(customCourse, 8.0);
  assert.equal(missingCustom.hasValidWeights, true);
  assert.equal(missingCustom.missingComponents.length, 1);
  assert.equal(missingCustom.missingComponents[0].key, "c_ck");
  // Known = 0.1*9 + 0.3*8 = 3.3. Need >= 7.951 -> (7.951 - 3.3)/0.6 = 7.75 -> ceil 1-dec = 7.8
  assert.equal(missingCustom.missingComponents[0].neededScore, 7.8);
});
