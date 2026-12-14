/**
 * UIT (ĐHQG-HCM) Deterministic GPA Engine & Target Optimizer
 *
 * Verified against Official UIT Regulation 790/QĐ-ĐHCNTT (28/09/2022) & UIT 2025 Curriculum:
 * - Course score (scale 10): rounded to 1 decimal place (e.g., 7.95 -> 8.0)
 * - Passing threshold: >= 5.0 (scale 10) / >= 2.0 (scale 4, grade C)
 * - Conversion table (Scale 10 -> Scale 4 & Letter):
 *     9.0 - 10.0  -> 4.0 (A+, Xuất sắc, Đạt)
 *     8.0 -  8.9  -> 3.5 (A,  Giỏi, Đạt)
 *     7.0 -  7.9  -> 3.0 (B+, Khá, Đạt)
 *     6.0 -  6.9  -> 2.5 (B,  Trung bình khá, Đạt)
 *     5.0 -  5.9  -> 2.0 (C,  Trung bình, Đạt)
 *     4.0 -  4.9  -> 1.5 (D+, Yếu - Không đạt)
 *     3.0 -  3.9  -> 1.0 (D,  Kém - Không đạt)
 *     0.0 -  2.9  -> 0.0 (F,  Kém - Không đạt)
 * - Credit-weighted GPA ONLY: GPA_4 = sum(point4_i * credits_i) / sum(credits_i)
 *   NEVER computed as GPA_10 * 0.4!
 * - Conditional courses (GDTC, GDQP-AN, ngoại ngữ điều kiện): excluded from GPA when flagged.
 * - Retake / Grade Improvement: Cumulative GPA keeps the highest score per courseCode (counted once).
 */

export type UitLetterGrade = "A+" | "A" | "B+" | "B" | "C" | "D+" | "D" | "F";

export interface UitGradeTier {
  min10: number;
  max10: number;
  point4: number;
  letter: UitLetterGrade;
  label: string;
  passed: boolean;
}

export const UIT_GRADE_TABLE: readonly UitGradeTier[] = [
  { min10: 9.0, max10: 10.0, point4: 4.0, letter: "A+", label: "Xuất sắc", passed: true },
  { min10: 8.0, max10: 8.9, point4: 3.5, letter: "A", label: "Giỏi", passed: true },
  { min10: 7.0, max10: 7.9, point4: 3.0, letter: "B+", label: "Khá", passed: true },
  { min10: 6.0, max10: 6.9, point4: 2.5, letter: "B", label: "Trung bình khá", passed: true },
  { min10: 5.0, max10: 5.9, point4: 2.0, letter: "C", label: "Trung bình", passed: true },
  { min10: 4.0, max10: 4.9, point4: 1.5, letter: "D+", label: "Yếu (Không đạt)", passed: false },
  { min10: 3.0, max10: 3.9, point4: 1.0, letter: "D", label: "Kém (Không đạt)", passed: false },
  { min10: 0.0, max10: 2.9, point4: 0.0, letter: "F", label: "Kém (Không đạt)", passed: false },
] as const;

export interface CourseComponentScores {
  qt: number | null; // Quá trình
  gk: number | null; // Giữa kỳ
  th: number | null; // Thực hành
  da: number | null; // Đồ án
  ck: number | null; // Cuối kỳ
}

export interface CourseComponentWeights {
  qt: number; // % (0..100)
  gk: number;
  th: number;
  da: number;
  ck: number;
}

export const DEFAULT_UIT_WEIGHTS: CourseComponentWeights = {
  qt: 20,
  gk: 20,
  th: 20,
  da: 0,
  ck: 40,
};

export type CourseScoreStatus = "official" | "projected" | "pending";

export interface UitCourseRecord {
  id: string;
  semester: string; // e.g., "HK1 2025-2026"
  courseCode: string; // Mã môn (e.g., "IT001", "MA006")
  classCode?: string; // Mã lớp học phần (links to Thiên Đạo Học Lịch)
  name: string;
  credits: number; // 1..10
  status: CourseScoreStatus;
  locked: boolean; // Locked courses cannot be modified by Target Optimizer or AI Apply
  excludedFromGpa?: boolean; // GDTC, GDQP-AN, chứng chỉ
  isRetake?: boolean;
  isImprovement?: boolean;
  weights: CourseComponentWeights;
  scores: CourseComponentScores;
  manualFinal10?: number | null; // Direct total score (used when transcript only has total score)
  note?: string;
}

export interface UitGpaProfile {
  targetGpa4: number; // e.g., 3.6
  activeSemester: string;
  courses: UitCourseRecord[];
  updatedAt?: string;
}

export interface EvaluatedCourse {
  course: UitCourseRecord;
  score10: number | null; // Rounded to 1 decimal per UIT regulation
  point4: number | null;
  letter: UitLetterGrade | null;
  label: string;
  passed: boolean | null;
  weightTotal: number;
  finalWeightRatio: number; // 0..1
  knownWeightedSum: number; // Contribution of non-final known components (in 0..10 scale)
  maxReachable10: number; // Max score10 achievable given known/locked components (<= 10)
  minFinalForPass: number | null; // Min CK score (0..10) to reach 5.0; null if impossible (>10) or no CK weight
  nextTier: {
    target10: number;
    target4: number;
    letter: UitLetterGrade;
    delta10: number;
    minFinalNeeded: number | null;
  } | null;
}

export interface GpaBucketSummary {
  gpa4: number;
  gpa10: number;
  classification: string;
  countedCourses: number;
  creditsAttempted: number;
  creditsPassed: number;
  creditsFailed: number;
  excludedCredits: number;
}

export interface FullGpaReport {
  officialCumulative: GpaBucketSummary;
  projectedCumulative: GpaBucketSummary;
  maxPossibleCumulative4: number;
  semesters: Array<{
    semester: string;
    official: GpaBucketSummary;
    projected: GpaBucketSummary;
    courseCount: number;
  }>;
  evaluatedById: Record<string, EvaluatedCourse>;
}

export interface OptimizerCourseProposal {
  courseId: string;
  courseCode: string;
  name: string;
  credits: number;
  currentScore10: number | null;
  targetScore10: number;
  targetPoint4: number;
  targetLetter: UitLetterGrade;
  requiredFinalScore: number | null; // Minimum Cuối kỳ needed based on known non-final components
  feasibleFinal: boolean;
}

export interface OptimizerPlan {
  id: "safe" | "balanced" | "breakthrough";
  title: string;
  subtitle: string;
  achievedGpa4: number;
  achievedGpa10: number;
  meetsTarget: boolean;
  proposals: OptimizerCourseProposal[];
}

export interface TargetOptimizerResult {
  scope: "cumulative" | string;
  targetGpa4: number;
  currentOfficialGpa4: number;
  projectedGpa4: number;
  maxPossibleGpa4: number;
  gapToTarget: number;
  feasible: boolean;
  reason: string;
  highImpactCourses: Array<{
    courseId: string;
    courseCode: string;
    name: string;
    credits: number;
    currentPoint4: number;
    maxPoint4: number;
    potentialGpaGain: number;
  }>;
  nearThresholdCourses: Array<{
    courseId: string;
    courseCode: string;
    name: string;
    credits: number;
    currentScore10: number;
    nextLetter: UitLetterGrade;
    nextMin10: number;
    delta10: number;
    minFinalNeeded: number | null;
  }>;
  plans: OptimizerPlan[];
}

export function clampScore10(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(10, v));
}

export function round1(v: number): number {
  return Math.round((v + Number.EPSILON) * 10) / 10;
}

export function round2(v: number): number {
  return Math.round((v + Number.EPSILON) * 100) / 100;
}

export function convertUitScore10(rawScore10: number): UitGradeTier {
  const s = round1(clampScore10(rawScore10));
  for (const tier of UIT_GRADE_TABLE) {
    if (s >= tier.min10) return tier;
  }
  return UIT_GRADE_TABLE[UIT_GRADE_TABLE.length - 1];
}

export function classifyGpa4(gpa4: number): string {
  if (gpa4 >= 3.6) return "Xuất sắc";
  if (gpa4 >= 3.2) return "Giỏi";
  if (gpa4 >= 2.5) return "Khá";
  if (gpa4 >= 2.0) return "Trung bình";
  if (gpa4 >= 1.0) return "Yếu";
  return "Kém";
}

function normalizeWeights(w: CourseComponentWeights): {
  qt: number;
  gk: number;
  th: number;
  da: number;
  ck: number;
  total: number;
} {
  const qt = Math.max(0, Number(w.qt) || 0);
  const gk = Math.max(0, Number(w.gk) || 0);
  const th = Math.max(0, Number(w.th) || 0);
  const da = Math.max(0, Number(w.da) || 0);
  const ck = Math.max(0, Number(w.ck) || 0);
  const total = qt + gk + th + da + ck;
  if (total <= 0) {
    return { qt: 0.2, gk: 0.2, th: 0.2, da: 0, ck: 0.4, total: 100 };
  }
  return {
    qt: qt / total,
    gk: gk / total,
    th: th / total,
    da: da / total,
    ck: ck / total,
    total,
  };
}

/**
 * Compute required Cuối kỳ score (0..10) to achieve `targetTotal10` (after 1-decimal rounding).
 * Uses `targetTotal10 - 0.05` boundary so rounding to 1 decimal reaches `targetTotal10` cleanly,
 * then rounds up to 1 decimal for safe student planning.
 */
export function computeRequiredFinalScore(
  course: UitCourseRecord,
  targetTotal10: number
): { required: number | null; feasible: boolean } {
  const nw = normalizeWeights(course.weights);
  if (nw.ck <= 0.0001) {
    return { required: null, feasible: false };
  }

  // Known non-final components (if a non-final component is null, assume 0 for worst-case or use known only)
  const nonFinalParts: Array<{ ratio: number; val: number | null }> = [
    { ratio: nw.qt, val: course.scores.qt },
    { ratio: nw.gk, val: course.scores.gk },
    { ratio: nw.th, val: course.scores.th },
    { ratio: nw.da, val: course.scores.da },
  ];

  let knownNonFinalSum = 0;
  let missingNonFinalWeight = 0;
  for (const p of nonFinalParts) {
    if (p.ratio <= 0) continue;
    if (p.val !== null && Number.isFinite(p.val)) {
      knownNonFinalSum += clampScore10(p.val) * p.ratio;
    } else {
      missingNonFinalWeight += p.ratio;
    }
  }

  // If non-final components are missing, assume they score at targetTotal10 so the required final stays realistic
  const assumedNonFinalSum = knownNonFinalSum + missingNonFinalWeight * clampScore10(targetTotal10);
  const rawNeeded = (targetTotal10 - 0.049 - assumedNonFinalSum) / nw.ck;

  if (rawNeeded <= 0) return { required: 0, feasible: true };
  if (rawNeeded > 10.0) return { required: round1(rawNeeded), feasible: false };
  return { required: Math.min(10, Math.ceil(rawNeeded * 10) / 10), feasible: true };
}

export function evaluateCourse(course: UitCourseRecord): EvaluatedCourse {
  const nw = normalizeWeights(course.weights);
  const parts: Array<{ key: keyof CourseComponentScores; ratio: number; val: number | null }> = [
    { key: "qt", ratio: nw.qt, val: course.scores.qt },
    { key: "gk", ratio: nw.gk, val: course.scores.gk },
    { key: "th", ratio: nw.th, val: course.scores.th },
    { key: "da", ratio: nw.da, val: course.scores.da },
    { key: "ck", ratio: nw.ck, val: course.scores.ck },
  ];

  let knownWeightedSum = 0;
  let knownWeight = 0;
  let nonFinalKnownSum = 0;
  let missingWeight = 0;

  for (const p of parts) {
    if (p.ratio <= 0) continue;
    if (p.val !== null && Number.isFinite(p.val)) {
      const clamped = clampScore10(p.val);
      knownWeightedSum += clamped * p.ratio;
      knownWeight += p.ratio;
      if (p.key !== "ck") nonFinalKnownSum += clamped * p.ratio;
    } else {
      missingWeight += p.ratio;
    }
  }

  let score10: number | null = null;
  if (course.manualFinal10 !== null && course.manualFinal10 !== undefined && Number.isFinite(course.manualFinal10)) {
    score10 = round1(clampScore10(course.manualFinal10));
  } else if (knownWeight > 0) {
    // If all active weighted components are filled -> exact weighted sum; else partial projection normalized or raw
    score10 =
      missingWeight <= 0.0001
        ? round1(clampScore10(knownWeightedSum))
        : round1(clampScore10(knownWeightedSum / knownWeight));
  }

  // Max reachable 10-point score respecting locked/already-known non-final components
  let maxReachable10 = 10.0;
  if (course.locked || course.status === "official") {
    maxReachable10 = score10 ?? 10.0;
  } else if (course.manualFinal10 !== null && course.manualFinal10 !== undefined) {
    maxReachable10 = 10.0;
  } else {
    // Assume any missing components (including CK if not locked) can still reach 10.0;
    // known non-final components constrain the ceiling!
    const nonFinalKnownWeight = parts
      .filter((p) => p.key !== "ck" && p.ratio > 0 && p.val !== null && Number.isFinite(p.val))
      .reduce((acc, p) => acc + p.ratio, 0);
    const remainingForMax = Math.max(0, 1 - nonFinalKnownWeight);
    maxReachable10 = round1(clampScore10(nonFinalKnownSum + remainingForMax * 10));
  }

  const tier = score10 !== null ? convertUitScore10(score10) : null;
  const passCalc = computeRequiredFinalScore(course, 5.0);

  let nextTier: EvaluatedCourse["nextTier"] = null;
  if (score10 !== null && score10 < 9.0) {
    // Find the lowest UIT tier strictly above current tier
    const currentIdx = UIT_GRADE_TABLE.findIndex((t) => score10! >= t.min10);
    if (currentIdx > 0) {
      const target = UIT_GRADE_TABLE[currentIdx - 1];
      const delta10 = round1(target.min10 - score10);
      const req = computeRequiredFinalScore(course, target.min10);
      nextTier = {
        target10: target.min10,
        target4: target.point4,
        letter: target.letter,
        delta10,
        minFinalNeeded: req.feasible ? req.required : null,
      };
    }
  }

  return {
    course,
    score10,
    point4: tier ? tier.point4 : null,
    letter: tier ? tier.letter : null,
    label: tier ? tier.label : "Chưa có điểm",
    passed: tier ? tier.passed : null,
    weightTotal: nw.total,
    finalWeightRatio: nw.ck,
    knownWeightedSum: round2(knownWeightedSum),
    maxReachable10,
    minFinalForPass: passCalc.feasible ? passCalc.required : null,
    nextTier,
  };
}

function normalizeCourseCodeKey(code: string): string {
  return code.trim().toUpperCase().replace(/\s+/g, "");
}

/**
 * Compute credit-weighted GPA bucket summary.
 * When `deduplicateByCourseCode` is true (Cumulative GPA per UIT Regulation):
 * if the same courseCode was retaken/improved, keep ONLY the attempt with the highest score10!
 */
export function computeBucketSummary(
  evaluated: EvaluatedCourse[],
  opts: { officialOnly: boolean; deduplicateByCourseCode: boolean }
): GpaBucketSummary {
  const filtered = evaluated.filter((ev) => {
    if (ev.score10 === null || ev.point4 === null) return false;
    if (opts.officialOnly && ev.course.status !== "official") return false;
    return true;
  });

  let excludedCredits = 0;
  const gpaEligible: EvaluatedCourse[] = [];
  for (const ev of filtered) {
    if (ev.course.excludedFromGpa) {
      excludedCredits += Math.max(0, ev.course.credits);
    } else {
      gpaEligible.push(ev);
    }
  }

  let effectiveList = gpaEligible;
  if (opts.deduplicateByCourseCode) {
    const bestByCode = new Map<string, EvaluatedCourse>();
    const noCodeList: EvaluatedCourse[] = [];
    for (const ev of gpaEligible) {
      const key = normalizeCourseCodeKey(ev.course.courseCode);
      if (!key) {
        noCodeList.push(ev);
        continue;
      }
      const prev = bestByCode.get(key);
      if (!prev || (ev.score10 ?? -1) > (prev.score10 ?? -1)) {
        bestByCode.set(key, ev);
      }
    }
    effectiveList = [...bestByCode.values(), ...noCodeList];
  }

  let totalCredits = 0;
  let creditsPassed = 0;
  let creditsFailed = 0;
  let sum4 = 0;
  let sum10 = 0;

  for (const ev of effectiveList) {
    const cr = Math.max(0, Number(ev.course.credits) || 0);
    if (cr <= 0 || ev.score10 === null || ev.point4 === null) continue;
    totalCredits += cr;
    sum4 += ev.point4 * cr;
    sum10 += ev.score10 * cr;
    if (ev.passed) creditsPassed += cr;
    else creditsFailed += cr;
  }

  const gpa4 = totalCredits > 0 ? round2(sum4 / totalCredits) : 0;
  const gpa10 = totalCredits > 0 ? round2(sum10 / totalCredits) : 0;

  return {
    gpa4,
    gpa10,
    classification: totalCredits > 0 ? classifyGpa4(gpa4) : "Chưa xếp loại",
    countedCourses: effectiveList.length,
    creditsAttempted: totalCredits,
    creditsPassed,
    creditsFailed,
    excludedCredits,
  };
}

export function computeFullGpaReport(courses: UitCourseRecord[]): FullGpaReport {
  const evaluated = courses.map(evaluateCourse);
  const evaluatedById: Record<string, EvaluatedCourse> = {};
  for (const ev of evaluated) evaluatedById[ev.course.id] = ev;

  const officialCumulative = computeBucketSummary(evaluated, {
    officialOnly: true,
    deduplicateByCourseCode: true,
  });
  const projectedCumulative = computeBucketSummary(evaluated, {
    officialOnly: false,
    deduplicateByCourseCode: true,
  });

  // Compute max possible cumulative GPA4 assuming every unlocked course hits its maxReachable10
  const maxSimCourses: EvaluatedCourse[] = evaluated.map((ev) => {
    if (ev.course.excludedFromGpa) return ev;
    if (ev.course.locked || ev.course.status === "official") return ev;
    const maxTier = convertUitScore10(ev.maxReachable10);
    return {
      ...ev,
      score10: ev.maxReachable10,
      point4: maxTier.point4,
      letter: maxTier.letter,
      passed: maxTier.passed,
    };
  });
  const maxPossibleCumulative4 = computeBucketSummary(maxSimCourses, {
    officialOnly: false,
    deduplicateByCourseCode: true,
  }).gpa4;

  // Group by semester
  const semMap = new Map<string, EvaluatedCourse[]>();
  for (const ev of evaluated) {
    const sem = ev.course.semester.trim() || "HK hiện tại";
    const list = semMap.get(sem) ?? [];
    list.push(ev);
    semMap.set(sem, list);
  }

  const semesters = Array.from(semMap.entries()).map(([semester, list]) => ({
    semester,
    official: computeBucketSummary(list, { officialOnly: true, deduplicateByCourseCode: false }),
    projected: computeBucketSummary(list, { officialOnly: false, deduplicateByCourseCode: false }),
    courseCount: list.length,
  }));

  return {
    officialCumulative,
    projectedCumulative,
    maxPossibleCumulative4,
    semesters,
    evaluatedById,
  };
}

/* ============================================================================
 * DETERMINISTIC GPA TARGET OPTIMIZER (3 STRATEGIES: SAFE, BALANCED, BREAKTHROUGH)
 * ============================================================================ */

const PASSING_TIERS_ASC: readonly UitGradeTier[] = [
  UIT_GRADE_TABLE[4], // C  (5.0 -> 2.0)
  UIT_GRADE_TABLE[3], // B  (6.0 -> 2.5)
  UIT_GRADE_TABLE[2], // B+ (7.0 -> 3.0)
  UIT_GRADE_TABLE[1], // A  (8.0 -> 3.5)
  UIT_GRADE_TABLE[0], // A+ (9.0 -> 4.0)
];

function buildStrategyPlan(params: {
  id: "safe" | "balanced" | "breakthrough";
  title: string;
  subtitle: string;
  targetGpa4: number;
  allScopeCourses: EvaluatedCourse[];
  editableCourses: EvaluatedCourse[];
  deduplicate: boolean;
}): OptimizerPlan {
  const { id, title, subtitle, allScopeCourses, editableCourses, deduplicate } = params;
  const effectiveGoal4 =
    id === "breakthrough" ? Math.min(4.0, round2(params.targetGpa4 + 0.15)) : params.targetGpa4;

  // Initialize tier index per editable course
  const tierIndexById = new Map<string, number>();
  const maxTierIdxById = new Map<string, number>();

  for (const ev of editableCourses) {
    // Determine max reachable UIT tier index (0..4 in PASSING_TIERS_ASC)
    let maxIdx = 0;
    for (let i = 0; i < PASSING_TIERS_ASC.length; i++) {
      if (ev.maxReachable10 >= PASSING_TIERS_ASC[i].min10) maxIdx = i;
    }
    maxTierIdxById.set(ev.course.id, maxIdx);

    // Starting point depends on strategy
    let startIdx = 0; // C (5.0) — always avoids failing!
    if (ev.score10 !== null && ev.score10 >= 5.0) {
      for (let i = 0; i < PASSING_TIERS_ASC.length; i++) {
        if (ev.score10 >= PASSING_TIERS_ASC[i].min10) startIdx = i;
      }
    }
    if (id === "safe") {
      // Start at C (5.0) or current passing grade (whichever is lower if above C, to find minimum effort? Actually keep >= C)
      tierIndexById.set(ev.course.id, Math.min(maxIdx, Math.max(0, startIdx)));
    } else if (id === "balanced") {
      // Start near the tier matching targetGpa4 - 0.5, clamped to [0, maxIdx]
      const baseIdx = Math.max(0, Math.min(maxIdx, Math.floor((params.targetGpa4 - 2.0) / 0.5)));
      tierIndexById.set(ev.course.id, Math.min(maxIdx, Math.max(startIdx, baseIdx)));
    } else {
      // Breakthrough: start one tier higher when reachable
      const baseIdx = Math.max(0, Math.min(maxIdx, Math.ceil((effectiveGoal4 - 2.0) / 0.5)));
      tierIndexById.set(ev.course.id, Math.min(maxIdx, Math.max(startIdx, baseIdx)));
    }
  }

  const evalCurrentSim = (): GpaBucketSummary => {
    const simList: EvaluatedCourse[] = allScopeCourses.map((ev) => {
      const idx = tierIndexById.get(ev.course.id);
      if (idx === undefined) return ev;
      const tier = PASSING_TIERS_ASC[idx];
      const chosen10 = Math.min(ev.maxReachable10, Math.max(tier.min10, ev.score10 ?? tier.min10));
      const finalTier = convertUitScore10(chosen10);
      return {
        ...ev,
        score10: round1(chosen10),
        point4: finalTier.point4,
        letter: finalTier.letter,
        passed: finalTier.passed,
      };
    });
    return computeBucketSummary(simList, {
      officialOnly: false,
      deduplicateByCourseCode: deduplicate,
    });
  };

  // Iteratively upgrade the best candidate course until effectiveGoal4 is met or all hit maxTierIdx
  for (let step = 0; step < editableCourses.length * 6; step++) {
    const cur = evalCurrentSim();
    if (cur.gpa4 >= effectiveGoal4 - 1e-6) break;

    let bestCourseId: string | null = null;
    let bestScore = -Infinity;

    for (const ev of editableCourses) {
      const curIdx = tierIndexById.get(ev.course.id) ?? 0;
      const maxIdx = maxTierIdxById.get(ev.course.id) ?? 0;
      if (curIdx >= maxIdx) continue;

      const nextTier = PASSING_TIERS_ASC[curIdx + 1];
      const credits = Math.max(1, ev.course.credits);
      const distFromCurrent = Math.max(0.1, nextTier.min10 - (ev.score10 ?? 5.0));

      let priority: number;
      if (id === "safe") {
        // Prioritize lower target tiers & smallest jump from current score
        priority = credits * 2 - curIdx * 3 - distFromCurrent;
      } else if (id === "balanced") {
        // Favor lifting the lowest-tier courses first so effort is evenly balanced
        priority = (4 - curIdx) * 4 + credits * 1.5 - distFromCurrent * 0.5;
      } else {
        // Breakthrough: push highest-credit courses to A / A+
        priority = credits * 4 + (curIdx >= 2 ? 2 : 0) - distFromCurrent * 0.3;
      }

      if (priority > bestScore) {
        bestScore = priority;
        bestCourseId = ev.course.id;
      }
    }

    if (!bestCourseId) break;
    tierIndexById.set(bestCourseId, (tierIndexById.get(bestCourseId) ?? 0) + 1);
  }

  // For "safe" and "balanced", trim any unnecessary over-allocation if we exceeded targetGpa4 by a lot
  if (id === "safe") {
    for (let step = 0; step < editableCourses.length * 4; step++) {
      let trimmed = false;
      for (const ev of [...editableCourses].sort((a, b) => a.course.credits - b.course.credits)) {
        const curIdx = tierIndexById.get(ev.course.id) ?? 0;
        if (curIdx <= 0) continue;
        tierIndexById.set(ev.course.id, curIdx - 1);
        if (evalCurrentSim().gpa4 >= params.targetGpa4 - 1e-6) {
          trimmed = true;
        } else {
          tierIndexById.set(ev.course.id, curIdx);
        }
      }
      if (!trimmed) break;
    }
  }

  const finalSummary = evalCurrentSim();
  const proposals: OptimizerCourseProposal[] = editableCourses.map((ev) => {
    const idx = tierIndexById.get(ev.course.id) ?? 0;
    const tier = PASSING_TIERS_ASC[idx];
    const targetScore10 = round1(Math.min(10, Math.min(ev.maxReachable10, tier.min10)));
    const actualTier = convertUitScore10(targetScore10);
    const reqFinal = computeRequiredFinalScore(ev.course, targetScore10);
    return {
      courseId: ev.course.id,
      courseCode: ev.course.courseCode,
      name: ev.course.name,
      credits: ev.course.credits,
      currentScore10: ev.score10,
      targetScore10,
      targetPoint4: actualTier.point4,
      targetLetter: actualTier.letter,
      requiredFinalScore: reqFinal.required,
      feasibleFinal: reqFinal.feasible,
    };
  });

  return {
    id,
    title,
    subtitle,
    achievedGpa4: finalSummary.gpa4,
    achievedGpa10: finalSummary.gpa10,
    meetsTarget: finalSummary.gpa4 >= params.targetGpa4 - 1e-6,
    proposals,
  };
}

export function optimizeGpaTarget(params: {
  courses: UitCourseRecord[];
  targetGpa4: number;
  scope?: "cumulative" | string;
}): TargetOptimizerResult {
  const scope = params.scope ?? "cumulative";
  const targetGpa4 = Math.max(0, Math.min(4.0, round2(params.targetGpa4)));
  const deduplicate = scope === "cumulative";

  const scopedCourses =
    scope === "cumulative"
      ? params.courses
      : params.courses.filter((c) => (c.semester.trim() || "HK hiện tại") === scope);

  const evaluated = scopedCourses.map(evaluateCourse);
  const officialSummary = computeBucketSummary(evaluated, {
    officialOnly: true,
    deduplicateByCourseCode: deduplicate,
  });
  const projectedSummary = computeBucketSummary(evaluated, {
    officialOnly: false,
    deduplicateByCourseCode: deduplicate,
  });

  const editable = evaluated.filter(
    (ev) => !ev.course.excludedFromGpa && !ev.course.locked && ev.course.status !== "official"
  );

  // Max possible GPA4 respecting locked courses & known components
  const maxSim: EvaluatedCourse[] = evaluated.map((ev) => {
    if (ev.course.excludedFromGpa || ev.course.locked || ev.course.status === "official") return ev;
    const t = convertUitScore10(ev.maxReachable10);
    return { ...ev, score10: ev.maxReachable10, point4: t.point4, letter: t.letter, passed: t.passed };
  });
  const maxSummary = computeBucketSummary(maxSim, {
    officialOnly: false,
    deduplicateByCourseCode: deduplicate,
  });

  const totalCredits = Math.max(1, maxSummary.creditsAttempted);
  const gapToTarget = round2(targetGpa4 - projectedSummary.gpa4);
  const feasible = maxSummary.creditsAttempted > 0 && maxSummary.gpa4 >= targetGpa4 - 1e-6;

  // High-impact courses (sorted by potential GPA gain)
  const highImpactCourses = editable
    .map((ev) => {
      const cur4 = ev.point4 ?? 0;
      const max4 = convertUitScore10(ev.maxReachable10).point4;
      const gain = round2(((max4 - cur4) * ev.course.credits) / totalCredits);
      return {
        courseId: ev.course.id,
        courseCode: ev.course.courseCode,
        name: ev.course.name,
        credits: ev.course.credits,
        currentPoint4: cur4,
        maxPoint4: max4,
        potentialGpaGain: Math.max(0, gain),
      };
    })
    .filter((x) => x.potentialGpaGain > 0)
    .sort((a, b) => b.potentialGpaGain - a.potentialGpaGain || b.credits - a.credits)
    .slice(0, 6);

  // Near-threshold courses (within <= 0.5 points of next UIT letter grade)
  const nearThresholdCourses = editable
    .filter((ev) => ev.score10 !== null && ev.nextTier !== null && ev.nextTier.delta10 <= 0.5)
    .map((ev) => ({
      courseId: ev.course.id,
      courseCode: ev.course.courseCode,
      name: ev.course.name,
      credits: ev.course.credits,
      currentScore10: ev.score10!,
      nextLetter: ev.nextTier!.letter,
      nextMin10: ev.nextTier!.target10,
      delta10: ev.nextTier!.delta10,
      minFinalNeeded: ev.nextTier!.minFinalNeeded,
    }))
    .sort((a, b) => a.delta10 - b.delta10 || b.credits - a.credits)
    .slice(0, 6);

  const plans: OptimizerPlan[] =
    editable.length > 0
      ? [
          buildStrategyPlan({
            id: "safe",
            title: "An toàn",
            subtitle: "Ưu tiên 100% qua môn (>= 5.0), chạm mục tiêu với mức tăng tối thiểu",
            targetGpa4,
            allScopeCourses: evaluated,
            editableCourses: editable,
            deduplicate,
          }),
          buildStrategyPlan({
            id: "balanced",
            title: "Cân bằng",
            subtitle: "Phân bổ đều mục tiêu điểm theo tín chỉ, tránh dồn áp lực vào 1 môn",
            targetGpa4,
            allScopeCourses: evaluated,
            editableCourses: editable,
            deduplicate,
          }),
          buildStrategyPlan({
            id: "breakthrough",
            title: "Bứt phá",
            subtitle: "Tạo khoảng dự phòng (+0.15 GPA), đẩy mạnh môn nhiều tín chỉ lên A / A+",
            targetGpa4,
            allScopeCourses: evaluated,
            editableCourses: editable,
            deduplicate,
          }),
        ]
      : [];

  let reason: string;
  if (maxSummary.creditsAttempted === 0) {
    reason = "Chưa có môn học tính GPA nào trong phạm vi đã chọn.";
  } else if (editable.length === 0) {
    reason = feasible
      ? `Đã đạt mục tiêu ${targetGpa4.toFixed(2)} (GPA hiện tại: ${projectedSummary.gpa4.toFixed(2)}).`
      : `Tất cả các môn đều đã khóa/chính thức. GPA hiện tại ${projectedSummary.gpa4.toFixed(2)} chưa đạt ${targetGpa4.toFixed(2)}.`;
  } else if (feasible) {
    reason =
      gapToTarget <= 0
        ? `Mục tiêu ${targetGpa4.toFixed(2)} đang ĐẠT theo điểm dự kiến hiện tại (${projectedSummary.gpa4.toFixed(2)} / tối đa ${maxSummary.gpa4.toFixed(2)}).`
        : `Mục tiêu ${targetGpa4.toFixed(2)} KHẢ THI (cần tăng thêm +${gapToTarget.toFixed(2)}, trần tối đa đạt được là ${maxSummary.gpa4.toFixed(2)}).`;
  } else {
    reason = `Mục tiêu ${targetGpa4.toFixed(2)} BẤT KHẢ THI với các môn hiện có — ngay cả khi mọi môn chưa khóa đạt tối đa, trần GPA chỉ đạt ${maxSummary.gpa4.toFixed(2)}. Cần điều chỉnh mục tiêu hoặc đăng ký học cải thiện.`;
  }

  return {
    scope,
    targetGpa4,
    currentOfficialGpa4: officialSummary.gpa4,
    projectedGpa4: projectedSummary.gpa4,
    maxPossibleGpa4: maxSummary.gpa4,
    gapToTarget,
    feasible,
    reason,
    highImpactCourses,
    nearThresholdCourses,
    plans,
  };
}

/**
 * Deterministic verification of any AI-proposed course score adjustments.
 * - Rejects modifications to locked or official courses.
 * - Clamps scores strictly to [0, 10] and rounds to 1 decimal.
 * - Recomputes exact resulting GPA4 & GPA10 using the official UIT engine.
 */
export function verifyAiProposedPlan(params: {
  courses: UitCourseRecord[];
  proposed: Array<{ courseCode: string; targetScore10: number }>;
  scope?: "cumulative" | string;
}): {
  validProposals: OptimizerCourseProposal[];
  rejectedNotes: string[];
  verifiedGpa4: number;
  verifiedGpa10: number;
} {
  const scope = params.scope ?? "cumulative";
  const deduplicate = scope === "cumulative";
  const rejectedNotes: string[] = [];
  const validProposals: OptimizerCourseProposal[] = [];
  const overrideById = new Map<string, number>();

  for (const item of params.proposed) {
    const codeKey = normalizeCourseCodeKey(item.courseCode);
    if (!codeKey || !Number.isFinite(item.targetScore10)) continue;

    // Prefer unlocked matching course in scope
    const candidates = params.courses.filter(
      (c) =>
        normalizeCourseCodeKey(c.courseCode) === codeKey &&
        (scope === "cumulative" || (c.semester.trim() || "HK hiện tại") === scope)
    );
    const target = candidates.find((c) => !c.locked && c.status !== "official") ?? candidates[0];
    if (!target) {
      rejectedNotes.push(`Bỏ qua ${item.courseCode}: không có trong bảng điểm của bạn.`);
      continue;
    }
    if (target.locked || target.status === "official") {
      rejectedNotes.push(`Giữ nguyên ${target.courseCode}: môn đã khóa / có điểm chính thức.`);
      continue;
    }
    if (item.targetScore10 > 10 || item.targetScore10 < 0) {
      rejectedNotes.push(`Đã chuẩn hóa ${target.courseCode}: điểm vượt khung 0–10.`);
    }

    const ev = evaluateCourse(target);
    const clamped10 = round1(Math.min(10, Math.min(ev.maxReachable10, clampScore10(item.targetScore10))));
    const tier = convertUitScore10(clamped10);
    const req = computeRequiredFinalScore(target, clamped10);

    overrideById.set(target.id, clamped10);
    validProposals.push({
      courseId: target.id,
      courseCode: target.courseCode,
      name: target.name,
      credits: target.credits,
      currentScore10: ev.score10,
      targetScore10: clamped10,
      targetPoint4: tier.point4,
      targetLetter: tier.letter,
      requiredFinalScore: req.required,
      feasibleFinal: req.feasible,
    });
  }

  const scoped =
    scope === "cumulative"
      ? params.courses
      : params.courses.filter((c) => (c.semester.trim() || "HK hiện tại") === scope);

  const simulated: EvaluatedCourse[] = scoped.map((c) => {
    const ov = overrideById.get(c.id);
    if (ov === undefined) return evaluateCourse(c);
    return evaluateCourse({ ...c, manualFinal10: ov, status: "projected" });
  });

  const summary = computeBucketSummary(simulated, {
    officialOnly: false,
    deduplicateByCourseCode: deduplicate,
  });

  return {
    validProposals,
    rejectedNotes,
    verifiedGpa4: summary.gpa4,
    verifiedGpa10: summary.gpa10,
  };
}
