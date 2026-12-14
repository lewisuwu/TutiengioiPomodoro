/**
 * Thiên Cơ Đạo Tàng — Automatic UIT Course Classifier & Assessment Weight Discovery
 *
 * Classifies courses across 3 independent dimensions:
 *   1. Academic Category (Đại cương, Cơ sở ngành, Chuyên ngành, Ngoại ngữ, GDTC, GDQP, ...)
 *   2. Teaching Structure (Lý thuyết, Thực hành, Lý thuyết + Thực hành, Seminar, Project, ...)
 *   3. Assessment Structure (QT, GK, TH, ĐA, CK, custom components) with explicit:
 *        - applicable
 *        - not_applicable
 *        - unknown
 *
 * Strict guarantees:
 * - Never fabricates 20/20/20/40 or any default weight.
 * - Never treats unknown weight as 0%.
 * - Never adds TH just because course name contains "lập trình".
 * - Never adds ĐA just because course is "chuyên ngành".
 * - Never infers student's training program solely from classCode suffix.
 * - Never auto-exempts IELTS courses (IEL04/IEL05) or assigns 10 / A+.
 * - Preserves NMLT (IT001) theory & practice as two distinct UI/data rows with linked identity.
 * - Never overwrites user-confirmed weights.
 */

import type { CourseAssessmentType, UitCourseRecord, WeightSourceMeta } from "../uitGpaEngine";
import { isOfficialUitUrl, type VerificationStatus } from "./source-registry";
import type { StudentAcademicProfile } from "./academic-rules";

export type CourseAcademicCategory =
  | "dai_cuong"
  | "co_so_nganh"
  | "chuyen_nganh"
  | "bat_buoc"
  | "tu_chon"
  | "ngoai_ngu"
  | "gdtc"
  | "gdqp"
  | "thuc_tap"
  | "do_an"
  | "khoa_luan"
  | "khac";

export type CourseTeachingStructure =
  | "ly_thuyet"
  | "thuc_hanh"
  | "ly_thuyet_thuc_hanh"
  | "seminar"
  | "project_based"
  | "internship"
  | "thesis"
  | "unknown";

export type ComponentApplicability = "applicable" | "not_applicable" | "unknown";

export interface ClassifiedAssessmentComponent {
  key: "qt" | "gk" | "th" | "da" | "ck" | string;
  label: string;
  applicability: ComponentApplicability;
  /** Percentage 0..100 when verified; null when unknown or not_applicable. Never treats unknown as 0%. */
  weight: number | null;
  reason?: string;
}

export interface CourseClassificationResult {
  courseCode: string;
  normalizedCode: string;
  academicCategory: CourseAcademicCategory;
  academicCategoryLabel: string;
  isMandatory?: boolean;
  teachingStructure: CourseTeachingStructure;
  teachingStructureLabel: string;
  hasPracticeCredits: boolean | null; // null = unknown
  theoryCredits?: number;
  practiceCredits?: number;
  /** True for paired theory/practice classes like IT001 (NMLT): keep separate rows, link under same courseCode */
  linkedTheoryPracticeGroup?: string;
  examType: CourseAssessmentType;
  /** Absence from centralized exam schedule NEVER implies exam exemption or no final grade. */
  noCentralizedExamDoesNotMeanExempt: true;
  excludedFromGpaByRule: boolean;
  exemptionRuleNote?: string;
  assessmentComponents: ClassifiedAssessmentComponent[];
  weightVerificationStatus: VerificationStatus;
  syllabusSourceUrl: string | null;
  syllabusSourceTitle?: string;
  conflictDetails?: string[];
  notes: string[];
}

export const ACADEMIC_CATEGORY_LABELS: Record<CourseAcademicCategory, string> = {
  dai_cuong: "Đại cương",
  co_so_nganh: "Cơ sở ngành",
  chuyen_nganh: "Chuyên ngành",
  bat_buoc: "Bắt buộc",
  tu_chon: "Tự chọn",
  ngoai_ngu: "Ngoại ngữ",
  gdtc: "Giáo dục thể chất",
  gdqp: "Giáo dục quốc phòng - An ninh",
  thuc_tap: "Thực tập",
  do_an: "Đồ án",
  khoa_luan: "Khóa luận tốt nghiệp",
  khac: "Khác",
};

export const TEACHING_STRUCTURE_LABELS: Record<CourseTeachingStructure, string> = {
  ly_thuyet: "Lý thuyết",
  thuc_hanh: "Thực hành",
  ly_thuyet_thuc_hanh: "Lý thuyết kết hợp Thực hành",
  seminar: "Seminar",
  project_based: "Project-based / Đồ án",
  internship: "Thực tập",
  thesis: "Khóa luận",
  unknown: "Chưa xác minh",
};

interface KnownUitCourseCatalogEntry {
  code: string;
  canonicalName: string;
  credits?: number;
  theoryCredits?: number;
  practiceCredits?: number;
  academicCategory: CourseAcademicCategory;
  isMandatory?: boolean;
  teachingStructure: CourseTeachingStructure;
  hasPracticeCredits: boolean | null;
  defaultExamType: CourseAssessmentType;
  excludedFromGpaByRule: boolean;
  exemptionRuleNote?: string;
  sourceUrl: string;
  sourceTitle: string;
  notes: string[];
}

// The catalog describes categories, not the assessment scheme of a class.
function entry(code: string, canonicalName: string, academicCategory: CourseAcademicCategory): KnownUitCourseCatalogEntry {
  const language = academicCategory === "ngoai_ngu";
  return {
    code, canonicalName, academicCategory,
    teachingStructure: "unknown",
    hasPracticeCredits: null,
    defaultExamType: "unknown",
    excludedFromGpaByRule: false,
    exemptionRuleNote: language ? "Chỉ ghi nhận miễn ngoại ngữ khi có xác nhận từ UIT." : undefined,
    sourceUrl: language
      ? "https://daa.uit.edu.vn/sites/daa/files/202608/956-qd-dhcntt_10-8-2026_quy_che_dao_tao_ngoai_ngu_tu_khoa_2026_0.pdf"
      : "https://thuvien.uit.edu.vn/page/dcmh-nganh-khoa-hoc-may-tinh-cqui",
    sourceTitle: language ? "QĐ 956, lộ trình ngoại ngữ từ khóa 2026" : "Thư viện UIT · Danh mục KHMT chính quy",
    notes: ["Nhóm môn tham khảo. Tính bắt buộc và hình thức đánh giá cần đối chiếu chương trình và đề cương lớp."],
  };
}

export const VERIFIED_UIT_COURSE_CATALOG: Record<string, KnownUitCourseCatalogEntry> = {
  CS005: entry("CS005", "Giới thiệu ngành Khoa học Máy tính", "co_so_nganh"),
  IT001: entry("IT001", "Nhập môn lập trình", "dai_cuong"),
  SS003: entry("SS003", "Tư tưởng Hồ Chí Minh", "dai_cuong"),
  SS006: entry("SS006", "Pháp luật đại cương", "dai_cuong"),
  MA003: entry("MA003", "Đại số tuyến tính", "dai_cuong"),
  MA006: entry("MA006", "Giải tích", "dai_cuong"),
  IEL04: entry("IEL04", "IELTS 4", "ngoai_ngu"),
  IEL05: entry("IEL05", "IELTS 5", "ngoai_ngu"),
};

function normalizeCourseCode(raw: string): string {
  return String(raw ?? "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "")
    .split(".")[0];
}

function foldVietnamese(raw: string): string {
  return String(raw ?? "")
    .replace(/[đĐ]/g, "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/**
 * Automatically classifies a UIT course across Academic Category, Teaching Structure,
 * and Assessment Structure without fabricating weights or over-inferring TH/ĐA.
 */
export function classifyUitCourse(
  course: Pick<
    UitCourseRecord,
    | "courseCode"
    | "classCode"
    | "name"
    | "credits"
    | "hasPracticeCredits"
    | "assessmentType"
    | "excludedFromGpa"
    | "specialGrade"
    | "weights"
    | "customComponents"
    | "weightMeta"
  >,
  profile?: StudentAcademicProfile
): CourseClassificationResult {
  const normalizedCode = normalizeCourseCode(course.courseCode);
  const foldedName = foldVietnamese(course.name);
  const catalog = profile && profile.admissionCohort < 2026 && /^IEL/.test(normalizedCode)
    ? undefined : VERIFIED_UIT_COURSE_CATALOG[normalizedCode];

  // 1. Academic Category
  let academicCategory: CourseAcademicCategory = catalog?.academicCategory ?? "khac";
  let excludedFromGpaByRule = catalog?.excludedFromGpaByRule ?? Boolean(course.excludedFromGpa);
  let exemptionRuleNote = catalog?.exemptionRuleNote;

  if (!catalog) {
    if (/^PE\d+/.test(normalizedCode) || /giao duc the chat|\bgdtc\b/.test(foldedName)) {
      academicCategory = "gdtc";
      excludedFromGpaByRule = true;
    } else if (/^ME\d+/.test(normalizedCode) || /giao duc quoc phong|\bgdqp\b/.test(foldedName)) {
      academicCategory = "gdqp";
      excludedFromGpaByRule = true;
    } else if (/^(ENG|IEL|PET|JAN)\d+/.test(normalizedCode) || /\b(ielts|anh van|tieng anh|tieng nhat)\b/.test(foldedName)) {
      academicCategory = "ngoai_ngu";
      exemptionRuleNote =
        "Học phần ngoại ngữ: KHÔNG tự động miễn. Chỉ áp dụng điểm M (miễn, không tính mẫu số GPA, không gán 10/A+) khi có xác nhận miễn hợp lệ theo quy định UIT.";
    } else if (/khoa luan|\bkltn\b/.test(foldedName)) {
      academicCategory = "khoa_luan";
    } else if (/thuc tap/.test(foldedName)) {
      academicCategory = "thuc_tap";
    } else if (/do an/.test(foldedName)) {
      academicCategory = "do_an";
    } else if (/^(MA|PH|SS)\d+/.test(normalizedCode)) {
      academicCategory = "dai_cuong";
    } else if (/^IT00\d/.test(normalizedCode)) {
      academicCategory = "co_so_nganh";
    } else if (/^(CS|SE|IS|CE|NT|DS)\d+/.test(normalizedCode)) {
      academicCategory = "chuyen_nganh";
    }
  }

  // 2. Teaching Structure (strict: NEVER infer TH just because name says "lập trình", NEVER infer ĐA just because chuyên ngành)
  let teachingStructure: CourseTeachingStructure = catalog?.teachingStructure ?? "unknown";
  const hasPracticeCredits = course.hasPracticeCredits ?? null;
  if (academicCategory === "khoa_luan") teachingStructure = "thesis";
  else if (academicCategory === "thuc_tap") teachingStructure = "internship";
  else if (academicCategory === "do_an") teachingStructure = "project_based";
  else if (hasPracticeCredits === true) teachingStructure = "ly_thuyet_thuc_hanh";
  else if (hasPracticeCredits === false) teachingStructure = "ly_thuyet";

  // Detect IT001 / paired LT-TH class code rows without merging them
  const isPracticeSubClass = Boolean(course.classCode && /\.\d+$/.test(course.classCode.trim()));
  const linkedTheoryPracticeGroup =
    normalizedCode === "IT001" || (hasPracticeCredits === true && isPracticeSubClass)
      ? normalizedCode
      : undefined;

  // 3. Assessment Structure (distinguish applicable vs not_applicable vs unknown)
  const userConfirmed = course.weightMeta?.userConfirmed === true || course.weightMeta?.status === "user_confirmed";
  const verifiedSource = course.weightMeta?.status === "grounded_verified" &&
    isOfficialUitUrl(course.weightMeta.sourceUrl) && Boolean(course.weightMeta.verifiedAt && course.weightMeta.syllabusVersion);
  const weights = course.customComponents?.length
    ? course.customComponents.map(c => c.weight)
    : Object.values(course.weights ?? {});
  const hasValidConfiguredWeights = weights.every(w => Number.isFinite(w) && w >= 0 && w <= 100) &&
    Math.abs(weights.reduce((sum, w) => sum + w, 0) - 100) < 1e-8;
  const applicableWeights = hasValidConfiguredWeights && (userConfirmed || verifiedSource);

  let assessmentComponents: ClassifiedAssessmentComponent[];
  if (course.customComponents && course.customComponents.length > 0) {
    assessmentComponents = course.customComponents.map((comp) => ({
      key: comp.id,
      label: comp.name,
      applicability: !applicableWeights ? "unknown" : comp.weight > 0 ? "applicable" : "not_applicable",
      weight: applicableWeights && comp.weight > 0 ? comp.weight : null,
    }));
  } else {
    const standardKeys: Array<{ key: "qt" | "gk" | "th" | "da" | "ck"; label: string }> = [
      { key: "qt", label: "Quá trình (QT)" },
      { key: "gk", label: "Giữa kỳ (GK)" },
      { key: "th", label: "Thực hành (TH)" },
      { key: "da", label: "Đồ án (ĐA)" },
      { key: "ck", label: "Cuối kỳ (CK)" },
    ];

    assessmentComponents = standardKeys.map(({ key, label }) => {
      const w = course.weights?.[key] ?? 0;
      if (applicableWeights) {
        if (w > 0) {
          return { key, label, applicability: "applicable", weight: w };
        }
        return { key, label, applicability: "not_applicable", weight: null };
      }
      return {
        key,
        label,
        applicability: "unknown",
        weight: null,
        reason: "Chưa xác minh từ đề cương chính thức.",
      };
    });
  }

  const weightVerificationStatus: VerificationStatus = !applicableWeights
    ? "PENDING_VERIFICATION" : userConfirmed ? "USER_CONFIRMED" : "VERIFIED";

  const examType: CourseAssessmentType =
    course.assessmentType && course.assessmentType !== "unknown"
      ? course.assessmentType
      : catalog?.defaultExamType ?? "unknown";

  const notes: string[] = [...(catalog?.notes ?? [])];
  if (isPracticeSubClass && normalizedCode === "IT001") {
    notes.push("Dòng lớp thực hành của IT001 — giữ nguyên hiển thị riêng, liên kết tổng hợp với lớp lý thuyết IT001.");
  }

  return {
    courseCode: course.courseCode,
    normalizedCode,
    academicCategory,
    academicCategoryLabel: ACADEMIC_CATEGORY_LABELS[academicCategory],
    isMandatory: catalog?.isMandatory,
    teachingStructure,
    teachingStructureLabel: TEACHING_STRUCTURE_LABELS[teachingStructure],
    hasPracticeCredits,
    theoryCredits: catalog?.theoryCredits,
    practiceCredits: catalog?.practiceCredits,
    linkedTheoryPracticeGroup,
    examType,
    noCentralizedExamDoesNotMeanExempt: true,
    excludedFromGpaByRule,
    exemptionRuleNote,
    assessmentComponents,
    weightVerificationStatus,
    syllabusSourceUrl: course.weightMeta?.sourceUrl ?? catalog?.sourceUrl ?? null,
    syllabusSourceTitle: course.weightMeta?.sourceTitle ?? catalog?.sourceTitle,
    notes,
  };
}

export interface WeightCandidate {
  sourcePriority: 1 | 2 | 3 | 4; // 1=exact class+sem+prog, 2=official courseCode, 3=instructor, 4=user_confirmed
  sourceTitle: string;
  sourceUrl: string | null;
  components: Array<{ key: string; name: string; weight: number; isFinal?: boolean }>;
}

/**
 * Resolves multiple syllabus weight candidates following strict Section 7 priority:
 * 1. Exact class + semester + program
 * 2. Official courseCode + applicable version
 * 3. Instructor-provided document
 * 4. User-confirmed data (NEVER overwritten by AI!)
 *
 * Detects conflicts across equal-priority sources and rejects totals !== 100%.
 */
export function resolveWeightCandidates(params: {
  existingUserConfirmedMeta?: WeightSourceMeta;
  candidates: WeightCandidate[];
}): {
  status: VerificationStatus;
  selected?: WeightCandidate;
  conflictDetails: string[];
  reason: string;
} {
  if (params.existingUserConfirmedMeta?.userConfirmed || params.existingUserConfirmedMeta?.status === "user_confirmed") {
    return {
      status: "USER_CONFIRMED",
      conflictDetails: [],
      reason: "Tỷ trọng đã được người dùng xác nhận — AI không được phép tự ghi đè.",
    };
  }

  const validCandidates = params.candidates.filter((c) => {
    const sum = c.components.reduce((acc, item) => acc + item.weight, 0);
    return c.components.length > 0 && sum === 100 && c.components.every((item) => item.weight > 0);
  });

  if (validCandidates.length === 0) {
    return {
      status: "PENDING_VERIFICATION",
      conflictDetails: [],
      reason: "Chưa tìm được nguồn đề cương hợp lệ có tổng tỷ trọng đúng 100%. Không tự bịa tỷ trọng mặc định.",
    };
  }

  const bestPriority = Math.min(...validCandidates.map((c) => c.sourcePriority));
  const topCandidates = validCandidates.filter((c) => c.sourcePriority === bestPriority);

  if (topCandidates.length > 1) {
    const signatures = new Set(
      topCandidates.map((c) =>
        [...c.components]
          .sort((a, b) => a.key.localeCompare(b.key))
          .map((x) => `${x.key}:${x.weight}`)
          .join("|")
      )
    );
    if (signatures.size > 1) {
      return {
        status: "CONFLICTING",
        conflictDetails: topCandidates.map(
          (c) => `${c.sourceTitle}: ${c.components.map((x) => `${x.name} ${x.weight}%`).join(", ")}`
        ),
        reason: "Phát hiện nhiều đề cương có tỷ trọng khác nhau — cần người dùng xác nhận.",
      };
    }
  }

  const winner = topCandidates[0];
  if (winner.sourcePriority !== 4 && (winner.sourcePriority === 3 || !isOfficialUitUrl(winner.sourceUrl))) {
    return { status: "PENDING_VERIFICATION", selected: winner, conflictDetails: [], reason: "Cần xác nhận nguồn và phạm vi đề cương." };
  }
  return {
    status: winner.sourcePriority === 4 ? "USER_CONFIRMED" : "VERIFIED",
    selected: winner,
    conflictDetails: [],
    reason: `Đã xác minh tỷ trọng từ ${winner.sourceTitle}.`,
  };
}
