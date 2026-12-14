/**
 * UIT (ĐHQG-HCM) Deterministic GPA Engine & DP Target Optimizer
 *
 * Simulation under Decision 790. See ACADEMIC_EVIDENCE_MATRIX.md for cohort
 * applicability and transition rules. The four-point scale is a reference.
 *
 * Key guarantees:
 * - Scale 10 is primary; component rounding step 0.5, course total rounding 0.1 (decimal half-up
 *   simulation assumption — never re-rounds already-published official scores), GPA rounding 0.01.
 * - Strict [0, 10] validation on grade conversion.
 * - Separates 3 official scopes: ĐTBHK (summer merged into previous semester), ĐTBC (all eligible
 *   courses, highest attempt per courseCode/equivalent), ĐTBCTL (passed eligible courses only,
 *   highest attempt). Excludes GDTC, GDQP-AN, and special grades I/M/BL from GPA denominators.
 * - Zero denominator returns null (never fake 0.00); reports credit coverage explicitly.
 * - Strict null vs 0: incomplete courses (missing components, no manualFinal10) NEVER divide by
 *   known weight to masquerade as official total; exposes K, W, [min, max], and pace separately.
 * - Weights must be non-negative, sum to exactly 100%, CK > 0, and TH > 0 when hasPracticeCredits.
 * - Target Optimizer defaults to raw GPA threshold (does not rely on rounding to cross target),
 *   uses DP over discrete UIT letter tiers, solves single/multi missing components on 0.5 step
 *   with verified final rounding, and forbids intentional course failure.
 */

export type UitLetterGrade = "A+" | "A" | "B+" | "B" | "C" | "D+" | "D" | "F";
export type UitSpecialGrade = "I" | "M" | "BL";
export type GpaScopeType = "dtbc" | "dtbctl" | "cumulative" | string;
export type TargetMatchMode = "raw" | "display";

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
  da: number | null; // Đồ án (legacy field; mapped under QT/TH sub-items if customComponents used)
  ck: number | null; // Cuối kỳ
}

export interface CourseComponentWeights {
  qt: number; // % (0..100)
  gk: number;
  th: number;
  da: number;
  ck: number;
}

export const UNCONFIGURED_UIT_WEIGHTS: CourseComponentWeights = {
  qt: 0,
  gk: 0,
  th: 0,
  da: 0,
  ck: 0,
};

/**
 * Legacy reference preset ONLY — never auto-applied when a course has no verified weight source.
 */
export const DEFAULT_UIT_WEIGHTS: CourseComponentWeights = {
  qt: 20,
  gk: 20,
  th: 20,
  da: 0,
  ck: 40,
};

export type CourseScoreStatus = "official" | "projected" | "pending";
export type CourseConfidence = "high" | "medium" | "low";
export type OfficialComponentGroup = "qt" | "gk" | "th" | "ck";
export type CourseAssessmentType =
  | "centralized_exam"
  | "non_centralized_exam"
  | "oral"
  | "project"
  | "report"
  | "practice"
  | "other"
  | "unknown";

export const ASSESSMENT_TYPE_LABELS: Record<CourseAssessmentType, string> = {
  centralized_exam: "Thi tập trung",
  non_centralized_exam: "Thi không tập trung",
  oral: "Vấn đáp",
  project: "Đồ án",
  report: "Báo cáo",
  practice: "Thực hành",
  other: "Hình thức khác",
  unknown: "Chưa rõ",
};

export interface ComponentSubItem {
  id: string;
  name: string;
  score: number | null; // 0..10 or null
  weight?: number; // Relative weight when subAggregationRule === "weighted"
}

export interface EvaluationComponentItem {
  id: string;
  name: string;
  group?: OfficialComponentGroup; // Official UIT group (QT, GK, TH, CK)
  weight: number; // % (0..100)
  score: number | null; // 0..10 or null
  isFinal?: boolean;
  isPractice?: boolean;
  subItems?: ComponentSubItem[];
  subAggregationRule?: "average" | "weighted";
  subRuleConfirmed?: boolean;
}

export interface WeightSourceMeta {
  status: "unconfigured" | "manual" | "syllabus_ai" | "grounded_verified" | "user_confirmed" | "unverified";
  sourceTitle?: string;
  sourceUrl?: string;
  syllabusVersion?: string;
  verifiedAt?: string;
  userConfirmed?: boolean;
}

export interface UitCourseRecord {
  importSource?: string;
  id: string;
  semester: string; // e.g., "HK1 2025-2026"
  isSummer?: boolean; // Summer semester (merges into previous semester for ĐTBHK)
  mergedIntoSemester?: string; // Explicit target main semester for summer courses
  courseCode: string; // Mã môn (e.g., "IT001", "MA006")
  equivalentCourseCode?: string; // Confirmed equivalent course code for ĐTBC/ĐTBCTL deduplication
  classCode?: string; // Mã lớp học phần (links to Thiên Đạo Học Lịch)
  name: string;
  credits: number; // 1..12
  hasPracticeCredits?: boolean; // Requires TH weight > 0 when true
  assessmentType?: CourseAssessmentType; // V1.1: centralized/non-centralized/oral/project/report/practice/other/unknown
  assessmentDeadline?: string; // V1.1: confirmed YYYY-MM-DD deadline for project/report/oral (no fake exam date)
  status: CourseScoreStatus;
  locked: boolean; // Locked courses cannot be modified by Target Optimizer or AI Apply
  excludedFromGpa?: boolean; // GDTC, GDQP-AN, chứng chỉ
  specialGrade?: UitSpecialGrade | null; // I (hoãn thi), M (miễn/công nhận), BL (bảo lưu)
  courseExempt?: boolean;
  examExempt?: boolean;
  recognizedCredits?: number;
  recognitionConfirmed?: boolean;
  recognitionEvidence?: string;
  recognitionDate?: string;
  isRetake?: boolean;
  isImprovement?: boolean;
  minPassScore10?: number; // Verified course-specific pass threshold (default 5.0)
  weights: CourseComponentWeights;
  scores: CourseComponentScores;
  customComponents?: EvaluationComponentItem[];
  weightMeta?: WeightSourceMeta;
  manualFinal10?: number | null; // Direct total score (published official or direct simulation)
  targetScore10?: number | null; // Per-course target score (scale 10)
  confidence?: CourseConfidence;
  aiSuggested?: boolean;
  proposedPlanLabel?: string;
  note?: string;
}

export interface UitGpaProfile {
  scope?: GpaScopeType;
  gradeViewMode?: "excel" | "cards";
  revision?: string;
  targetGpa4: number; // e.g., 3.6
  activeSemester: string;
  courses: UitCourseRecord[];
  updatedAt?: string;
}

export interface EvaluatedCourse {
  course: UitCourseRecord;
  /** Effective final score on scale 10 (null if incomplete or special grade I/M/BL). */
  score10: number | null;
  /** Strictly official/complete score10 (null if any weighted component is missing and no manualFinal10). */
  officialScore10: number | null;
  /** Unrounded weighted total if all weighted components are known. */
  rawScore10: number | null;
  /** Informational pace across known components only (NEVER treated as official total). */
  currentPace10: number | null;
  point4: number | null;
  letter: UitLetterGrade | null;
  specialGrade: UitSpecialGrade | null;
  label: string;
  passed: boolean | null;
  weightTotal: number;
  hasValidWeights: boolean;
  weightErrors: string[];
  finalWeightRatio: number; // 0..1
  /** K = sum(known_score * weight / 100) unrounded */
  knownContribution: number;
  /** Alias for backward compatibility (rounded to 2 decimals) */
  knownWeightedSum: number;
  /** W = sum(missing_weight / 100) in [0, 1] */
  missingWeightRatio: number;
  /** Minimum raw total achievable (K) */
  minReachableRaw10: number;
  /** Minimum rounded total achievable */
  minReachable10: number;
  /** Maximum raw total achievable (K + 10*W) */
  maxReachableRaw10: number;
  /** Maximum rounded total achievable */
  maxReachable10: number;
  /** Min CK score on 0.5 step to reach passing threshold; null if impossible or invalid weights */
  minFinalForPass: number | null;
  nextTier: {
    target10: number;
    target4: number;
    letter: UitLetterGrade;
    delta10: number;
    minFinalNeeded: number | null;
  } | null;
}

export interface GpaBucketSummary {
  /** Display GPA on scale 4 (rounded to 0.01); null when denominator is 0 */
  gpa4: number | null;
  /** Display GPA on scale 10 (rounded to 0.01); null when denominator is 0 */
  gpa10: number | null;
  /** Unrounded GPA on scale 4 for exact optimization; null when denominator is 0 */
  rawGpa4: number | null;
  /** Unrounded GPA on scale 10; null when denominator is 0 */
  rawGpa10: number | null;
  classification: string;
  countedCourses: number;
  creditsAttempted: number;
  creditsPassed: number;
  creditsFailed: number;
  excludedCredits: number;
  totalEligibleCreditsInScope: number;
  coverageRatio: number; // 0..1
}

export interface FullGpaReport {
  /** ĐTBC (Điểm TB chung toàn khóa — gồm cả môn chưa đạt, lấy điểm cao nhất mỗi mã môn) */
  officialDtbc: GpaBucketSummary;
  projectedDtbc: GpaBucketSummary;
  /** ĐTBCTL (Điểm TB chung tích lũy — chỉ học phần ĐẠT, lấy điểm cao nhất mỗi mã môn) */
  officialDtbctl: GpaBucketSummary;
  projectedDtbctl: GpaBucketSummary;
  /** Backward-compatible aliases (mapped to ĐTBC) */
  officialCumulative: GpaBucketSummary;
  projectedCumulative: GpaBucketSummary;
  maxPossibleCumulative4: number | null;
  maxPossibleRawCumulative4: number | null;
  /** ĐTBHK (Điểm TB học kỳ — học kỳ hè được gộp vào kỳ chính trước đó) */
  semesters: Array<{
    semester: string;
    mergedSummerSemesters: string[];
    official: GpaBucketSummary;
    projected: GpaBucketSummary;
    courseCount: number;
  }>;
  evaluatedById: Record<string, EvaluatedCourse>;
}

export interface MissingComponentTarget {
  key: string;
  label: string;
  weightPct: number;
  /** Verified 0.5-step score in a feasible combination (not an independent per-cell minimum when >1 missing) */
  neededScore: number | null;
  feasible: boolean;
}

export interface MissingComponentsSolveResult {
  hasValidWeights: boolean;
  knownContribution: number; // K
  missingWeightRatio: number; // W
  /** Exact (target - K) / W for raw total target; null if W === 0 or invalid weights */
  requiredMissingAvgRaw: number | null;
  /** Exact (target - 0.05 - K) / W for rounded half-up target; null if W === 0 or invalid weights */
  requiredMissingAvgRounded: number | null;
  feasible: boolean;
  /** Verified 0.5-step combination across missing cells */
  missingComponents: MissingComponentTarget[];
  /** True when >1 component is missing (scores represent one verified feasible combination, not independent mins) */
  isCombination: boolean;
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
  requiredFinalScore: number | null; // Min CK (0.5 step) if only CK missing or assuming others
  feasibleFinal: boolean;
  hasValidWeights: boolean;
  knownContribution: number;
  missingWeightRatio: number;
  requiredMissingAvgRaw: number | null;
  missingComponents: MissingComponentTarget[];
  isMissingCombination: boolean;
  difficulty: "Dễ" | "Trung bình" | "Khó" | "Rất khó";
  rationale: string;
}

export interface OptimizerPlan {
  duplicateOf?: "safe" | "balanced" | "breakthrough";
  id: "safe" | "balanced" | "breakthrough";
  title: string;
  subtitle: string;
  achievedRawGpa4: number | null;
  achievedGpa4: number | null;
  achievedRawGpa10: number | null;
  achievedGpa10: number | null;
  bufferRawToTarget: number;
  bufferToTarget: number;
  creditsPassed: number;
  meetsTarget: boolean;
  assumptions: string[];
  proposals: OptimizerCourseProposal[];
}

export interface TargetOptimizerResult {
  scope: GpaScopeType;
  matchMode: TargetMatchMode;
  targetGpa4: number;
  currentOfficialGpa4: number | null;
  projectedGpa4: number | null;
  projectedRawGpa4: number | null;
  maxPossibleGpa4: number | null;
  maxPossibleRawGpa4: number | null;
  gapToTarget: number | null;
  feasibility: "FEASIBLE" | "INFEASIBLE" | "INSUFFICIENT_DATA";
  theoretical: boolean;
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

/* ============================================================================
 * ROUNDING & VALIDATION HELPERS (DECIMAL HALF-UP SIMULATION)
 * ============================================================================ */

export function clampScore10(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(10, v));
}

export function validateScore10(v: number): number {
  if (!Number.isFinite(v) || v < 0 || v > 10) {
    throw new RangeError(`Điểm hệ 10 không hợp lệ (${String(v)}): phải nằm trong khoảng [0, 10].`);
  }
  return v;
}

/** Decimal half-up rounding avoiding IEEE-754 binary float drift (e.g., 8.55 -> 8.6, 1.005 -> 1.01) */
export function roundHalfUp(v: number, decimals: number): number {
  if (!Number.isFinite(v)) return 0;
  const factor = 10 ** decimals;
  const sign = v < 0 ? -1 : 1;
  const scaled = Number((Math.abs(v) * factor).toFixed(9));
  return (sign * Math.floor(scaled + 0.5)) / factor;
}

export function round1(v: number): number {
  return roundHalfUp(v, 1);
}

export function round2(v: number): number {
  return roundHalfUp(v, 2);
}

/** Component rounding to nearest 0.5 (decimal half-up) */
export function roundHalfStep(v: number): number {
  if (!Number.isFinite(v)) return 0;
  const scaled = Number((Math.max(0, Math.min(10, v)) * 2).toFixed(9));
  return Math.floor(scaled + 0.5) / 2;
}

export function convertUitScore10(
  rawScore10: number,
  opts?: { skipRounding?: boolean }
): UitGradeTier {
  validateScore10(rawScore10);
  const s = opts?.skipRounding ? rawScore10 : round1(rawScore10);
  for (const tier of UIT_GRADE_TABLE) {
    if (s >= tier.min10 - 1e-9) return tier;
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

export function normalizeCourseCodeKey(code: string): string {
  return code.trim().toUpperCase().replace(/\s+/g, "");
}

export function isSummerSemesterLabel(semester: string): boolean {
  const folded = semester
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
  return /\b(hk\s*he|hoc\s*ky\s*he|ky\s*he|summer|hk\s*3|hk3)\b/.test(folded);
}

function inferPreviousMainSemester(summerLabel: string, knownMainSemesters: string[]): string {
  // Try matching same academic year's HK2 (e.g., "HK Hè 2025-2026" -> "HK2 2025-2026")
  const yearMatch = summerLabel.match(/(\d{4}\s*[-–]\s*\d{4})/);
  if (yearMatch) {
    const yearToken = yearMatch[1].replace(/\s+/g, "").replace("–", "-");
    const hk2Match = knownMainSemesters.find((s) => {
      const norm = s.replace(/\s+/g, "").replace("–", "-").toLowerCase();
      return norm.includes(yearToken) && /(hk2|hocky2|ky2)/.test(norm.normalize("NFD").replace(/[\u0300-\u036f]/g, ""));
    });
    if (hk2Match) return hk2Match;
  }
  // Unknown year or missing HK2: never guess from the order in which rows arrived.
  return summerLabel;
}

/* ============================================================================
 * COMPONENT & WEIGHT EVALUATION (4 OFFICIAL GROUPS + SUB-ITEMS)
 * ============================================================================ */

function aggregateSubItems(comp: EvaluationComponentItem): number | null {
  if (!Array.isArray(comp.subItems) || comp.subItems.length === 0) {
    return comp.score !== null && Number.isFinite(comp.score) ? roundHalfStep(comp.score) : null;
  }
  // Sub-items must have a confirmed rule and all scores present
  if (comp.subItems.some((s) => s.score === null || !Number.isFinite(s.score))) {
    return null;
  }
  if (!comp.subRuleConfirmed || !comp.subAggregationRule) return null;
  const rule = comp.subAggregationRule;
  if (rule === "weighted") {
    const totalW = comp.subItems.reduce((acc, s) => acc + Math.max(0, Number(s.weight) || 0), 0);
    if (totalW <= 0) return null;
    const sum = comp.subItems.reduce((acc, s) => acc + clampScore10(s.score!) * (Math.max(0, Number(s.weight) || 0) / totalW), 0);
    return roundHalfStep(sum);
  }
  const avg = comp.subItems.reduce((acc, s) => acc + clampScore10(s.score!), 0) / comp.subItems.length;
  return roundHalfStep(avg);
}

export function getEffectiveComponents(course: UitCourseRecord): {
  items: Array<{
    id: string;
    label: string;
    group: OfficialComponentGroup;
    weightPct: number;
    ratio: number;
    val: number | null;
    isFinal: boolean;
    isPractice: boolean;
  }>;
  totalWeight: number;
  hasValidWeights: boolean;
  weightErrors: string[];
} {
  const weightErrors: string[] = [];
  const invalidScore = (v: unknown) => v != null && (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > 10);
  if (Object.values(course.scores).some(invalidScore) || invalidScore(course.manualFinal10))
    weightErrors.push("Điểm không hợp lệ, hãy kiểm tra lại thang 0–10.");

  if (Array.isArray(course.customComponents) && course.customComponents.length > 0) {
    let hasNegative = false;
    let totalWeight = 0;
    const items = course.customComponents.map((c) => {
      if (invalidScore(c.score) || c.subItems?.some(item => invalidScore(item.score))) {
        weightErrors.push("Điểm thành phần ngoài thang 0–10.");
      }
      if (c.subItems?.length && (!c.subRuleConfirmed || !c.subAggregationRule ||
        (c.subAggregationRule === "weighted" && (c.subItems.some(sub => typeof sub.weight !== "number" || !Number.isFinite(sub.weight) || sub.weight < 0)
          || !c.subItems.some(sub => (sub.weight ?? 0) > 0))))) {
        weightErrors.push("Chưa xác nhận cách tổng hợp hoặc tỷ trọng điểm con.");
      }
      const rawW = c.weight;
      if (!Number.isFinite(rawW) || rawW < 0) hasNegative = true;
      const w = Number.isFinite(rawW) && rawW > 0 ? rawW : 0;
      totalWeight += w;
      const folded = c.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
      const isFinal = Boolean(c.isFinal) || c.group === "ck" || /cuoi ky|final|\bck\b/.test(folded);
      const isPractice = Boolean(c.isPractice) || c.group === "th" || /thuc hanh|\bth\b|\blab\b/.test(folded);
      const group: OfficialComponentGroup =
        c.group ?? (isFinal ? "ck" : isPractice ? "th" : /giua ky|\bgk\b|midterm/.test(folded) ? "gk" : "qt");
      return {
        id: c.id,
        label: c.name,
        group,
        weightPct: w,
        ratio: w / 100,
        val: aggregateSubItems(c),
        isFinal,
        isPractice,
      };
    });

    if (hasNegative) weightErrors.push("Trọng số không được âm.");
    if (Math.abs(totalWeight - 100) > 1e-6) {
      weightErrors.push(`Tổng trọng số phải bằng đúng 100% (hiện tại: ${round1(totalWeight)}%).`);
    }
    const finalWeight = items.filter((i) => i.isFinal).reduce((s, i) => s + i.weightPct, 0);
    if (finalWeight <= 0) {
      weightErrors.push("Thiếu trọng số Cuối kỳ (CK phải > 0%).");
    }
    if (course.hasPracticeCredits) {
      const thWeight = items.filter((i) => i.isPractice).reduce((s, i) => s + i.weightPct, 0);
      if (thWeight <= 0) {
        weightErrors.push("Học phần có tín chỉ thực hành bắt buộc trọng số Thực hành (TH > 0%).");
      }
    }

    return {
      items,
      totalWeight: round1(totalWeight),
      hasValidWeights: weightErrors.length === 0,
      weightErrors,
    };
  }

  const rawWeights = [
    Number(course.weights.qt),
    Number(course.weights.gk),
    Number(course.weights.th),
    Number(course.weights.da),
    Number(course.weights.ck),
  ];
  if (Object.values(course.weights).some(w => typeof w !== "number") || rawWeights.some((w) => !Number.isFinite(w) || w < 0)) {
    weightErrors.push("Trọng số không được âm.");
  }

  const raw: Array<{
    id: keyof CourseComponentScores;
    label: string;
    group: OfficialComponentGroup;
    w: number;
    val: number | null;
    isFinal: boolean;
    isPractice: boolean;
  }> = [
    { id: "qt", label: "Quá trình", group: "qt", w: Math.max(0, Number(course.weights.qt) || 0), val: course.scores.qt, isFinal: false, isPractice: false },
    { id: "gk", label: "Giữa kỳ", group: "gk", w: Math.max(0, Number(course.weights.gk) || 0), val: course.scores.gk, isFinal: false, isPractice: false },
    { id: "th", label: "Thực hành", group: "th", w: Math.max(0, Number(course.weights.th) || 0), val: course.scores.th, isFinal: false, isPractice: true },
    { id: "da", label: "Đồ án (thuộc QT)", group: "qt", w: Math.max(0, Number(course.weights.da) || 0), val: course.scores.da, isFinal: false, isPractice: false },
    { id: "ck", label: "Cuối kỳ", group: "ck", w: Math.max(0, Number(course.weights.ck) || 0), val: course.scores.ck, isFinal: true, isPractice: false },
  ];

  const totalWeight = raw.reduce((s, r) => s + r.w, 0);
  if (Math.abs(totalWeight - 100) > 1e-6) {
    weightErrors.push(`Tổng trọng số phải bằng đúng 100% (hiện tại: ${round1(totalWeight)}%).`);
  }
  if ((Number(course.weights.ck) || 0) <= 0) {
    weightErrors.push("Thiếu trọng số Cuối kỳ (CK phải > 0%).");
  }
  if (course.hasPracticeCredits && (Number(course.weights.th) || 0) <= 0) {
    weightErrors.push("Học phần có tín chỉ thực hành bắt buộc trọng số Thực hành (TH > 0%).");
  }

  return {
    items: raw.map((r) => ({
      id: r.id,
      label: r.label,
      group: r.group,
      weightPct: r.w,
      ratio: r.w / 100,
      val: r.val !== null && Number.isFinite(r.val) ? roundHalfStep(r.val) : null,
      isFinal: r.isFinal,
      isPractice: r.isPractice,
    })),
    totalWeight: round1(totalWeight),
    hasValidWeights: weightErrors.length === 0,
    weightErrors,
  };
}

/* ============================================================================
 * 0.5-STEP MISSING COMPONENT SOLVER (VERIFIED AGAINST FINAL ROUNDING)
 * ============================================================================ */

/**
 * Compute required Cuối kỳ score on 0.5 step (0.0, 0.5, ..., 10.0) to achieve
 * `round1(total) >= targetTotal10`.
 * - If only CK is missing: sweeps 0.0..10.0 by 0.5 and verifies final rounding directly.
 * - Multiple missing components: use the same verified combination shown in the plan.
 */
export function computeRequiredFinalScore(
  course: UitCourseRecord,
  targetTotal10: number
): { required: number | null; feasible: boolean } {
  const { items, hasValidWeights } = getEffectiveComponents(course);
  if (!hasValidWeights) {
    return { required: null, feasible: true };
  }
  const solution = computeMissingComponentTargets(course, targetTotal10);
  const missingFinals = items.filter(p => p.isFinal && p.weightPct > 0 && p.val === null);
  const required = missingFinals.length === 1
    ? solution.missingComponents.find(m => m.key === missingFinals[0].id)?.neededScore ?? null
    : null;
  return { required, feasible: solution.feasible };
}

/**
 * Solve missing component targets with K (known contribution) and W (missing weight ratio):
 * - Feasible raw interval: [K, K + 10W]
 * - Required weighted average across missing cells:
 *     raw target: (target - K) / W
 *     rounded half-up target: (target - 0.05 - K) / W
 * - Single missing cell: sweeps 0.0..10.0 by 0.5 and verifies round1(K + s*W) >= target.
 * - Multiple missing cells: constructs and verifies a balanced 0.5-step feasible combination.
 */
export function computeMissingComponentTargets(
  course: UitCourseRecord,
  targetTotal10: number,
  opts?: { strictRaw?: boolean }
): MissingComponentsSolveResult {
  const { items, hasValidWeights } = getEffectiveComponents(course);
  if (!hasValidWeights) {
    return {
      hasValidWeights: false,
      knownContribution: 0,
      missingWeightRatio: 0,
      requiredMissingAvgRaw: null,
      requiredMissingAvgRounded: null,
      feasible: false,
      missingComponents: [],
      isCombination: false,
    };
  }

  let knownContribution = 0;
  const missing: Array<{ key: string; label: string; weightPct: number; ratio: number }> = [];

  for (const item of items) {
    if (item.weightPct <= 0) continue;
    if (item.val !== null && Number.isFinite(item.val)) {
      knownContribution += clampScore10(item.val) * item.ratio;
    } else {
      missing.push({ key: item.id, label: item.label, weightPct: item.weightPct, ratio: item.ratio });
    }
  }

  const missingWeightRatio = missing.reduce((s, m) => s + m.weightPct, 0) / 100;
  const meets = (rawVal: number) =>
    opts?.strictRaw ? rawVal >= targetTotal10 - 1e-9 : round1(rawVal) >= targetTotal10 - 1e-9;

  if (missingWeightRatio <= 1e-9) {
    return {
      hasValidWeights: true,
      knownContribution,
      missingWeightRatio: 0,
      requiredMissingAvgRaw: null,
      requiredMissingAvgRounded: null,
      feasible: meets(knownContribution),
      missingComponents: [],
      isCombination: false,
    };
  }

  const requiredMissingAvgRaw = (targetTotal10 - knownContribution) / missingWeightRatio;
  const requiredMissingAvgRounded = (targetTotal10 - 0.05 - knownContribution) / missingWeightRatio;
  const maxRaw = knownContribution + 10 * missingWeightRatio;

  if (!meets(maxRaw)) {
    return {
      hasValidWeights: true,
      knownContribution,
      missingWeightRatio,
      requiredMissingAvgRaw,
      requiredMissingAvgRounded,
      feasible: false,
      missingComponents: missing.map((m) => ({
        key: m.key,
        label: m.label,
        weightPct: m.weightPct,
        neededScore: null,
        feasible: false,
      })),
      isCombination: missing.length > 1,
    };
  }

  // Case 1: Single missing component — exact 0.5-step sweep
  if (missing.length === 1) {
    let chosen: number | null = null;
    for (let half = 0; half <= 20; half++) {
      const s = half * 0.5;
      if (meets(knownContribution + s * missing[0].ratio)) {
        chosen = s;
        break;
      }
    }
    return {
      hasValidWeights: true,
      knownContribution,
      missingWeightRatio,
      requiredMissingAvgRaw,
      requiredMissingAvgRounded,
      feasible: chosen !== null,
      missingComponents: [
        {
          key: missing[0].key,
          label: missing[0].label,
          weightPct: missing[0].weightPct,
          neededScore: chosen,
          feasible: chosen !== null,
        },
      ],
      isCombination: false,
    };
  }

  // Case 2: Multiple missing components — build a verified balanced 0.5-step combination
  const targetAvg = opts?.strictRaw ? requiredMissingAvgRaw : requiredMissingAvgRounded;
  const baseHalf = Math.max(0, Math.min(20, Math.floor(Math.max(0, targetAvg) * 2)));
  const halfSteps = missing.map(() => baseHalf);

  const currentRaw = () =>
    knownContribution + missing.reduce((acc, m, idx) => acc + halfSteps[idx] * 0.5 * m.ratio, 0);

  // Increment lowest-scored missing cells by +0.5 (preferring larger weight on ties) until verified
  let guard = 0;
  while (!meets(currentRaw()) && guard < missing.length * 25) {
    guard++;
    let bestIdx = -1;
    let bestHalf = 21;
    let bestWeight = -1;
    for (let i = 0; i < missing.length; i++) {
      if (halfSteps[i] >= 20) continue;
      if (halfSteps[i] < bestHalf || (halfSteps[i] === bestHalf && missing[i].weightPct > bestWeight)) {
        bestHalf = halfSteps[i];
        bestWeight = missing[i].weightPct;
        bestIdx = i;
      }
    }
    if (bestIdx < 0) break;
    halfSteps[bestIdx]++;
  }

  const verifiedFeasible = meets(currentRaw());
  return {
    hasValidWeights: true,
    knownContribution,
    missingWeightRatio,
    requiredMissingAvgRaw,
    requiredMissingAvgRounded,
    feasible: verifiedFeasible,
    missingComponents: missing.map((m, idx) => ({
      key: m.key,
      label: m.label,
      weightPct: m.weightPct,
      neededScore: verifiedFeasible ? halfSteps[idx] * 0.5 : null,
      feasible: verifiedFeasible,
    })),
    isCombination: true,
  };
}

/* ============================================================================
 * COURSE EVALUATION (STRICT NULL VS 0, NO PARTIAL DIVISION AS OFFICIAL)
 * ============================================================================ */

export function evaluateCourse(course: UitCourseRecord): EvaluatedCourse {
  const { items, totalWeight, hasValidWeights, weightErrors } = getEffectiveComponents(course);
  const specialGrade = course.specialGrade ?? null;

  let knownContribution = 0;
  let knownWeightPct = 0;
  let missingWeightPct = 0;
  let finalWeightPct = 0;

  for (const p of items) {
    if (p.weightPct <= 0) continue;
    if (p.isFinal) finalWeightPct += p.weightPct;
    if (p.val !== null && Number.isFinite(p.val)) {
      const clamped = clampScore10(p.val);
      knownContribution += clamped * p.ratio;
      knownWeightPct += p.weightPct;
    } else {
      missingWeightPct += p.weightPct;
    }
  }
  const knownWeight = knownWeightPct / 100;
  const missingWeightRatio = missingWeightPct / 100;
  const finalWeightRatio = finalWeightPct / 100;

  // Special grades I / M / BL have no numeric score and do not enter GPA
  if (specialGrade) {
    const specialLabels: Record<UitSpecialGrade, string> = {
      I: "Hoãn thi (I)",
      M: "Miễn / Công nhận (M)",
      BL: "Bảo lưu (BL)",
    };
    return {
      course,
      score10: null,
      officialScore10: null,
      rawScore10: null,
      currentPace10: null,
      point4: null,
      letter: null,
      specialGrade,
      label: specialLabels[specialGrade],
      passed: null,
      weightTotal: totalWeight,
      hasValidWeights,
      weightErrors,
      finalWeightRatio,
      knownContribution,
      knownWeightedSum: round2(knownContribution),
      missingWeightRatio,
      minReachableRaw10: 0,
      minReachable10: 0,
      maxReachableRaw10: 0,
      maxReachable10: 0,
      minFinalForPass: null,
      nextTier: null,
    };
  }

  const currentPace10 = knownWeight > 1e-9 ? round1(clampScore10(knownContribution / knownWeight)) : null;

  let rawScore10: number | null = null;
  let officialScore10: number | null = null;

  if (course.manualFinal10 != null && Number.isFinite(course.manualFinal10) && course.manualFinal10 >= 0 && course.manualFinal10 <= 10) {
    const valid = clampScore10(course.manualFinal10);
    rawScore10 = valid;
    // Never re-round an already published official score
    officialScore10 = course.status === "official" ? valid : round1(valid);
  } else if (hasValidWeights && missingWeightRatio <= 1e-9) {
    rawScore10 = clampScore10(knownContribution);
    officialScore10 = round1(rawScore10);
  } else {
    // Missing components and no manualFinal10 -> official/final score MUST be null!
    rawScore10 = null;
    officialScore10 = null;
  }

  const score10 = officialScore10;

  let minReachableRaw10 = 0;
  let maxReachableRaw10 = 10.0;
  if ((course.locked || course.status === "official") && score10 !== null) {
    minReachableRaw10 = score10;
    maxReachableRaw10 = score10;
  } else if (hasValidWeights) {
    minReachableRaw10 = clampScore10(knownContribution);
    maxReachableRaw10 = clampScore10(knownContribution + 10 * missingWeightRatio);
  } else {
    minReachableRaw10 = 0;
    maxReachableRaw10 = 10.0;
  }

  const minReachable10 = round1(minReachableRaw10);
  const maxReachable10 = round1(maxReachableRaw10);

  const tier =
    score10 !== null
      ? convertUitScore10(score10, { skipRounding: course.status === "official" && course.manualFinal10 != null })
      : null;

  const passThreshold = Math.max(5, course.minPassScore10 ?? 5);
  const passed = tier ? score10! >= passThreshold - 1e-9 && tier.passed : null;

  const passCalc = computeRequiredFinalScore(course, passThreshold);

  let nextTier: EvaluatedCourse["nextTier"] = null;
  if (score10 !== null && score10 < 9.0) {
    const currentIdx = UIT_GRADE_TABLE.findIndex((t) => score10 >= t.min10 - 1e-9);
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
    officialScore10,
    rawScore10,
    currentPace10,
    point4: tier ? tier.point4 : null,
    letter: tier ? tier.letter : null,
    specialGrade: null,
    label: tier ? tier.label : knownWeight > 0 ? "Thiếu điểm thành phần" : "Chưa có điểm",
    passed,
    weightTotal: totalWeight,
    hasValidWeights,
    weightErrors,
    finalWeightRatio,
    knownContribution,
    knownWeightedSum: round2(knownContribution),
    missingWeightRatio,
    minReachableRaw10,
    minReachable10,
    maxReachableRaw10,
    maxReachable10,
    minFinalForPass: passCalc.feasible ? passCalc.required : null,
    nextTier,
  };
}

/* ============================================================================
 * BUCKET SUMMARY & FULL REPORT (ĐTBHK, ĐTBC, ĐTBCTL)
 * ============================================================================ */

export function isPhysicalOrDefense(course: Pick<UitCourseRecord,"courseCode"|"name">): boolean {
  const name = course.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  return /^(PE|ME)\d+$/.test(normalizeCourseCodeKey(course.courseCode))
    || /^(giao duc (the chat|quoc phong)|gdtc|gdqp)\b/.test(name.trim());
}

function isExcludedFromGpa(course: UitCourseRecord): boolean {
  return Boolean(course.excludedFromGpa || course.courseExempt || course.specialGrade || isPhysicalOrDefense(course));
}

function requirementCode(course: UitCourseRecord): string {
  if (course.equivalentCourseCode && course.equivalentCourseCode.trim()) {
    return normalizeCourseCodeKey(course.equivalentCourseCode);
  }
  return normalizeCourseCodeKey(course.courseCode);
}

// Distinct simultaneous sections remain separate pending explicit equivalence.
// A change of section across terms alone does not create another requirement.
function identityFor(courses: UitCourseRecord[]) {
  const sections = new Map<string, Set<string>>();
  const termKey = (c: UitCourseRecord) => JSON.stringify([normalizeCourseCodeKey(c.courseCode), c.semester.trim()]);
  for (const c of courses) {
    if (!c.classCode || c.equivalentCourseCode || c.isRetake || c.isImprovement) continue;
    const key = termKey(c);
    const codes = sections.get(key) ?? new Set<string>();
    codes.add(normalizeCourseCodeKey(c.classCode));
    sections.set(key, codes);
  }
  return (c: UitCourseRecord) => {
    const base = requirementCode(c) || c.id;
    const codes = sections.get(termKey(c));
    const section = normalizeCourseCodeKey(c.classCode ?? "");
    if (codes && codes.size > 1 && codes.has(section) && !c.equivalentCourseCode) {
      // Link later attempts to the base section only.
      if (section !== [...codes].sort()[0]) return JSON.stringify([base, section]);
    }
    return base;
  };
}

export function coursesInScope(courses: UitCourseRecord[], scope: GpaScopeType) {
  if (["dtbc", "dtbctl", "cumulative"].includes(scope)) return courses;
  const terms = [...new Set(courses.filter(c => !c.isSummer && !isSummerSemesterLabel(c.semester))
    .map(c => c.semester.trim() || "HK hiện tại"))];
  return courses.filter(c => {
    const term = c.semester.trim() || "HK hiện tại";
    if (c.isSummer || isSummerSemesterLabel(term)) {
      return (c.mergedIntoSemester?.trim() || inferPreviousMainSemester(term, terms)) === scope;
    }
    return term === scope;
  });
}

export function computeCreditDashboard(
  courses: UitCourseRecord[], scope: GpaScopeType = "dtbc",
  targets: Record<string, number> = {}
) {
  const scoped = coursesInScope(courses, scope);
  const evaluated = scoped.map(evaluateCourse);
  const summary = computeBucketSummary(evaluated, {
    officialOnly: true, deduplicateByCourseCode: ["dtbc", "dtbctl", "cumulative"].includes(scope),
    passedOnly: scope === "dtbctl"
  });
  const getKey = identityFor(scoped);
  const groups = new Map<string, EvaluatedCourse[]>();
  const result = { listed: 0, registered: 0, passed: 0, recognized: 0, accumulated: 0,
    predicted: 0, inProgress: 0, failed: 0, exempt: 0,
    eligible: summary.totalEligibleCreditsInScope, graded: summary.creditsAttempted };
  for (const e of evaluated) {
    const key = getKey(e.course);
    const group = groups.get(key) ?? [];
    group.push(e);
    groups.set(key, group);
  }
  for (const group of groups.values()) {
    let passed = 0, recognized = 0, predicted = 0, pending = 0, failed = 0, exempt = 0;
    for (const e of group) {
      const c = e.course;
      const cr = Number.isFinite(c.credits) ? Math.max(0, c.credits) : 0;
      result.listed += cr;
      const amount = c.recognizedCredits;
      if (c.recognitionConfirmed === true && typeof c.recognitionEvidence === "string" && c.recognitionEvidence.trim() && typeof amount === "number" && amount > 0 && amount <= cr) {
        recognized = Math.max(recognized, amount);
      }
      if (c.courseExempt || c.specialGrade === "M" || c.specialGrade === "BL") {
        exempt = Math.max(exempt, cr);
        continue;
      }
      result.registered += cr;
      if (c.status === "official" && e.passed !== null) {
        if (e.passed) passed = Math.max(passed, cr);
        else failed = Math.max(failed, cr);
      } else {
        pending = Math.max(pending, cr);
        const score = c.locked ? e.score10 : (targets[c.id] ?? c.targetScore10 ?? e.score10);
        if (!c.specialGrade && score !== null && score >= Math.max(5, c.minPassScore10 ?? 5) && score <= e.maxReachable10)
          predicted = Math.max(predicted, cr);
      }
    }
    const earned = Math.max(passed, recognized);
    result.passed += passed;
    result.recognized += recognized;
    result.accumulated += earned;
    result.predicted += Math.max(earned, predicted);
    result.inProgress += Math.max(0, pending - earned);
    result.failed += Math.max(0, failed - earned);
    result.exempt += exempt;
  }
  return result;
}

/**
 * Compute credit-weighted GPA bucket summary.
 * - Excludes GDTC, GDQP-AN, and special grades I/M/BL.
 * - When `deduplicateByCourseCode` is true: keeps highest score10 per courseCode (or confirmed equivalent).
 * - When `passedOnly` is true (ĐTBCTL): counts only passed courses.
 * - Returns null for gpa4/gpa10/rawGpa4/rawGpa10 when denominator is 0.
 */
export function computeBucketSummary(
  evaluated: EvaluatedCourse[],
  opts: { officialOnly: boolean; deduplicateByCourseCode: boolean; passedOnly?: boolean }
): GpaBucketSummary {
  const getDeduplicationKey = identityFor(evaluated.map(e => e.course));
  let excludedCredits = 0;
  const nonExcludedAll: EvaluatedCourse[] = [];

  for (const ev of evaluated) {
    if (isExcludedFromGpa(ev.course)) {
      excludedCredits += Math.max(0, Number(ev.course.credits) || 0);
    } else {
      nonExcludedAll.push(ev);
    }
  }

  // Calculate total eligible credits in scope (deduplicated if cumulative) for coverage ratio
  let totalEligibleCreditsInScope = 0;
  if (opts.deduplicateByCourseCode) {
    const crByKey = new Map<string, number>();
    for (const ev of nonExcludedAll) {
      const key = getDeduplicationKey(ev.course) || ev.course.id;
      const cr = Math.max(0, Number(ev.course.credits) || 0);
      crByKey.set(key, Math.max(crByKey.get(key) ?? 0, cr));
    }
    for (const cr of crByKey.values()) totalEligibleCreditsInScope += cr;
  } else {
    totalEligibleCreditsInScope = nonExcludedAll.reduce((s, ev) => s + Math.max(0, Number(ev.course.credits) || 0), 0);
  }

  const scoredEligible = nonExcludedAll.filter((ev) => {
    if (ev.score10 === null || ev.point4 === null) return false;
    if (opts.officialOnly && ev.course.status !== "official") return false;
    return true;
  });

  let effectiveList = scoredEligible;
  if (opts.deduplicateByCourseCode) {
    const bestByCode = new Map<string, EvaluatedCourse>();
    const noCodeList: EvaluatedCourse[] = [];
    for (const ev of scoredEligible) {
      const key = getDeduplicationKey(ev.course);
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

  if (opts.passedOnly) {
    effectiveList = effectiveList.filter((ev) => ev.passed === true);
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

  const rawGpa4 = totalCredits > 0 ? sum4 / totalCredits : null;
  const rawGpa10 = totalCredits > 0 ? sum10 / totalCredits : null;
  const gpa4 = rawGpa4 !== null ? round2(rawGpa4) : null;
  const gpa10 = rawGpa10 !== null ? round2(rawGpa10) : null;
  const coverageRatio =
    totalEligibleCreditsInScope > 0 ? Math.min(1, totalCredits / totalEligibleCreditsInScope) : 0;

  return {
    gpa4,
    gpa10,
    rawGpa4,
    rawGpa10,
    classification: gpa4 !== null ? classifyGpa4(gpa4) : "Chưa xếp loại",
    countedCourses: effectiveList.length,
    creditsAttempted: totalCredits,
    creditsPassed,
    creditsFailed,
    excludedCredits,
    totalEligibleCreditsInScope,
    coverageRatio,
  };
}

export function computeFullGpaReport(courses: UitCourseRecord[]): FullGpaReport {
  const evaluated = courses.map(evaluateCourse);
  const evaluatedById: Record<string, EvaluatedCourse> = {};
  for (const ev of evaluated) evaluatedById[ev.course.id] = ev;

  const officialDtbc = computeBucketSummary(evaluated, {
    officialOnly: true,
    deduplicateByCourseCode: true,
    passedOnly: false,
  });
  const projectedDtbc = computeBucketSummary(evaluated, {
    officialOnly: false,
    deduplicateByCourseCode: true,
    passedOnly: false,
  });
  const officialDtbctl = computeBucketSummary(evaluated, {
    officialOnly: true,
    deduplicateByCourseCode: true,
    passedOnly: true,
  });
  const projectedDtbctl = computeBucketSummary(evaluated, {
    officialOnly: false,
    deduplicateByCourseCode: true,
    passedOnly: true,
  });

  // Compute max possible ĐTBC GPA4 assuming every unlocked eligible course hits maxReachable10
  const maxSimCourses: EvaluatedCourse[] = evaluated.map((ev) => {
    if (isExcludedFromGpa(ev.course)) return ev;
    if (ev.course.locked || (ev.course.status === "official" && ev.score10 !== null)) return ev;
    const maxTier = convertUitScore10(ev.maxReachable10);
    return {
      ...ev,
      score10: ev.maxReachable10,
      point4: maxTier.point4,
      letter: maxTier.letter,
      passed: maxTier.passed && ev.maxReachable10 >= (ev.course.minPassScore10 ?? 5),
    };
  });
  const maxSummary = computeBucketSummary(maxSimCourses, {
    officialOnly: false,
    deduplicateByCourseCode: true,
    passedOnly: false,
  });

  // Group by semester — merge summer semesters into the previous main semester per UIT rules
  const mainSemesterOrder: string[] = [];
  for (const ev of evaluated) {
    const sem = ev.course.semester.trim() || "HK hiện tại";
    const isSummer = Boolean(ev.course.isSummer) || isSummerSemesterLabel(sem);
    if (!isSummer && !mainSemesterOrder.includes(sem)) {
      mainSemesterOrder.push(sem);
    }
  }

  const semMap = new Map<string, { list: EvaluatedCourse[]; mergedSummer: Set<string> }>();
  for (const ev of evaluated) {
    const rawSem = ev.course.semester.trim() || "HK hiện tại";
    const isSummer = Boolean(ev.course.isSummer) || isSummerSemesterLabel(rawSem);
    let targetSem = rawSem;
    if (isSummer) {
      targetSem =
        ev.course.mergedIntoSemester?.trim() ||
        inferPreviousMainSemester(rawSem, mainSemesterOrder);
    }
    const bucket = semMap.get(targetSem) ?? { list: [], mergedSummer: new Set<string>() };
    bucket.list.push(ev);
    if (isSummer && targetSem !== rawSem) {
      bucket.mergedSummer.add(rawSem);
    }
    semMap.set(targetSem, bucket);
  }

  const semesters = Array.from(semMap.entries()).map(([semester, bucket]) => ({
    semester,
    mergedSummerSemesters: Array.from(bucket.mergedSummer),
    official: computeBucketSummary(bucket.list, {
      officialOnly: true,
      deduplicateByCourseCode: false,
      passedOnly: false,
    }),
    projected: computeBucketSummary(bucket.list, {
      officialOnly: false,
      deduplicateByCourseCode: false,
      passedOnly: false,
    }),
    courseCount: bucket.list.length,
  }));

  return {
    officialDtbc,
    projectedDtbc,
    officialDtbctl,
    projectedDtbctl,
    officialCumulative: officialDtbc,
    projectedCumulative: projectedDtbc,
    maxPossibleCumulative4: maxSummary.gpa4,
    maxPossibleRawCumulative4: maxSummary.rawGpa4,
    semesters,
    evaluatedById,
  };
}

/* ============================================================================
 * DETERMINISTIC DP TARGET OPTIMIZER (SAFE, BALANCED, BREAKTHROUGH)
 * ============================================================================ */

const PASSING_TIERS_ASC: readonly UitGradeTier[] = [
  UIT_GRADE_TABLE[4], // C  (5.0 -> 2.0, point4x2 = 4)
  UIT_GRADE_TABLE[3], // B  (6.0 -> 2.5, point4x2 = 5)
  UIT_GRADE_TABLE[2], // B+ (7.0 -> 3.0, point4x2 = 6)
  UIT_GRADE_TABLE[1], // A  (8.0 -> 3.5, point4x2 = 7)
  UIT_GRADE_TABLE[0], // A+ (9.0 -> 4.0, point4x2 = 8)
];

function buildCourseProposal(
  ev: EvaluatedCourse,
  targetScore10: number,
  daysLeft?: number
): OptimizerCourseProposal {
  const actualTier = convertUitScore10(targetScore10);
  const reqFinal = computeRequiredFinalScore(ev.course, targetScore10);
  const missingSolve = computeMissingComponentTargets(ev.course, targetScore10);

  const refScore = ev.score10 ?? ev.currentPace10 ?? 6.0;
  const delta = targetScore10 - refScore;
  const ckNeed = reqFinal.required ?? targetScore10;
  const conf = ev.course.confidence ?? "medium";

  let difficulty: OptimizerCourseProposal["difficulty"] = "Trung bình";
  if (
    (missingSolve.hasValidWeights && !missingSolve.feasible) ||
    !reqFinal.feasible ||
    ckNeed > 9.3 ||
    (delta > 2.2 && conf === "low")
  ) {
    difficulty = "Rất khó";
  } else if (ckNeed >= 8.3 || delta >= 1.4 || (conf === "low" && targetScore10 >= 7.5)) {
    difficulty = "Khó";
  } else if (ckNeed <= 6.5 && delta <= 0.5 && conf !== "low") {
    difficulty = "Dễ";
  }

  const reasons: string[] = [];
  if (ev.course.credits >= 4) reasons.push(`${ev.course.credits} TC (ảnh hưởng GPA cao)`);
  if (ev.nextTier && ev.nextTier.delta10 <= 0.5) reasons.push(`gần ngưỡng ${ev.nextTier.letter}`);
  if (daysLeft !== undefined && daysLeft >= 0 && daysLeft <= 10) reasons.push(`còn ${daysLeft} ngày thi`);
  if (conf === "high") reasons.push("tự tin cao");
  else if (conf === "low") reasons.push("môn khó/tự tin thấp");
  if (!missingSolve.hasValidWeights) reasons.push("thiếu trọng số 100% — chỉ mô phỏng tổng kết");

  return {
    courseId: ev.course.id,
    courseCode: ev.course.courseCode,
    name: ev.course.name,
    credits: ev.course.credits,
    currentScore10: ev.score10,
    targetScore10,
    targetPoint4: actualTier.point4,
    targetLetter: actualTier.letter,
    requiredFinalScore: missingSolve.hasValidWeights ? reqFinal.required : null,
    feasibleFinal: missingSolve.hasValidWeights ? reqFinal.feasible : true,
    hasValidWeights: missingSolve.hasValidWeights,
    knownContribution: round2(ev.knownContribution),
    missingWeightRatio: round2(ev.missingWeightRatio),
    requiredMissingAvgRaw: missingSolve.requiredMissingAvgRaw,
    missingComponents: missingSolve.missingComponents,
    isMissingCombination: missingSolve.isCombination,
    difficulty,
    rationale: reasons.length > 0 ? reasons.join(" · ") : "Phân bổ tối ưu theo tín chỉ (DP)",
  };
}

/**
 * Exact DP solver over discrete UIT passing tiers for editable courses.
 * State: totalWeightedPoint4x2 (sum of point4 * 2 * credits across editable courses).
 * At most 8 * totalCredits + 1 weighted states per layer for integer credits.
 */
function solveTierAssignmentDP(params: {
  id: "safe" | "balanced" | "breakthrough";
  editableCourses: EvaluatedCourse[];
  fixedWeightedPoint4x2: number;
  totalCredits: number;
  effectiveGoal4: number;
  examDaysByCourseKey?: Record<string, number>;
  matchMode: TargetMatchMode;
}): Map<string, number> {
  const { id, editableCourses, fixedWeightedPoint4x2, totalCredits, effectiveGoal4, matchMode } = params;
  const result = new Map<string, number>();
  if (editableCourses.length === 0) return result;

  // Determine allowed tier indices per course (always >= passing threshold, <= maxReachable10)
  const optionsPerCourse: number[][] = editableCourses.map((ev) => {
    const passMin = Math.max(5, ev.course.minPassScore10 ?? 5);
    const allowed: number[] = [];
    for (let i = 0; i < PASSING_TIERS_ASC.length; i++) {
      const t = PASSING_TIERS_ASC[i];
      if (t.max10 >= passMin && t.min10 <= ev.maxReachable10) {
        // Also ensure minReachable10 doesn't force a higher tier already
        if (ev.minReachable10 <= t.max10 + 1e-9) {
          allowed.push(i);
        }
      }
    }
    if (allowed.length === 0) {
      // Fallback to highest reachable passing tier (or C if reachable)
      let maxIdx = 0;
      for (let i = 0; i < PASSING_TIERS_ASC.length; i++) {
        if (ev.maxReachable10 >= PASSING_TIERS_ASC[i].min10 - 1e-9) maxIdx = i;
      }
      allowed.push(maxIdx);
    }
    return allowed;
  });

  // Compute cost for assigning tier `idx` to course `ev` under strategy `id`
  const tierCost = (ev: EvaluatedCourse, idx: number): number => {
    const tier = PASSING_TIERS_ASC[idx];
    const ref10 = ev.score10 ?? ev.currentPace10 ?? 6.5;
    const days = params.examDaysByCourseKey?.[normalizeCourseCodeKey(ev.course.classCode ?? "")]
      ?? params.examDaysByCourseKey?.[normalizeCourseCodeKey(ev.course.courseCode)];
    const timePressure = days != null && days >= 0 && days < 7 ? 1 + (7 - days) / 14 : 1;
    const dist = Math.max(0, attainableTierScore(ev, tier) - ref10) * timePressure;
    const confFactor = ev.course.confidence === "low" ? 1.45 : ev.course.confidence === "high" ? 0.75 : 1.0;
    const cr = ev.course.credits;

    if (id === "safe") {
      // Minimize total upward effort & avoid high spikes (especially on low-confidence courses)
      return (dist * 2.5 + idx * idx * 0.8) * confFactor + idx * 0.4;
    }
    if (id === "balanced") {
      // Penalize variance from average target tier so pressure is evenly spread
      const idealIdx = Math.max(0, Math.min(4, (effectiveGoal4 - 2.0) / 0.5));
      const spreadPenalty = Math.abs(idx - idealIdx) ** 2 * 3.0;
      return (spreadPenalty + dist * 1.4) * confFactor;
    }
    // Breakthrough: favor pushing high-credit & high-confidence courses toward A / A+
    return ((4 - idx) * cr * 0.6 + dist * 1.1) * confFactor;
  };

  // DP table: map from sumW4x2 -> { cost, choices }
  let dp = new Map<number, { cost: number; choices: number[] }>();
  dp.set(0, { cost: 0, choices: [] });

  for (let cIdx = 0; cIdx < editableCourses.length; cIdx++) {
    const ev = editableCourses[cIdx];
    const cr = ev.course.credits;
    const nextDp = new Map<number, { cost: number; choices: number[] }>();

    for (const [sumSoFar, state] of dp.entries()) {
      for (const tIdx of optionsPerCourse[cIdx]) {
        const pt4x2 = Math.round(PASSING_TIERS_ASC[tIdx].point4 * 2);
        const nextSum = sumSoFar + pt4x2 * cr;
        const nextCost = state.cost + tierCost(ev, tIdx);
        const existing = nextDp.get(nextSum);
        if (!existing || nextCost < existing.cost - 1e-9) {
          nextDp.set(nextSum, { cost: nextCost, choices: [...state.choices, tIdx] });
        }
      }
    }
    dp = nextDp;
  }

  const meetsGoal = (totalW4x2: number): boolean => {
    if (totalCredits <= 0) return false;
    const raw = totalW4x2 / (2 * totalCredits);
    if (matchMode === "display") {
      return round2(raw) >= effectiveGoal4;
    }
    return raw >= effectiveGoal4;
  };

  // Pick minimum-cost state that meets goal; if infeasible, pick highest achievable sumW4x2 (min cost on tie)
  let bestFeasible: { sum: number; cost: number; choices: number[] } | null = null;
  let bestOverall: { sum: number; cost: number; choices: number[] } | null = null;

  for (const [sumW, state] of dp.entries()) {
    const totalW = fixedWeightedPoint4x2 + sumW;
    if (!bestOverall || totalW > bestOverall.sum || (totalW === bestOverall.sum && state.cost < bestOverall.cost)) {
      bestOverall = { sum: totalW, cost: state.cost, choices: state.choices };
    }
    if (meetsGoal(totalW)) {
      if (
        !bestFeasible ||
        state.cost < bestFeasible.cost - 1e-9 ||
        (Math.abs(state.cost - bestFeasible.cost) <= 1e-9 && totalW > bestFeasible.sum)
      ) {
        bestFeasible = { sum: totalW, cost: state.cost, choices: state.choices };
      }
    }
  }

  const chosen = bestFeasible ?? bestOverall;
  if (chosen) {
    editableCourses.forEach((ev, idx) => {
      result.set(ev.course.id, chosen.choices[idx] ?? 0);
    });
  }
  return result;
}

function attainableTierScore(ev: EvaluatedCourse, tier: UitGradeTier) {
  const pass = Math.ceil((ev.course.minPassScore10 ?? 5) * 10) / 10;
  return round1(Math.min(ev.maxReachable10, Math.max(tier.min10, ev.minReachable10, pass)));
}

function buildStrategyPlan(params: {
  id: "safe" | "balanced" | "breakthrough";
  title: string;
  subtitle: string;
  targetGpa4: number;
  matchMode: TargetMatchMode;
  passedOnly: boolean;
  allScopeCourses: EvaluatedCourse[];
  editableCourses: EvaluatedCourse[];
  deduplicate: boolean;
  examDaysByCourseKey?: Record<string, number>;
}): OptimizerPlan {
  const {
    id,
    title,
    subtitle,
    targetGpa4,
    matchMode,
    passedOnly,
    allScopeCourses,
    editableCourses,
    deduplicate,
    examDaysByCourseKey,
  } = params;

  const effectiveGoal4 =
    id === "breakthrough" ? Math.min(4.0, round2(targetGpa4 + 0.15)) : targetGpa4;

  // Compute fixed contribution (locked/official eligible courses not overridden by editableCourses)
  const getDeduplicationKey = identityFor(allScopeCourses.map(e => e.course));
  const editableIds = new Set(editableCourses.map((e) => e.course.id));
  const editableKeys = new Set(editableCourses.map((e) => getDeduplicationKey(e.course)).filter(Boolean));

  const fixedCourses = allScopeCourses.filter((ev) => {
    if (isExcludedFromGpa(ev.course)) return false;
    if (editableIds.has(ev.course.id)) return false;
    if (ev.score10 === null || ev.point4 === null) return false;
    if (passedOnly && !ev.passed) return false;
    if (deduplicate) {
      const k = getDeduplicationKey(ev.course);
      if (k && editableKeys.has(k)) return false;
    }
    return true;
  });

  const fixedSummary = computeBucketSummary(fixedCourses, {
    officialOnly: false,
    deduplicateByCourseCode: deduplicate,
    passedOnly,
  });

  const fixedWeightedPoint4x2 =
    fixedSummary.rawGpa4 !== null ? fixedSummary.rawGpa4 * 2 * fixedSummary.creditsAttempted : 0;
  const editableCredits = editableCourses.reduce((s, e) => s + e.course.credits, 0);
  const totalCredits = fixedSummary.creditsAttempted + editableCredits;

  const tierIndexById = solveTierAssignmentDP({
    id,
    editableCourses,
    fixedWeightedPoint4x2,
    totalCredits,
    effectiveGoal4,
    examDaysByCourseKey,
    matchMode,
  });

  // Evaluate exact resulting summary
  const simList: EvaluatedCourse[] = allScopeCourses.map((ev) => {
    const idx = tierIndexById.get(ev.course.id);
    if (idx === undefined) return ev;
    const tier = PASSING_TIERS_ASC[idx];
    const chosen10 = attainableTierScore(ev, tier);
    const finalTier = convertUitScore10(chosen10);
    return {
      ...ev,
      score10: chosen10,
      point4: finalTier.point4,
      letter: finalTier.letter,
      passed: finalTier.passed,
    };
  });

  const finalSummary = computeBucketSummary(simList, {
    officialOnly: false,
    deduplicateByCourseCode: deduplicate,
    passedOnly,
  });

  const proposals: OptimizerCourseProposal[] = editableCourses.map((ev) => {
    const idx = tierIndexById.get(ev.course.id) ?? 0;
    const tier = PASSING_TIERS_ASC[idx];
    const targetScore10 = attainableTierScore(ev, tier);
    const daysLeft =
      examDaysByCourseKey?.[normalizeCourseCodeKey(ev.course.classCode ?? "")] ??
      examDaysByCourseKey?.[normalizeCourseCodeKey(ev.course.courseCode)];
    return buildCourseProposal(ev, targetScore10, daysLeft);
  });

  const achievedRaw4 = finalSummary.rawGpa4;
  const achieved4 = finalSummary.gpa4;
  const meetsTarget =
    achievedRaw4 !== null &&
    (matchMode === "display"
      ? (achieved4 ?? 0) >= targetGpa4
      : achievedRaw4 >= targetGpa4);

  const assumptions: string[] = [
    `Kiểm tra đạt mục tiêu theo ${matchMode === "raw" ? "GPA thô chưa làm tròn" : "GPA hiển thị 2 chữ số"}.`,
    "Mô phỏng làm tròn tổng kết 0.1 theo decimal half-up; điểm thành phần duyệt theo bước 0.5.",
    "Không sửa môn đã khóa/chính thức; không áp dụng chiến thuật cố tình rớt môn.",
  ];
  if (proposals.some((p) => !p.hasValidWeights)) {
    assumptions.push("Một số môn chưa đủ trọng số 100%: chỉ mô phỏng điểm tổng kết, không bịa điểm CK.");
  }

  return {
    id,
    title,
    subtitle,
    achievedRawGpa4: achievedRaw4,
    achievedGpa4: achieved4,
    achievedRawGpa10: finalSummary.rawGpa10,
    achievedGpa10: finalSummary.gpa10,
    bufferRawToTarget: achievedRaw4 !== null ? achievedRaw4 - targetGpa4 : -targetGpa4,
    bufferToTarget: achieved4 !== null ? round2(achieved4 - targetGpa4) : round2(-targetGpa4),
    creditsPassed: finalSummary.creditsPassed,
    meetsTarget,
    assumptions,
    proposals,
  };
}

export function optimizeGpaTarget(params: {
  courses: UitCourseRecord[];
  targetGpa4: number;
  scope?: GpaScopeType;
  matchMode?: TargetMatchMode;
  examDaysByCourseKey?: Record<string, number>;
}): TargetOptimizerResult {
  const scope = params.scope ?? "dtbc";
  const matchMode: TargetMatchMode = params.matchMode ?? "raw";
  if (!Number.isFinite(params.targetGpa4) || params.targetGpa4 < 0 || params.targetGpa4 > 4)
    throw new RangeError("Mục tiêu GPA phải thuộc khoảng 0–4.");
  const targetGpa4 = params.targetGpa4;
  const isCumulative = scope === "cumulative" || scope === "dtbc" || scope === "dtbctl";
  const passedOnly = scope === "dtbctl";
  const deduplicate = isCumulative;

  // Build semester-merged scope list if targeting a specific ĐTBHK
  const scopedCourses = coursesInScope(params.courses, scope);
  const getDeduplicationKey = identityFor(scopedCourses);
  const evaluated = scopedCourses.map(evaluateCourse);
  const officialSummary = computeBucketSummary(evaluated, {
    officialOnly: true,
    deduplicateByCourseCode: deduplicate,
    passedOnly,
  });
  const projectedSummary = computeBucketSummary(evaluated, {
    officialOnly: false,
    deduplicateByCourseCode: deduplicate,
    passedOnly,
  });

  // Deduplicate editable courses by courseCode when cumulative (pick the unlocked attempt)
  const rawEditable = evaluated.filter(
    (ev) => ev.course.credits > 0 && !isExcludedFromGpa(ev.course) && !ev.course.locked && !(ev.course.status === "official" && ev.score10 !== null)
  );
  const editable = deduplicate
    ? Array.from(
        rawEditable
          .reduce((map, ev) => {
            const k = getDeduplicationKey(ev.course) || ev.course.id;
            const prev = map.get(k);
            if (!prev || ev.maxReachable10 > prev.maxReachable10) map.set(k, ev);
            return map;
          }, new Map<string, EvaluatedCourse>())
          .values()
      )
    : rawEditable;

  // Max possible GPA4 respecting locked courses & known components
  const maxSim: EvaluatedCourse[] = evaluated.map((ev) => {
    if (isExcludedFromGpa(ev.course) || ev.course.locked || (ev.course.status === "official" && ev.score10 !== null)) return ev;
    const t = convertUitScore10(ev.maxReachable10);
    return { ...ev, score10: ev.maxReachable10, point4: t.point4, letter: t.letter, passed: t.passed && ev.maxReachable10 >= (ev.course.minPassScore10 ?? 5) };
  });
  const maxSummary = computeBucketSummary(maxSim, {
    officialOnly: false,
    deduplicateByCourseCode: deduplicate,
    passedOnly,
  });

  const totalCredits = maxSummary.creditsAttempted;
  const currentProjRaw = projectedSummary.rawGpa4;
  const lockedUnknown = evaluated.some(e => !isExcludedFromGpa(e.course) && e.course.credits > 0 && e.course.locked && e.score10 === null);
  const gapToTarget = currentProjRaw === null ? null : targetGpa4 - currentProjRaw;
  const theoretical = editable.some(e => !e.hasValidWeights);
  const cannotPass = editable.some(e => e.maxReachable10 < Math.max(5, e.course.minPassScore10 ?? 5));

  const feasible = !lockedUnknown && !cannotPass &&
    maxSummary.creditsAttempted > 0 &&
    maxSummary.rawGpa4 !== null &&
    (matchMode === "display"
      ? (maxSummary.gpa4 ?? 0) >= targetGpa4
      : maxSummary.rawGpa4 >= targetGpa4);

  // High-impact courses (sorted by potential GPA gain)
  const highImpactCourses = editable
    .filter(ev => ev.point4 !== null && totalCredits > 0)
    .map((ev) => {
      const cur4 = ev.point4!;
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
    editable.length > 0 && !cannotPass && !lockedUnknown
      ? [
          buildStrategyPlan({
            id: "safe",
            title: "An toàn",
            subtitle: "Ưu tiên 100% qua môn (≥ 5.0), đạt mục tiêu theo GPA thô với mức tăng tối thiểu",
            targetGpa4,
            matchMode,
            passedOnly,
            allScopeCourses: evaluated,
            editableCourses: editable,
            deduplicate,
            examDaysByCourseKey: params.examDaysByCourseKey,
          }),
          buildStrategyPlan({
            id: "balanced",
            title: "Cân bằng",
            subtitle: "Phân bổ đều mục tiêu điểm theo tín chỉ, tránh dồn áp lực vào 1 môn",
            targetGpa4,
            matchMode,
            passedOnly,
            allScopeCourses: evaluated,
            editableCourses: editable,
            deduplicate,
            examDaysByCourseKey: params.examDaysByCourseKey,
          }),
          buildStrategyPlan({
            id: "breakthrough",
            title: "Bứt phá",
            subtitle: "Tạo khoảng dự phòng (+0.15 GPA), đẩy mạnh môn nhiều tín chỉ lên A / A+",
            targetGpa4,
            matchMode,
            passedOnly,
            allScopeCourses: evaluated,
            editableCourses: editable,
            deduplicate,
            examDaysByCourseKey: params.examDaysByCourseKey,
          }),
        ]
      : [];

  const seen = new Map<string, OptimizerPlan["id"]>();
  for (const plan of plans) {
    const key = JSON.stringify(plan.proposals.map(p => [p.courseId, p.targetScore10]));
    if (seen.has(key)) plan.duplicateOf = seen.get(key);
    else seen.set(key, plan.id);
  }
  let reason: string;
  if (lockedUnknown) {
    reason = "Môn đang khóa chưa có điểm tổng kết. Chưa đủ dữ liệu để xác định trần GPA.";
  } else if (cannotPass) {
    reason = "Có học phần không thể đạt ngưỡng qua môn dù đạt tối đa các điểm còn thiếu.";
  } else if (maxSummary.creditsAttempted === 0) {
    reason = "Chưa có môn học tính GPA nào đủ dữ liệu trong phạm vi đã chọn.";
  } else if (editable.length === 0) {
    const curDisplay = projectedSummary.gpa4 !== null ? projectedSummary.gpa4.toFixed(2) : "—";
    reason = feasible
      ? `Đã đạt mục tiêu ${targetGpa4.toFixed(2)} (GPA hiện tại: ${curDisplay}).`
      : `Tất cả các môn đều đã khóa/chính thức. GPA hiện tại ${curDisplay} chưa đạt ${targetGpa4.toFixed(2)}.`;
  } else if (feasible) {
    const projDisplay = projectedSummary.gpa4 !== null ? projectedSummary.gpa4.toFixed(2) : "—";
    const maxDisplay = maxSummary.gpa4 !== null ? maxSummary.gpa4.toFixed(2) : "—";
    reason =
      projectedSummary.rawGpa4 !== null && projectedSummary.rawGpa4 >= targetGpa4
        ? `Mục tiêu ${targetGpa4.toFixed(2)} đang ĐẠT theo GPA thô hiện tại (${projectedSummary.rawGpa4.toFixed(4)} → hiển thị ${projDisplay} / trần ${maxDisplay}).`
        : `Mục tiêu ${targetGpa4.toFixed(2)} KHẢ THI (trần tối đa đạt được: ${maxDisplay}, GPA thô tối đa: ${(maxSummary.rawGpa4 ?? 0).toFixed(4)}).`;
  } else {
    const maxRaw = (maxSummary.rawGpa4 ?? 0).toFixed(4);
    const maxDisplay = maxSummary.gpa4 !== null ? maxSummary.gpa4.toFixed(2) : "—";
    reason = `Mục tiêu ${targetGpa4.toFixed(2)} BẤT KHẢ THI với các môn hiện có — ngay cả khi mọi môn chưa khóa đạt tối đa, trần GPA thô chỉ đạt ${maxRaw} (hiển thị ${maxDisplay}). Cần điều chỉnh mục tiêu hoặc đăng ký học cải thiện.`;
  }

  return {
    scope,
    matchMode,
    targetGpa4,
    currentOfficialGpa4: officialSummary.gpa4,
    projectedGpa4: projectedSummary.gpa4,
    projectedRawGpa4: projectedSummary.rawGpa4,
    maxPossibleGpa4: lockedUnknown ? null : maxSummary.gpa4,
    maxPossibleRawGpa4: lockedUnknown ? null : maxSummary.rawGpa4,
    gapToTarget,
    theoretical,
    feasibility: lockedUnknown || (!cannotPass && maxSummary.rawGpa4 === null) ? "INSUFFICIENT_DATA" : feasible ? "FEASIBLE" : "INFEASIBLE",
    feasible,
    reason: (theoretical ? "Mô phỏng trần lý thuyết khi thiếu tỷ trọng. " : "") + reason,
    highImpactCourses,
    nearThresholdCourses,
    plans,
  };
}

/**
 * Deterministic verification of any AI-proposed course score adjustments.
 * - Rejects modifications to locked or official courses.
 * - Rejects or clamps out-of-range scores outside [0, 10].
 * - Recomputes exact resulting GPA4 & GPA10 using the UIT engine.
 */
export function verifyAiProposedPlan(params: {
  courses: UitCourseRecord[];
  proposed: Array<{ courseCode: string; targetScore10: number }>;
  scope?: GpaScopeType;
}): {
  validProposals: OptimizerCourseProposal[];
  rejectedNotes: string[];
  verifiedGpa4: number | null;
  verifiedRawGpa4: number | null;
  verifiedGpa10: number | null;
} {
  const scope = params.scope ?? "dtbc";
  const isCumulative = scope === "cumulative" || scope === "dtbc" || scope === "dtbctl";
  const passedOnly = scope === "dtbctl";
  const deduplicate = isCumulative;
  const rejectedNotes: string[] = [];
  const validProposals: OptimizerCourseProposal[] = [];
  const overrideById = new Map<string, number>();

  for (const item of params.proposed) {
    const codeKey = normalizeCourseCodeKey(item.courseCode);
    if (!codeKey || !Number.isFinite(item.targetScore10)) {
      rejectedNotes.push("Thiếu mã môn hoặc điểm không hợp lệ.");
      continue;
    }

    const candidates = coursesInScope(params.courses, scope).filter(
      (c) =>
        normalizeCourseCodeKey(c.courseCode) === codeKey
    );
    const target = candidates.find((c) => !c.locked && c.status !== "official") ?? candidates[0];
    if (!target) {
      rejectedNotes.push(`Bỏ qua ${item.courseCode}: không có trong bảng điểm của bạn.`);
      continue;
    }
    if (candidates.length !== 1 || overrideById.has(target.id) || isExcludedFromGpa(target)) {
      rejectedNotes.push(`Bỏ qua ${target.courseCode}: trùng, chưa rõ lớp hoặc không tính GPA.`);
      continue;
    }
    if (target.locked || (target.status === "official" && evaluateCourse(target).score10 !== null)) {
      rejectedNotes.push(`Giữ nguyên ${target.courseCode}: môn đã khóa / có điểm chính thức.`);
      continue;
    }
    if (item.targetScore10 > 10 || item.targetScore10 < 0) {
      rejectedNotes.push(`Bỏ qua ${target.courseCode}: điểm ngoài [0, 10].`);
      continue;
    }

    const ev = evaluateCourse(target);
    const clamped10 = round1(item.targetScore10);
    if (clamped10 < ev.minReachable10 || clamped10 > ev.maxReachable10) {
      rejectedNotes.push(`Bỏ qua ${target.courseCode}: điểm không phù hợp các thành phần đã biết.`);
      continue;
    }
    if (clamped10 < Math.max(5, target.minPassScore10 ?? 5)) {
      rejectedNotes.push(`Bỏ qua ${target.courseCode}: dưới ngưỡng qua môn.`);
      continue;
    }

    overrideById.set(target.id, clamped10);
    validProposals.push(buildCourseProposal(ev, clamped10));
  }

  const scoped = coursesInScope(params.courses, scope);
  const simulated: EvaluatedCourse[] = scoped.map((c) => {
    const ov = overrideById.get(c.id);
    if (ov === undefined) return evaluateCourse(c);
    return evaluateCourse({ ...c, manualFinal10: ov, status: "projected" });
  });

  const summary = computeBucketSummary(simulated, {
    officialOnly: false,
    deduplicateByCourseCode: deduplicate,
    passedOnly,
  });

  return {
    validProposals,
    rejectedNotes,
    verifiedGpa4: summary.gpa4,
    verifiedRawGpa4: summary.rawGpa4,
    verifiedGpa10: summary.gpa10,
  };
}

/* ============================================================================
 * V1.1 ADD-ONLY MULTI-IMAGE / BATCH IMPORT CLASSIFICATION & IDEMPOTENT MERGE
 * ============================================================================ */

export type ImportRecognition = Pick<UitCourseRecord, "courseExempt" | "examExempt" | "recognizedCredits" |
  "recognitionEvidence" | "recognitionConfirmed" | "recognitionDate" | "note">;

export interface ImportCandidateRow extends ImportRecognition {
  semester: string;
  courseCode: string;
  classCode?: string;
  name: string;
  credits: number;
  qt: number | null;
  gk: number | null;
  th: number | null;
  da: number | null;
  ck: number | null;
  total10: number | null;
  letterGrade?: string;
  specialGrade?: UitSpecialGrade | null;
  assessmentType?: CourseAssessmentType;
  assessmentDeadline?: string;
  weights?: Partial<CourseComponentWeights>;
  status: CourseScoreStatus;
  excludedFromGpa?: boolean;
  matchedCalendar?: boolean;
  sourceImage?: string;
}

export type AddOnlyRowAction = "new" | "existing_skip" | "needs_review" | "batch_duplicate_skip";

export interface ClassifiedImportRow {
  row: ImportCandidateRow;
  action: AddOnlyRowAction;
  reason: string;
  matchedExistingId?: string;
}

export interface AddOnlyClassificationResult {
  items: ClassifiedImportRow[];
  newRows: ClassifiedImportRow[];
  existingSkipped: ClassifiedImportRow[];
  needsReview: ClassifiedImportRow[];
  batchDuplicates: ClassifiedImportRow[];
}

/**
 * Normalizes UIT semester strings to a canonical format so equivalent labels
 * like `"1/2026-2027"`, `"HK1/2026-2027"`, `"Học kỳ 1 2026-2027"`, `"HK hiện tại"`
 * do NOT create duplicate course rows.
 */
export function normalizeSemesterLabel(raw?: string, defaultSemester: string = ""): string {
  const trimmed = (raw ?? "").trim();
  const fallback = defaultSemester.trim() ? normalizeSemesterLabel(defaultSemester, "") : "";
  if (!trimmed) return fallback;

  const folded = trimmed
    .replace(/[đĐ]/g, "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

  if (
    folded === "hk hien tai" ||
    folded === "hoc ky hien tai" ||
    folded === "hien tai" ||
    folded === "current"
  ) {
    return fallback;
  }

  // Match "1/2026-2027", "HK1 2026-2027", "HK 1/2026-2027", "Hoc ky 1 nam hoc 2026-2027"
  const m = folded.match(/(?:hk|hoc ky)?\s*([123]|he)\s*(?:nam hoc\s*)?[\/\-,\s]+\s*(\d{4})\s*[-–/]\s*(\d{4})/);
  if (m) {
    const term = m[1] === "he" ? "3" : m[1];
    return `HK${term} ${m[2]}-${m[3]}`;
  }

  // Match "2026-2027 HK1" or "2026-2027 (1)"
  const mRev = folded.match(/(\d{4})\s*[-–/]\s*(\d{4})\s*(?:hk|hoc ky|\()?\s*([123]|he)/);
  if (mRev) {
    const term = mRev[3] === "he" ? "3" : mRev[3];
    return `HK${term} ${mRev[1]}-${mRev[2]}`;
  }

  return trimmed.replace(/\s+/g, " ");
}

function normSem(s?: string, defaultSemester?: string): string {
  return normalizeSemesterLabel(s, defaultSemester).toUpperCase();
}

function matchesCourseIdentity(
  existing: { semester: string; courseCode: string; classCode?: string },
  incoming: { semester: string; courseCode: string; classCode?: string },
  defaultSemester?: string
): { matched: boolean; exact: boolean } {
  const eSem = normSem(existing.semester, defaultSemester);
  const iSem = normSem(incoming.semester, defaultSemester);
  const eCode = normalizeCourseCodeKey(existing.courseCode);
  const iCode = normalizeCourseCodeKey(incoming.courseCode);
  if (!eCode || !iCode || eCode !== iCode || eSem !== iSem) {
    return { matched: false, exact: false };
  }
  const eCls = normalizeCourseCodeKey(existing.classCode ?? "");
  const iCls = normalizeCourseCodeKey(incoming.classCode ?? "");
  if (eCls && iCls) {
    // IT001.R11.CTTA vs IT001.R11.CTTA.2 have distinct classCodes -> NEVER deduplicated together!
    return { matched: eCls === iCls, exact: eCls === iCls };
  }
  // If either lacks classCode, treat same (normalized semester, courseCode) as existing
  return { matched: true, exact: false };
}

/**
 * Classify a batch of imported rows against existing courses under V1.1 ADD-ONLY rules:
 * - Missing courseCode -> `needs_review`
 * - Matches an existing course -> `existing_skip` (NEVER overwrites scores/weights/credits/name)
 * - Duplicates another new row in the same batch -> `batch_duplicate_skip`
 * - Otherwise -> `new`
 */
export function classifyAddOnlyImportBatch(
  existingCourses: UitCourseRecord[],
  incomingRows: ImportCandidateRow[],
  defaultSemester?: string
): AddOnlyClassificationResult {
  const items: ClassifiedImportRow[] = [];
  const acceptedNew: ImportCandidateRow[] = [];

  for (const row of incomingRows) {
    const codeKey = normalizeCourseCodeKey(row.courseCode);
    const semKey = normSem(row.semester, defaultSemester);
    if (!codeKey || !semKey) {
      items.push({
        row,
        action: "needs_review",
        reason: !codeKey ? "Thiếu mã môn học — cần xác nhận thủ công." : "Thiếu học kỳ — cần xác nhận thủ công.",
      });
      continue;
    }

    const existingMatch = existingCourses.find((ex) => matchesCourseIdentity(ex, row, defaultSemester).matched);
    if (existingMatch) {
      items.push({
        row,
        action: "existing_skip",
        matchedExistingId: existingMatch.id,
        reason: `Đã tồn tại (${existingMatch.courseCode}${existingMatch.classCode ? ` · ${existingMatch.classCode}` : ""}) — giữ nguyên điểm & dữ liệu cũ.`,
      });
      continue;
    }

    const batchDup = acceptedNew.find((prev) => matchesCourseIdentity(prev, row, defaultSemester).matched);
    if (batchDup) {
      items.push({
        row,
        action: "batch_duplicate_skip",
        reason: `Trùng trong cùng batch import (${batchDup.sourceImage || "ảnh trước"}).`,
      });
      continue;
    }

    acceptedNew.push(row);
    items.push({
      row,
      action: "new",
      reason: "Môn mới — sẽ thêm vào bảng điểm.",
    });
  }

  return {
    items,
    newRows: items.filter((x) => x.action === "new"),
    existingSkipped: items.filter((x) => x.action === "existing_skip"),
    needsReview: items.filter((x) => x.action === "needs_review"),
    batchDuplicates: items.filter((x) => x.action === "batch_duplicate_skip"),
  };
}

/**
 * Legacy V1.1 ADD-ONLY helper (retained for backward-compatible unit tests).
 */
export function applyAddOnlyImport(
  existingCourses: UitCourseRecord[],
  incomingRows: ImportCandidateRow[],
  idFactory?: (index: number) => string
): {
  nextCourses: UitCourseRecord[];
  addedCourses: UitCourseRecord[];
  classification: AddOnlyClassificationResult;
} {
  const classification = classifyAddOnlyImportBatch(existingCourses, incomingRows);
  const addedCourses: UitCourseRecord[] = classification.newRows.map(({ row }, idx) => ({
    id: idFactory ? idFactory(idx) : `imp_${Date.now()}_${idx}`,
    semester: row.semester.trim() || "HK hiện tại",
    courseCode: normalizeCourseCodeKey(row.courseCode),
    classCode: row.classCode?.trim().toUpperCase() || undefined,
    name: row.name.trim().slice(0, 120) || `Học phần ${normalizeCourseCodeKey(row.courseCode)}`,
    credits: Math.max(1, Math.min(12, Math.round(Number(row.credits) || 3))),
    assessmentType: row.assessmentType ?? "unknown",
    assessmentDeadline: row.assessmentDeadline,
    status: "pending",
    locked: false,
    excludedFromGpa: Boolean(row.excludedFromGpa),
    specialGrade: null,
    weights: { ...UNCONFIGURED_UIT_WEIGHTS },
    weightMeta: { status: "unconfigured" },
    scores: { qt: null, gk: null, th: null, da: null, ck: null },
    manualFinal10: null,
    confidence: "medium",
  }));

  return {
    nextCourses: [...existingCourses, ...addedCourses],
    addedCourses,
    classification,
  };
}

/* ============================================================================
 * P0 HOTFIX: SAFE MERGE IMPORT (PRESERVES CONFIRMED GRADES & PROTECTS EXISTING)
 * ============================================================================ */

export type ScoreFieldKey = "qt" | "gk" | "th" | "da" | "ck" | "total10";

export interface ScoreConflictDetail {
  field: ScoreFieldKey;
  existingValue: number;
  incomingValue: number;
}

export type SafeMergeRowAction =
  | "new"
  | "merge_fill_null"
  | "conflict_keep_existing"
  | "no_change"
  | "locked_skip"
  | "needs_review"
  | "batch_duplicate_skip";

export interface SafeMergeClassifiedRow {
  row: ImportCandidateRow;
  normalizedSemester: string;
  action: SafeMergeRowAction;
  matchedExistingId?: string;
  fillableFields: ScoreFieldKey[];
  conflicts: ScoreConflictDetail[];
  reason: string;
}

export interface SafeMergeClassificationResult {
  items: SafeMergeClassifiedRow[];
  newRows: SafeMergeClassifiedRow[];
  mergeableRows: SafeMergeClassifiedRow[];
  conflictRows: SafeMergeClassifiedRow[];
  unchangedRows: SafeMergeClassifiedRow[];
  lockedSkipped: SafeMergeClassifiedRow[];
  needsReview: SafeMergeClassifiedRow[];
  batchDuplicates: SafeMergeClassifiedRow[];
}

function sanitizeScoreVal(v: number | null | undefined): number | null {
  return typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 10 ? v : null;
}

function getExistingScoreField(c: UitCourseRecord, field: ScoreFieldKey): number | null {
  if (field === "total10") return sanitizeScoreVal(c.manualFinal10);
  const custom = c.customComponents?.find(component => component.id.toLowerCase() === field);
  return sanitizeScoreVal(custom?.score ?? c.scores?.[field]);
}

function getIncomingScoreField(r: ImportCandidateRow, field: ScoreFieldKey): number | null {
  return sanitizeScoreVal(r[field]);
}

/**
 * Classifies an import batch under SAFE MERGE rules:
 * - Normalizes semester labels using the student's confirmed default semester.
 * - Matches by (normalizedSemester, courseCode, classCode) — keeps IT001 LT & TH distinct.
 * - New courses preserve all confirmed scores (including 0!), status, and exemption state.
 * - Existing unlocked courses: fills null cells with incoming scores; keeps existing scores when
 *   incoming is null; detects conflicts when both have different scores (defaults to keeping existing).
 * - Locked courses are strictly protected.
 */
export function classifySafeMergeImportBatch(
  existingCourses: UitCourseRecord[],
  incomingRows: ImportCandidateRow[],
  defaultSemester: string = ""
): SafeMergeClassificationResult {
  const items: SafeMergeClassifiedRow[] = [];
  const acceptedNew: ImportCandidateRow[] = [];
  const scoreFields: ScoreFieldKey[] = ["qt", "gk", "th", "da", "ck", "total10"];

  for (const row of incomingRows) {
    const codeKey = normalizeCourseCodeKey(row.courseCode);
    const normalizedSemester = normalizeSemesterLabel(row.semester, defaultSemester);
    const review = (reason: string) => items.push({
      row, normalizedSemester, action: "needs_review", fillableFields: [], conflicts: [], reason,
    });
    if (!/^[A-Z0-9][A-Z0-9_.-]{0,31}$/.test(codeKey) ||
        (row.classCode && !/^[A-Z0-9][A-Z0-9_.-]{0,47}$/.test(normalizeCourseCodeKey(row.classCode)))) {
      review("Kiểm tra mã môn và mã lớp.");
      continue;
    }
    if (!normalizedSemester || !row.semester.trim()) {
      review("Nhập rõ học kỳ và năm học hoặc xác nhận hồ sơ trước khi dùng HK hiện tại.");
      continue;
    }
    if (scoreFields.some(f => row[f] != null && sanitizeScoreVal(row[f]) === null)) {
      review("Điểm phải là số từ 0 đến 10.");
      continue;
    }
    const matches = existingCourses.filter(ex => matchesCourseIdentity(ex, row, defaultSemester).matched);
    const existingMatch = matches[0];
    if (matches.length > 1 || (existingMatch && Boolean(existingMatch.classCode) !== Boolean(row.classCode))) {
      review("Có nhiều lớp phù hợp hoặc thiếu mã lớp ở một bên. Đối chiếu mã lớp trước khi hợp nhất.");
      continue;
    }
    const credits = row.credits === -1 && existingMatch ? existingMatch.credits : row.credits;
    if (!Number.isInteger(credits) || credits < 0 || credits > 12 || (existingMatch && credits !== existingMatch.credits)) {
      review(existingMatch ? `Kiểm tra số TC khác hồ sơ (${existingMatch.credits} TC).` : "Nhập số tín chỉ từ 0 đến 12.");
      continue;
    }
    if (row.recognizedCredits != null && (!Number.isFinite(row.recognizedCredits) ||
        row.recognizedCredits < 0 || row.recognizedCredits > credits)) {
      review("Kiểm tra số tín chỉ công nhận.");
      continue;
    }
    const previous = acceptedNew.find(prev => matchesCourseIdentity(prev, row, defaultSemester).matched);
    if (previous) {
      if (scoreFields.some(f => previous[f] !== row[f]) || previous.credits !== row.credits ||
          previous.specialGrade !== row.specialGrade || previous.status !== row.status ||
          previous.excludedFromGpa !== row.excludedFromGpa || previous.classCode !== row.classCode ||
          JSON.stringify(previous.weights) !== JSON.stringify(row.weights) ||
          JSON.stringify({ ...previous, sourceImage: undefined, semester: normalizedSemester }) !==
          JSON.stringify({ ...row, sourceImage: undefined, semester: normalizedSemester })) {
        review("Trùng trong đợt nhập nhưng dữ liệu khác nhau. Đối chiếu, sửa hoặc bỏ một dòng trước khi lưu.");
      } else {
        items.push({ row, normalizedSemester, action: "batch_duplicate_skip", fillableFields: [],
          conflicts: [], reason: "Lặp lại trong đợt nhập, chỉ xử lý một lần." });
      }
      continue;
    }
    acceptedNew.push(row);

    if (existingMatch) {
      if (existingMatch.locked) {
        items.push({
          row,
          normalizedSemester,
          action: "locked_skip",
          matchedExistingId: existingMatch.id,
          fillableFields: [],
          conflicts: [],
          reason: `Học phần đã khóa (${existingMatch.courseCode}) — bảo vệ tuyệt đối, không ghi đè.`,
        });
        continue;
      }

      if (existingMatch.customComponents?.some(component => {
        const id = component.id.toLowerCase();
        if (id !== "qt" && id !== "gk" && id !== "th" && id !== "da" && id !== "ck") return false;
        if (row[id] == null) return false;
        return component.subItems?.length || (component.score != null && existingMatch.scores[id] != null &&
          component.score !== existingMatch.scores[id]);
      })) {
        review("Kiểm tra điểm con hoặc điểm thành phần khác nhau trên hồ sơ trước khi nhập.");
        continue;
      }
      if (existingMatch.status === "official" && row.status !== "official" &&
          scoreFields.some(f => row[f] != null && row[f] !== getExistingScoreField(existingMatch, f))) {
        review("Không trộn điểm dự kiến vào môn chính thức. Chỉ chọn Chính thức khi có chứng cứ.");
        continue;
      }
      const fillableFields: ScoreFieldKey[] = [];
      const conflicts: ScoreConflictDetail[] = [];

      for (const f of scoreFields) {
        const oldVal = getExistingScoreField(existingMatch, f);
        const newVal = getIncomingScoreField(row, f);
        if (newVal === null) continue;
        if (oldVal === null) {
          fillableFields.push(f);
        } else if (Math.abs(oldVal - newVal) > 1e-6) {
          conflicts.push({ field: f, existingValue: oldVal, incomingValue: newVal });
        }
      }

      if (conflicts.length > 0) {
        items.push({
          row,
          normalizedSemester,
          action: "conflict_keep_existing",
          matchedExistingId: existingMatch.id,
          fillableFields,
          conflicts,
          reason: `Xung đột điểm ở ${conflicts.map((c) => `${c.field.toUpperCase()} (cũ ${c.existingValue} vs mới ${c.incomingValue})`).join(", ")} — mặc định giữ điểm cũ.`,
        });
      } else if (fillableFields.length > 0) {
        items.push({
          row,
          normalizedSemester,
          action: "merge_fill_null",
          matchedExistingId: existingMatch.id,
          fillableFields,
          conflicts: [],
          reason: `Bổ sung điểm còn trống: ${fillableFields.map((f) => f.toUpperCase()).join(", ")} (giữ nguyên điểm cũ).`,
        });
      } else {
        items.push({
          row,
          normalizedSemester,
          action: "no_change",
          matchedExistingId: existingMatch.id,
          fillableFields: [],
          conflicts: [],
          reason: `Đã tồn tại (${existingMatch.courseCode}${existingMatch.classCode ? ` · ${existingMatch.classCode}` : ""}) — không có điểm mới để bổ sung.`,
        });
      }
      continue;
    }

    const presentScores = scoreFields.filter((f) => getIncomingScoreField(row, f) !== null);
    items.push({
      row,
      normalizedSemester,
      action: "new",
      fillableFields: presentScores,
      conflicts: [],
      reason:
        presentScores.length > 0
          ? `Môn mới — lưu kèm điểm đã xác nhận (${presentScores.map((f) => f.toUpperCase()).join(", ")}).`
          : "Môn mới — chưa có điểm (để trống null).",
    });
  }

  return {
    items,
    newRows: items.filter((x) => x.action === "new"),
    mergeableRows: items.filter((x) => x.action === "merge_fill_null"),
    conflictRows: items.filter((x) => x.action === "conflict_keep_existing"),
    unchangedRows: items.filter((x) => x.action === "no_change"),
    lockedSkipped: items.filter((x) => x.action === "locked_skip"),
    needsReview: items.filter((x) => x.action === "needs_review"),
    batchDuplicates: items.filter((x) => x.action === "batch_duplicate_skip"),
  };
}

/**
 * Applies SAFE MERGE IMPORT:
 * - New courses keep all user-confirmed scores (distinguishing 0 vs null), exemption state, and normalized semester.
 *   Does NOT auto-promote extracted scores to `official` unless the user explicitly selected `official`.
 * - Existing unlocked courses: fills null score cells with incoming scores; keeps existing scores on null incoming;
 *   on conflict, keeps existing by default unless `overwriteConflictIds` explicitly contains the courseId.
 * - Locked courses and existing exemptions are strictly preserved.
 */
export function applySafeMergeImport(params: {
  existingCourses: UitCourseRecord[];
  incomingRows: ImportCandidateRow[];
  defaultSemester?: string;
  overwriteConflictIds?: Set<string>;
  idFactory?: (index: number) => string;
}): {
  nextCourses: UitCourseRecord[];
  addedCourses: UitCourseRecord[];
  updatedCourseIds: string[];
  classification: SafeMergeClassificationResult;
} {
  const defaultSemester = params.defaultSemester ?? "";
  const overwriteSet = params.overwriteConflictIds ?? new Set<string>();
  const classification = classifySafeMergeImportBatch(
    params.existingCourses,
    params.incomingRows,
    defaultSemester
  );

  const nextById = new Map<string, UitCourseRecord>(
    params.existingCourses.map((c) => [c.id, { ...c, scores: { ...c.scores } }])
  );
  const updatedCourseIds: string[] = [];

  for (const item of classification.items) {
    if (
      (item.action === "merge_fill_null" || item.action === "conflict_keep_existing") &&
      item.matchedExistingId
    ) {
      const existing = nextById.get(item.matchedExistingId);
      if (!existing || existing.locked) continue;

      const allowOverwrite = overwriteSet.has(existing.id);
      const nextScores = { ...existing.scores };
      const nextCustom = existing.customComponents?.map(component => ({ ...component }));
      let nextManualFinal10 = existing.manualFinal10 ?? null;
      let changed = false;

      for (const f of ["qt", "gk", "th", "da", "ck"] as const) {
        const incomingVal = getIncomingScoreField(item.row, f);
        if (incomingVal === null) continue;
        const oldVal = getExistingScoreField(existing, f);
        if (oldVal === null || (allowOverwrite && Math.abs(oldVal - incomingVal) > 1e-6)) {
          nextScores[f] = incomingVal;
          const component = nextCustom?.find(c => c.id.toLowerCase() === f);
          if (component) component.score = incomingVal;
          changed = true;
        }
      }

      const incomingTotal = getIncomingScoreField(item.row, "total10");
      if (incomingTotal !== null) {
        const oldTotal = sanitizeScoreVal(nextManualFinal10);
        if (oldTotal === null || (allowOverwrite && Math.abs(oldTotal - incomingTotal) > 1e-6)) {
          nextManualFinal10 = incomingTotal;
          changed = true;
        }
      }

      if (changed) {
        const hasAnyScore =
          nextManualFinal10 !== null ||
          Object.values(nextScores).some((v) => v !== null);
        nextById.set(existing.id, {
          ...existing,
          semester: normalizeSemesterLabel(existing.semester, defaultSemester),
          scores: nextScores,
          customComponents: nextCustom,
          importSource: item.row.sourceImage?.slice(0, 60) ?? existing.importSource,
          manualFinal10: nextManualFinal10,
          status:
            existing.status === "pending" && hasAnyScore
              ? item.row.status === "official" && !Object.values(existing.scores).some(v => v != null)
                && existing.manualFinal10 == null && !existing.customComponents?.some(c => c.score != null)
                ? "official"
                : "projected"
              : existing.status,
        });
        updatedCourseIds.push(existing.id);
      }
    }
  }

  const addedCourses: UitCourseRecord[] = classification.newRows.map((item, idx) => {
    const { row, normalizedSemester } = item;
    const scores: CourseComponentScores = {
      qt: sanitizeScoreVal(row.qt),
      gk: sanitizeScoreVal(row.gk),
      th: sanitizeScoreVal(row.th),
      da: sanitizeScoreVal(row.da),
      ck: sanitizeScoreVal(row.ck),
    };
    const manualFinal10 = sanitizeScoreVal(row.total10);
    const hasAnyScore =
      manualFinal10 !== null || Object.values(scores).some((v) => v !== null);
    const specialGrade = row.specialGrade ?? null;
    const excludedFromGpa = Boolean(row.excludedFromGpa || specialGrade === "M" || specialGrade === "BL");

    // Never auto-promote extracted scores to `official` unless explicitly confirmed as official
    const resolvedStatus: CourseScoreStatus =
      row.status === "official"
        ? "official"
        : hasAnyScore
          ? "projected"
          : "pending";

    return {
      id: params.idFactory ? params.idFactory(idx) : `imp_${Date.now()}_${idx}`,
      semester: normalizedSemester,
      courseCode: normalizeCourseCodeKey(row.courseCode),
      classCode: row.classCode?.trim().toUpperCase() || undefined,
      name: row.name.trim().slice(0, 120) || `Học phần ${normalizeCourseCodeKey(row.courseCode)}`,
      credits: row.credits,
      assessmentType: row.assessmentType ?? "unknown",
      assessmentDeadline: row.assessmentDeadline,
      status: resolvedStatus,
      locked: false,
      excludedFromGpa,
      specialGrade,
      weights: { ...UNCONFIGURED_UIT_WEIGHTS },
      weightMeta: { status: "unconfigured" },
      scores,
      manualFinal10,
      note: row.note,
      importSource: row.sourceImage?.slice(0, 60),
      examExempt: row.examExempt,
      courseExempt: row.courseExempt,
      recognizedCredits: row.recognizedCredits,
      recognitionConfirmed: row.recognitionConfirmed,
      recognitionEvidence: row.recognitionEvidence,
      recognitionDate: row.recognitionDate,
      confidence: "medium",
    };
  });

  const nextCourses = [
    ...params.existingCourses.map((c) => nextById.get(c.id) ?? c),
    ...addedCourses,
  ];

  return {
    nextCourses,
    addedCourses,
    updatedCourseIds,
    classification,
  };
}

export interface DuplicateCourseGroup {
  key: string;
  courseCode: string;
  classCode?: string;
  normalizedSemester: string;
  courses: UitCourseRecord[];
  mergedPreview: UitCourseRecord;
  conflicts: string[];
}

/**
 * Detects duplicate course rows in existing data (e.g., `"HK hiện tại"` vs `"1/2026-2027"`
 * for the same classCode like `MA003.R12.CTTA`), while strictly keeping distinct classCodes
 * such as `IT001.R11.CTTA` (LT) and `IT001.R11.CTTA.2` (TH) separate.
 */
export function findDuplicateCourseGroups(
  courses: UitCourseRecord[],
  defaultSemester: string = ""
): DuplicateCourseGroup[] {
  const buckets = new Map<string, UitCourseRecord[]>();
  for (const c of courses) {
    const sem = normSem(c.semester, defaultSemester);
    const code = normalizeCourseCodeKey(c.courseCode);
    const cls = normalizeCourseCodeKey(c.classCode ?? "");
    const key = `${sem}::${code}::${cls}`;
    const list = buckets.get(key) ?? [];
    list.push(c);
    buckets.set(key, list);
  }

  const groups: DuplicateCourseGroup[] = [];
  for (const [key, list] of buckets.entries()) {
    if (list.length < 2) continue;
    const primary = list[0];
    const normalizedSemester = normalizeSemesterLabel(primary.semester, defaultSemester);
    const mergedScores: CourseComponentScores = { ...primary.scores };
    let mergedManualFinal10 = primary.manualFinal10 ?? null;
    let mergedSpecial = primary.specialGrade ?? null;
    let mergedExcluded = Boolean(primary.excludedFromGpa);
    let mergedWeights = { ...primary.weights };
    let mergedWeightMeta = primary.weightMeta;

    const conflicts = new Set<string>();
    if (!normalizedSemester || !primary.classCode || !primary.courseCode) conflicts.add("Thiếu học kỳ, mã môn hoặc mã lớp");
    if (list.some(c => c.locked)) conflicts.add("Có bản ghi đã khóa");
    if (list.some(c => c.status === "official") && list.some(c => c.status !== "official")) conflicts.add("Khác trạng thái chính thức");
    const meta = (course: UitCourseRecord) => {
      const copy: Partial<UitCourseRecord> = { ...course };
      for (const key of ["id", "semester", "status", "scores", "manualFinal10", "weights", "weightMeta"] as const) delete copy[key];
      return JSON.stringify(Object.entries(copy).filter(([,value]) => value != null).sort(([a],[b]) => a.localeCompare(b)));
    };
    for (const dup of list.slice(1)) {
      if (meta(primary) !== meta(dup) || JSON.stringify(primary.customComponents) !== JSON.stringify(dup.customComponents))
        conflicts.add("Khác thông tin môn, ghi chú hoặc miễn/công nhận");
      if (dup.status === "projected" && primary.status !== "projected" && primary.status !== "pending")
        conflicts.add("Khác loại điểm");
      if (mergedManualFinal10 != null && dup.manualFinal10 != null && mergedManualFinal10 !== dup.manualFinal10)
        conflicts.add("Khác điểm tổng kết");
      if (Object.values(mergedWeights).some(Boolean) && Object.values(dup.weights).some(Boolean) &&
          (JSON.stringify(mergedWeights) !== JSON.stringify(dup.weights) ||
           JSON.stringify(mergedWeightMeta) !== JSON.stringify(dup.weightMeta))) conflicts.add("Khác tỷ trọng hoặc nguồn");

      for (const f of ["qt", "gk", "th", "da", "ck"] as const) {
        if (mergedScores[f] != null && dup.scores[f] != null && mergedScores[f] !== dup.scores[f])
          conflicts.add(`Khác điểm ${f.toUpperCase()}`);
        if (mergedScores[f] == null && dup.scores[f] != null) {
          mergedScores[f] = dup.scores[f];
        }
      }
      if (mergedManualFinal10 === null && dup.manualFinal10 !== null && dup.manualFinal10 !== undefined) {
        mergedManualFinal10 = dup.manualFinal10;
      }
      if (!mergedSpecial && dup.specialGrade) mergedSpecial = dup.specialGrade;
      if (dup.excludedFromGpa) mergedExcluded = true;
      const primaryW = mergedWeights.qt + mergedWeights.gk + mergedWeights.th + mergedWeights.da + mergedWeights.ck;
      const dupW = dup.weights.qt + dup.weights.gk + dup.weights.th + dup.weights.da + dup.weights.ck;
      if (primaryW === 0 && dupW > 0) {
        mergedWeights = { ...dup.weights };
        mergedWeightMeta = dup.weightMeta;
      }
    }

    groups.push({
      key,
      courseCode: primary.courseCode,
      classCode: primary.classCode,
      normalizedSemester,
      courses: list,
      conflicts: [...conflicts],
      mergedPreview: {
        ...primary,
        status: primary.status === "pending" && list.some(c => c.status === "projected") ? "projected" : primary.status,
        semester: normalizedSemester,
        scores: mergedScores,
        manualFinal10: mergedManualFinal10,
        specialGrade: mergedSpecial,
        excludedFromGpa: mergedExcluded,
        weights: mergedWeights,
        weightMeta: mergedWeightMeta,
      },
    });
  }

  return groups;
}

/**
 * Safely merges user-confirmed duplicate groups, preserving all non-null scores and metadata.
 */
export function mergeDuplicateCourseGroups(
  courses: UitCourseRecord[],
  defaultSemester: string = ""
): { nextCourses: UitCourseRecord[]; removedCount: number } {
  const groups = findDuplicateCourseGroups(courses, defaultSemester);
  if (groups.length === 0) return { nextCourses: courses, removedCount: 0 };

  const dropIds = new Set<string>();
  const replaceById = new Map<string, UitCourseRecord>();

  for (const g of groups) {
    if (g.conflicts.length > 0) continue;
    replaceById.set(g.courses[0].id, g.mergedPreview);
    for (const dup of g.courses.slice(1)) {
      dropIds.add(dup.id);
    }
  }

  const nextCourses = courses
    .filter((c) => !dropIds.has(c.id))
    .map((c) => replaceById.get(c.id) ?? c);

  return { nextCourses, removedCount: dropIds.size };
}


