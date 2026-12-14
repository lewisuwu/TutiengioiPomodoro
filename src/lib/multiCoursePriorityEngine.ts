/**
 * Thiên Cơ Chiến Lược — Multi-Course GPA Priority & Accumulated Credit Engine
 *
 * 100% deterministic local engine:
 * - Replaces single-course recommendation with full multi-course priority grouping (S / A / B / C / EX).
 * - Integrates Course Exemption (M / BL) and Non-GPA Required courses (GDTC / GDQP-AN) without double-counting credits.
 * - Computes exact Dynamic GPA Impact: credits * (newPoint4 - currentPoint4) / totalEligibleCredits
 *   (never defaults missing score to 0; never sums deltas across different baselines).
 * - Preserves NMLT theory/practice as separate records without merging or mutating course rows.
 * - Zero Gemini API calls on input changes.
 */

import {
  computeFullGpaReport,
  convertUitScore10,
  optimizeGpaTarget,
  type EvaluatedCourse,
  type OptimizerPlan,
  type UitCourseRecord,
  type UitLetterGrade,
} from "./uitGpaEngine";

export type PriorityGroup = "S" | "A" | "B" | "C" | "EX";
export type StrategyId = "safe" | "balanced" | "breakthrough";
export type StudyUrgency = "critical" | "high" | "medium" | "low" | "none";
export type AchievabilityLevel = "high" | "medium" | "low" | "impossible" | "unknown";
export type EffortLevel = "high" | "medium" | "low" | "none";
export type ExemptCategory = "none" | "fully_exempt" | "non_gpa_required" | "locked_final";

export interface CreditSummary {
  totalCredits: number;
  officialAccumulatedCredits: number;
  projectedAccumulatedCredits: number;
  exemptCredits: number;
  gpaEligibleCredits: number;
  missingCredits: number;
}

export interface CoursePriorityItem {
  courseId: string;
  courseCode: string;
  classCode?: string;
  name: string;
  semester: string;
  credits: number;
  priorityGroup: PriorityGroup;
  exemptCategory: ExemptCategory;
  currentScore10: number | null;
  currentLetter: UitLetterGrade | null;
  currentPoint4: number | null;
  targetScore10: number | null;
  targetLetter: UitLetterGrade | null;
  targetPoint4: number | null;
  requiredComponentScore: number | null;
  /** Exact GPA delta from current grade point to target grade point; null if no baseline score exists. */
  gpaImpact: number | null;
  gpaImpactLabel: string;
  daysToExam: number | null;
  deadlineIso: string | null;
  studyUrgency: StudyUrgency;
  achievability: AchievabilityLevel;
  requiredEffort: EffortLevel;
  reason: string;
  editable: boolean;
  mustStudyForExam: boolean;
}

export interface StrategyBundle {
  id: StrategyId;
  title: string;
  description: string;
  projectedGpa4: number | null;
  projectedRawGpa4: number | null;
  projectedGpa10: number | null;
  targetGpa4: number;
  gapToTarget: number | null;
  feasible: boolean;
  meetsTarget: boolean;
  creditSummary: CreditSummary;
  counts: {
    needAPlus: number;
    needA: number;
    needMaintain: number;
    needPass: number;
    exemptCount: number;
    groupS: number;
    groupA: number;
    groupB: number;
    groupC: number;
    groupEX: number;
  };
  items: CoursePriorityItem[];
  highPriorityItems: CoursePriorityItem[];
  sourcePlan?: OptimizerPlan;
}

export interface MultiCourseStrategyReport {
  targetGpa4: number;
  scope: "cumulative" | string;
  feasible: boolean;
  maxPossibleGpa4: number | null;
  reason: string;
  strategies: Record<StrategyId, StrategyBundle>;
  creditSummary: CreditSummary;
}

const PRIORITY_ORDER: Record<PriorityGroup, number> = {
  S: 0,
  A: 1,
  C: 2,
  B: 3,
  EX: 4,
};

const URGENCY_ORDER: Record<StudyUrgency, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
  none: 4,
};

function normCourseKey(c: UitCourseRecord): string {
  return (c.equivalentCourseCode || c.courseCode || c.id).trim().toUpperCase().replace(/\s+/g, "");
}

/**
 * Computes deduplicated Accumulated Credit Summary without double-counting retakes,
 * excluding non-GPA courses from GPA denominator, and counting confirmed exempt credits (M/BL)
 * only in accumulated/exempt credits (never assigning 10 or A+).
 */
export function computeCreditSummary(params: {
  courses: UitCourseRecord[];
  evaluatedById: Record<string, EvaluatedCourse>;
  projectedTargetById?: Record<string, number>;
}): CreditSummary {
  const { courses, evaluatedById, projectedTargetById } = params;

  // Deduplicate by course identity (keep highest credit / passed status, preserve NMLT theory/practice if distinct classCodes)
  const byKey = new Map<
    string,
    {
      credits: number;
      officialPassed: boolean;
      projectedPassed: boolean;
      exempt: boolean;
      gpaEligible: boolean;
    }
  >();

  for (const c of courses) {
    const ev = evaluatedById[c.id];
    const baseKey = normCourseKey(c);
    // Keep separate rows if same courseCode has distinct classCode (e.g. NMLT lý thuyết vs thực hành)
    const key = c.classCode ? `${baseKey}::${c.classCode.trim().toUpperCase()}` : baseKey;
    const isExempt = c.specialGrade === "M" || c.specialGrade === "BL";
    const isExcluded = Boolean(c.excludedFromGpa || c.specialGrade);
    const minPass = c.minPassScore10 ?? 5.0;

    const officialPassed =
      isExempt ||
      (c.status === "official" && ev?.officialScore10 !== null && ev.officialScore10 >= minPass);

    const target10 = projectedTargetById?.[c.id];
    const effectiveProj = target10 ?? ev?.score10 ?? null;
    const projectedPassed =
      officialPassed ||
      (effectiveProj !== null && effectiveProj >= minPass) ||
      (c.excludedFromGpa === true && !c.specialGrade && c.status !== "official");

    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, {
        credits: c.credits,
        officialPassed,
        projectedPassed,
        exempt: isExempt,
        gpaEligible: !isExcluded,
      });
    } else {
      prev.officialPassed = prev.officialPassed || officialPassed;
      prev.projectedPassed = prev.projectedPassed || projectedPassed;
      prev.exempt = prev.exempt || isExempt;
      prev.gpaEligible = prev.gpaEligible || !isExcluded;
      prev.credits = Math.max(prev.credits, c.credits);
    }
  }

  let totalCredits = 0;
  let officialAccumulatedCredits = 0;
  let projectedAccumulatedCredits = 0;
  let exemptCredits = 0;
  let gpaEligibleCredits = 0;

  for (const entry of byKey.values()) {
    totalCredits += entry.credits;
    if (entry.exempt) exemptCredits += entry.credits;
    if (entry.officialPassed) officialAccumulatedCredits += entry.credits;
    if (entry.projectedPassed) projectedAccumulatedCredits += entry.credits;
    if (entry.gpaEligible) gpaEligibleCredits += entry.credits;
  }

  const missingCredits = Math.max(0, totalCredits - projectedAccumulatedCredits);

  return {
    totalCredits,
    officialAccumulatedCredits,
    projectedAccumulatedCredits,
    exemptCredits,
    gpaEligibleCredits,
    missingCredits,
  };
}

function computeUrgency(daysToExam: number | null, isFailingRisk: boolean): StudyUrgency {
  if (daysToExam !== null) {
    if (daysToExam <= 5 || (isFailingRisk && daysToExam <= 10)) return "critical";
    if (daysToExam <= 14) return "high";
    if (daysToExam <= 30) return "medium";
    return "low";
  }
  return isFailingRisk ? "high" : "low";
}

function computeAchievability(
  requiredComp: number | null,
  maxReachable10: number,
  target10: number | null
): AchievabilityLevel {
  if (target10 === null) return "unknown";
  if (target10 > maxReachable10 + 0.001) return "impossible";
  if (requiredComp === null) return "unknown";
  if (requiredComp > 10.0) return "impossible";
  if (requiredComp <= 7.5) return "high";
  if (requiredComp <= 8.5) return "medium";
  return "low";
}

function computeEffort(
  currentScore10: number | null,
  targetScore10: number | null,
  missingWeightRatio: number
): EffortLevel {
  if (targetScore10 === null || missingWeightRatio <= 0) return "none";
  if (currentScore10 === null) {
    if (targetScore10 >= 8.5) return "high";
    if (targetScore10 >= 7.0) return "medium";
    return "low";
  }
  const gap = targetScore10 - currentScore10;
  if (gap >= 1.5 || targetScore10 >= 9.0) return "high";
  if (gap >= 0.5 || targetScore10 >= 8.0) return "medium";
  return "low";
}

/**
 * Main entry point: computes Multi-Course GPA Priority Optimizer across all 3 strategies
 * (An toàn / Cân bằng / Bứt phá) with full credit awareness and exact GPA impact.
 */
export function buildMultiCourseStrategyReport(params: {
  courses: UitCourseRecord[];
  targetGpa4: number;
  scope?: "cumulative" | string;
  examDaysByCourseKey?: Record<string, number>;
  examDateByCourseKey?: Record<string, string>;
}): MultiCourseStrategyReport {
  const { courses, targetGpa4, examDaysByCourseKey = {}, examDateByCourseKey = {} } = params;
  const scope = params.scope ?? "cumulative";

  const report = computeFullGpaReport(courses);
  const optimizer = optimizeGpaTarget({
    courses,
    targetGpa4,
    scope,
    examDaysByCourseKey,
  });

  const baseCredits = computeCreditSummary({
    courses,
    evaluatedById: report.evaluatedById,
  });

  const totalEligibleCredits = Math.max(
    1,
    scope === "cumulative"
      ? baseCredits.gpaEligibleCredits
      : courses
          .filter((c) => c.semester === scope && !c.excludedFromGpa && !c.specialGrade)
          .reduce((acc, c) => acc + c.credits, 0)
  );

  const strategyMeta: Record<StrategyId, { title: string; description: string }> = {
    safe: {
      title: "An toàn",
      description: "Ưu tiên khả năng hoàn thành, hạn chế mục tiêu quá cao và giảm rủi ro rớt môn.",
    },
    balanced: {
      title: "Cân bằng",
      description: "Tối ưu tổ hợp điểm giữa các môn theo tín chỉ, điểm cần đạt và công sức hợp lý.",
    },
    breakthrough: {
      title: "Bứt phá",
      description: "Tận dụng tối đa các môn có thể đạt A/A+ để nâng GPA; hiển thị rõ yêu cầu và rủi ro.",
    },
  };

  const strategies = {} as Record<StrategyId, StrategyBundle>;

  for (const sid of ["safe", "balanced", "breakthrough"] as StrategyId[]) {
    const plan = optimizer.plans.find((p) => p.id === sid);
    const proposalById = new Map(
      (plan?.proposals ?? []).map((p) => [p.courseId, p])
    );

    const projectedTargetById: Record<string, number> = {};
    for (const p of plan?.proposals ?? []) {
      projectedTargetById[p.courseId] = p.targetScore10;
    }

    const creditSummary = computeCreditSummary({
      courses,
      evaluatedById: report.evaluatedById,
      projectedTargetById,
    });

    const items: CoursePriorityItem[] = courses.map((c) => {
      const ev = report.evaluatedById[c.id];
      const prop = proposalById.get(c.id);
      const codeKey = normCourseKey(c);
      const daysToExam =
        examDaysByCourseKey[codeKey] ??
        (c.classCode ? examDaysByCourseKey[c.classCode.trim().toUpperCase()] : undefined) ??
        null;
      const deadlineIso =
        c.assessmentDeadline ??
        examDateByCourseKey[codeKey] ??
        (c.classCode ? examDateByCourseKey[c.classCode.trim().toUpperCase()] : undefined) ??
        null;

      const isFullyExempt = c.specialGrade === "M" || c.specialGrade === "BL";
      const isNonGpaRequired = Boolean(c.excludedFromGpa) && !isFullyExempt;
      const isLockedFinal =
        !isFullyExempt &&
        !isNonGpaRequired &&
        (c.locked ||
          c.status === "official" ||
          Boolean(ev && ev.hasValidWeights && ev.missingWeightRatio <= 0 && ev.officialScore10 !== null));

      const exemptCategory: ExemptCategory = isFullyExempt
        ? "fully_exempt"
        : isNonGpaRequired
          ? "non_gpa_required"
          : isLockedFinal
            ? "locked_final"
            : "none";

      const currentScore10 = ev?.score10 ?? ev?.currentPace10 ?? null;
      const currentGrade = currentScore10 !== null ? convertUitScore10(currentScore10) : null;
      const currentPoint4 = ev?.point4 ?? currentGrade?.point4 ?? null;
      const currentLetter = ev?.letter ?? currentGrade?.letter ?? null;

      const targetScore10 = prop?.targetScore10 ?? ev?.score10 ?? null;
      const targetGrade = targetScore10 !== null ? convertUitScore10(targetScore10) : null;
      const targetPoint4 = prop?.targetPoint4 ?? targetGrade?.point4 ?? null;
      const targetLetter = prop?.targetLetter ?? targetGrade?.letter ?? null;
      const requiredComp = prop?.requiredFinalScore ?? ev?.minFinalForPass ?? null;

      // Exact Dynamic GPA Impact: credits * (newPoint4 - currentPoint4) / totalEligibleCredits
      let gpaImpact: number | null = null;
      let gpaImpactLabel = "—";
      if (exemptCategory === "fully_exempt") {
        gpaImpactLabel = "Miễn (không tính GPA)";
      } else if (exemptCategory === "non_gpa_required") {
        gpaImpactLabel = "Không tính GPA";
      } else if (exemptCategory === "locked_final") {
        gpaImpactLabel = "Đã khóa điểm";
      } else if (currentPoint4 !== null && targetPoint4 !== null) {
        const delta = (c.credits * (targetPoint4 - currentPoint4)) / totalEligibleCredits;
        gpaImpact = Math.round(delta * 1000) / 1000;
        gpaImpactLabel = `${gpaImpact >= 0 ? "+" : ""}${gpaImpact.toFixed(2)} GPA`;
      } else if (targetPoint4 !== null) {
        gpaImpactLabel = "Chưa có điểm nền";
      }

      const minPass = c.minPassScore10 ?? 5.0;
      const isFailingRisk =
        (ev?.score10 !== null && ev.score10 < minPass) ||
        (ev?.currentPace10 !== null && ev.currentPace10 < minPass) ||
        (ev?.minFinalForPass !== null && ev.minFinalForPass >= 5.5);

      const studyUrgency =
        exemptCategory === "fully_exempt" || exemptCategory === "locked_final"
          ? "none"
          : computeUrgency(daysToExam, isFailingRisk);

      const achievability =
        exemptCategory !== "none"
          ? "unknown"
          : computeAchievability(requiredComp, ev?.maxReachable10 ?? 10, targetScore10);

      const requiredEffort =
        exemptCategory !== "none"
          ? "none"
          : computeEffort(currentScore10, targetScore10, ev?.missingWeightRatio ?? 1);

      // Classify into 5 Priority Groups: S / A / B / C / EX
      let priorityGroup: PriorityGroup = "B";
      let reason = "Duy trì ổn định theo phương án GPA hiện tại.";

      if (exemptCategory === "fully_exempt") {
        priorityGroup = "EX";
        reason = "Học phần đã được miễn/công nhận tín chỉ — không cần ôn thi, không tính GPA.";
      } else if (exemptCategory === "non_gpa_required") {
        priorityGroup = "EX";
        reason = "Không tính GPA nhưng vẫn cần hoàn thành điều kiện đạt học phần.";
      } else if (exemptCategory === "locked_final") {
        priorityGroup = "EX";
        reason = "Điểm chính thức / đã khóa — không còn khả năng thay đổi điểm.";
      } else if (isFailingRisk) {
        priorityGroup = "C";
        reason = `Cần ưu tiên đảm bảo qua môn (≥ ${minPass.toFixed(1)})${daysToExam !== null ? ` · Còn ${daysToExam} ngày thi` : ""}.`;
      } else if (
        targetPoint4 !== null &&
        targetPoint4 >= 3.5 &&
        (c.credits >= 3 || (gpaImpact !== null && gpaImpact >= 0.08) || sid === "breakthrough")
      ) {
        priorityGroup = "S";
        reason = `Trọng điểm đạt ${targetLetter ?? "A"} (${targetScore10?.toFixed(1) ?? "—"}) để kéo GPA về mục tiêu ${targetGpa4.toFixed(2)}.`;
      } else if (
        (gpaImpact !== null && gpaImpact > 0) ||
        (targetPoint4 !== null && targetPoint4 >= 3.0 && achievability !== "impossible")
      ) {
        priorityGroup = "A";
        reason = `Khả thi nâng bậc điểm chữ lên ${targetLetter ?? "B+"} với mức công sức hợp lý.`;
      } else {
        priorityGroup = "B";
        reason = `Duy trì mức ${targetLetter ?? "C/B"} để giữ cân bằng thời gian ôn tập.`;
      }

      return {
        courseId: c.id,
        courseCode: c.courseCode,
        classCode: c.classCode,
        name: c.name,
        semester: c.semester,
        credits: c.credits,
        priorityGroup,
        exemptCategory,
        currentScore10,
        currentLetter,
        currentPoint4,
        targetScore10,
        targetLetter,
        targetPoint4,
        requiredComponentScore: requiredComp,
        gpaImpact,
        gpaImpactLabel,
        daysToExam,
        deadlineIso,
        studyUrgency,
        achievability,
        requiredEffort,
        reason,
        editable: exemptCategory === "none",
        mustStudyForExam: exemptCategory !== "fully_exempt" && exemptCategory !== "locked_final",
      };
    });

    // Sort deterministically: Priority Group (S > A > C > B > EX) -> Urgency -> GPA Impact -> Credits
    items.sort((a, b) => {
      if (PRIORITY_ORDER[a.priorityGroup] !== PRIORITY_ORDER[b.priorityGroup]) {
        return PRIORITY_ORDER[a.priorityGroup] - PRIORITY_ORDER[b.priorityGroup];
      }
      if (URGENCY_ORDER[a.studyUrgency] !== URGENCY_ORDER[b.studyUrgency]) {
        return URGENCY_ORDER[a.studyUrgency] - URGENCY_ORDER[b.studyUrgency];
      }
      const impA = a.gpaImpact ?? -1;
      const impB = b.gpaImpact ?? -1;
      if (Math.abs(impB - impA) > 0.001) return impB - impA;
      return b.credits - a.credits;
    });

    const projectedGpa4 = plan?.achievedGpa4 ?? report.projectedDtbc.gpa4;
    const projectedRawGpa4 = plan?.achievedRawGpa4 ?? report.projectedDtbc.rawGpa4;
    const projectedGpa10 = plan?.achievedGpa10 ?? report.projectedDtbc.gpa10;
    const gapToTarget =
      projectedRawGpa4 !== null ? Math.round((targetGpa4 - projectedRawGpa4) * 1000) / 1000 : null;

    const counts = {
      needAPlus: items.filter((i) => i.editable && i.targetLetter === "A+").length,
      needA: items.filter((i) => i.editable && i.targetLetter === "A").length,
      needMaintain: items.filter((i) => i.priorityGroup === "B").length,
      needPass: items.filter((i) => i.priorityGroup === "C").length,
      exemptCount: items.filter((i) => i.priorityGroup === "EX").length,
      groupS: items.filter((i) => i.priorityGroup === "S").length,
      groupA: items.filter((i) => i.priorityGroup === "A").length,
      groupB: items.filter((i) => i.priorityGroup === "B").length,
      groupC: items.filter((i) => i.priorityGroup === "C").length,
      groupEX: items.filter((i) => i.priorityGroup === "EX").length,
    };

    const highPriorityItems = items.filter(
      (i) => i.priorityGroup === "S" || i.priorityGroup === "A" || i.priorityGroup === "C"
    );

    strategies[sid] = {
      id: sid,
      title: strategyMeta[sid].title,
      description: strategyMeta[sid].description,
      projectedGpa4,
      projectedRawGpa4,
      projectedGpa10,
      targetGpa4,
      gapToTarget,
      feasible: Boolean(plan ? plan.meetsTarget : optimizer.feasible),
      meetsTarget: Boolean(plan?.meetsTarget),
      creditSummary,
      counts,
      items,
      highPriorityItems,
      sourcePlan: plan,
    };
  }

  return {
    targetGpa4,
    scope,
    feasible: optimizer.feasible,
    maxPossibleGpa4: optimizer.maxPossibleGpa4,
    reason: optimizer.reason,
    strategies,
    creditSummary: baseCredits,
  };
}
