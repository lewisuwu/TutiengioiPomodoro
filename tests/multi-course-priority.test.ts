import test from "node:test";
import assert from "node:assert/strict";
import { buildMultiCourseStrategyReport } from "../src/lib/multiCoursePriorityEngine";
import type { UitCourseRecord } from "../src/lib/uitGpaEngine";

function makeCourse(overrides: Partial<UitCourseRecord>): UitCourseRecord {
  return {
    id: overrides.id ?? "c1",
    semester: overrides.semester ?? "HK1 2026-2027",
    courseCode: overrides.courseCode ?? "IT001",
    name: overrides.name ?? "Nhập môn lập trình",
    credits: overrides.credits ?? 4,
    status: overrides.status ?? "projected",
    locked: overrides.locked ?? false,
    weights: overrides.weights ?? { qt: 20, gk: 20, th: 20, ck: 40, da: 0 },
    scores: overrides.scores ?? { qt: null, gk: null, th: null, ck: null, da: null },
    ...overrides,
  };
}

test("Thiên Cơ Chiến Lược — Multi-course optimization across GPA targets 3.2, 3.5, 3.6, 3.8, 4.0", () => {
  const courses: UitCourseRecord[] = [
    makeCourse({ id: "c1", courseCode: "IT001", name: "NMLT", credits: 4, scores: { qt: 8, gk: 7.5, th: 8, ck: null, da: null } }),
    makeCourse({ id: "c2", courseCode: "MA006", name: "Giải tích", credits: 4, scores: { qt: 7.5, gk: 7, th: 0, ck: null, da: null }, weights: { qt: 20, gk: 30, th: 0, ck: 50, da: 0 } }),
    makeCourse({ id: "c3", courseCode: "IT002", name: "OOP", credits: 4, scores: { qt: 8.5, gk: 8, th: 8.5, ck: null, da: null } }),
    makeCourse({ id: "c4", courseCode: "SS004", name: "Kỹ năng nghề nghiệp", credits: 2, scores: { qt: 8, gk: 8, th: 0, ck: null, da: null }, weights: { qt: 30, gk: 20, th: 0, ck: 50, da: 0 } }),
  ];

  for (const target of [3.2, 3.5, 3.6, 3.8, 4.0]) {
    const rep = buildMultiCourseStrategyReport({ courses, targetGpa4: target });
    assert.equal(rep.targetGpa4, target);
    const bal = rep.strategies.balanced;
    assert.equal(bal.items.length, 4);
    assert.ok(bal.highPriorityItems.length >= 2, `Expected multiple priority courses for target ${target}`);
    assert.equal(bal.creditSummary.totalCredits, 14);
    assert.equal(bal.creditSummary.gpaEligibleCredits, 14);
  }
});

test("Thiên Cơ Chiến Lược — Exemption (M), Non-GPA Required (GDTC), Locked Official, and Failing Risk (C)", () => {
  const courses: UitCourseRecord[] = [
    makeCourse({ id: "ex_m", courseCode: "ENG01", name: "Anh văn 1 (Miễn)", credits: 4, specialGrade: "M", status: "official", locked: true }),
    makeCourse({ id: "ex_pe", courseCode: "PE012", name: "GDTC", credits: 2, excludedFromGpa: true }),
    makeCourse({ id: "locked_hi", courseCode: "IT003", name: "CTDL & GT", credits: 4, status: "official", locked: true, manualFinal10: 7.5 }),
    makeCourse({ id: "fail_low", courseCode: "SS006", name: "Pháp luật ĐC", credits: 2, scores: { qt: 3.5, gk: 3.0, th: 0, ck: null, da: null }, weights: { qt: 30, gk: 20, th: 0, ck: 50, da: 0 } }),
    makeCourse({ id: "no_base", courseCode: "IT004", name: "CSDL", credits: 4, scores: { qt: null, gk: null, th: null, ck: null, da: null } }),
  ];

  const rep = buildMultiCourseStrategyReport({
    courses,
    targetGpa4: 3.6,
    examDaysByCourseKey: { SS006: 3 },
  });

  const bal = rep.strategies.balanced;
  const byId = new Map(bal.items.map((i) => [i.courseId, i]));

  assert.equal(byId.get("ex_m")?.priorityGroup, "EX");
  assert.equal(byId.get("ex_m")?.exemptCategory, "fully_exempt");
  assert.equal(byId.get("ex_m")?.mustStudyForExam, false);

  assert.equal(byId.get("ex_pe")?.priorityGroup, "EX");
  assert.equal(byId.get("ex_pe")?.exemptCategory, "non_gpa_required");
  assert.equal(byId.get("ex_pe")?.mustStudyForExam, true);

  assert.equal(byId.get("locked_hi")?.priorityGroup, "EX");
  assert.equal(byId.get("locked_hi")?.exemptCategory, "locked_final");

  assert.equal(byId.get("fail_low")?.priorityGroup, "C");
  assert.equal(byId.get("fail_low")?.studyUrgency, "critical");

  assert.equal(byId.get("no_base")?.gpaImpact, null);
  assert.equal(byId.get("no_base")?.gpaImpactLabel, "Chưa có điểm nền");

  assert.equal(bal.creditSummary.totalCredits, 16);
  assert.equal(bal.creditSummary.exemptCredits, 4);
  assert.equal(bal.creditSummary.gpaEligibleCredits, 10);
});

test("Thiên Cơ Chiến Lược — Infeasible target GPA never fakes feasibility", () => {
  const courses: UitCourseRecord[] = [
    makeCourse({ id: "c1", courseCode: "IT001", credits: 4, status: "official", locked: true, manualFinal10: 6.0 }),
    makeCourse({ id: "c2", courseCode: "IT002", credits: 4, scores: { qt: 6, gk: 6, th: 6, ck: null, da: null } }),
  ];
  const rep = buildMultiCourseStrategyReport({ courses, targetGpa4: 3.9 });
  assert.equal(rep.feasible, false);
  assert.equal(rep.strategies.balanced.meetsTarget, false);
});
