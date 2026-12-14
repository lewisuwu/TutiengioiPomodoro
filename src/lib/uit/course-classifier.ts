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
import type { VerificationStatus } from "./source-registry";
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
  /** Explicit non-applicable components verified from curriculum structure (e.g. pure theory courses have no TH). */
  notApplicableKeys: Array<"qt" | "gk" | "th" | "da" | "ck">;
  sourceUrl: string | null;
  sourceTitle: string;
  notes: string[];
}

/**
 * Verified UIT course metadata from official DAA / Portal / OEP curriculum pages.
 * IMPORTANT: Component weights are intentionally NOT hardcoded here when official per-class
 * HK1 2026-2027 syllabi have not been directly retrieved — they stay `unknown` (`null`)
 * with `PENDING_VERIFICATION` until retrieved from official syllabus or confirmed by the user.
 */
export const VERIFIED_UIT_COURSE_CATALOG: Record<string, KnownUitCourseCatalogEntry> = {
  CS005: {
    code: "CS005",
    canonicalName: "Giới thiệu ngành Khoa học Máy tính",
    credits: 1,
    theoryCredits: 1,
    practiceCredits: 0,
    academicCategory: "dai_cuong",
    isMandatory: true,
    teachingStructure: "ly_thuyet",
    hasPracticeCredits: false,
    defaultExamType: "non_centralized_exam",
    excludedFromGpaByRule: false,
    notApplicableKeys: ["th"],
    sourceUrl: "https://portal.uit.edu.vn/chuong-trinh-dao-tao/cu-nhan-nganh-khoa-hoc-may-tinh-khoa-21-2026",
    sourceTitle: "CTĐT Cử nhân ngành Khoa học Máy tính (Khóa 21 - 2026)",
    notes: [
      "Môn Giới thiệu ngành (1 TC, không có tín chỉ thực hành).",
      "Thường không có lịch thi tập trung; điều này KHÔNG có nghĩa được miễn thi hay không có điểm cuối kỳ — kiểm tra đề cương/thông báo giảng viên (báo cáo/đồ án/tiểu luận).",
      "Tỷ trọng thành phần chưa được trích xuất từ đề cương lớp cụ thể HK1 2026-2027 (chưa xác minh).",
    ],
  },
  IT001: {
    code: "IT001",
    canonicalName: "Nhập môn lập trình",
    credits: 4,
    theoryCredits: 3,
    practiceCredits: 1,
    academicCategory: "co_so_nganh",
    isMandatory: true,
    teachingStructure: "ly_thuyet_thuc_hanh",
    hasPracticeCredits: true,
    defaultExamType: "centralized_exam",
    excludedFromGpaByRule: false,
    notApplicableKeys: [],
    sourceUrl: "https://oep.uit.edu.vn/vi/ke-hoach-giang-day-cu-nhan-tai-nang-khoa-hoc-may-tinh",
    sourceTitle: "CTĐT UIT — IT001 Nhập môn lập trình (4 TC = 3 LT + 1 TH)",
    notes: [
      "Học phần 4 TC gồm 3 TC Lý thuyết + 1 TC Thực hành; theo QĐ 790/QĐ-ĐHCNTT môn có tín chỉ thực hành phải có thành phần điểm TH.",
      "Hai dòng lớp LT và TH trên thời khóa biểu/giao diện được giữ nguyên (KHÔNG gộp/xóa), nhưng thuộc cùng một học phần IT001 khi tổng hợp kết quả chính thức.",
      "Tỷ trọng chi tiết (QT/GK/TH/CK) cần xác minh theo đề cương lớp HK1 2026-2027.",
    ],
  },
  SS003: {
    code: "SS003",
    canonicalName: "Tư tưởng Hồ Chí Minh",
    credits: 2,
    theoryCredits: 2,
    practiceCredits: 0,
    academicCategory: "dai_cuong",
    isMandatory: true,
    teachingStructure: "ly_thuyet",
    hasPracticeCredits: false,
    defaultExamType: "centralized_exam",
    excludedFromGpaByRule: false,
    notApplicableKeys: ["th", "da"],
    sourceUrl: "https://daa.uit.edu.vn/content/cu-nhan-nganh-khoa-hoc-may-tinh-ap-dung-tu-khoa-19-2024",
    sourceTitle: "CTĐT ngành KHMT UIT — Khối kiến thức Đại cương (LLCT)",
    notes: [
      "Môn lý thuyết thuần (2 TC, 0 TC thực hành) -> Thực hành (TH) và Đồ án (ĐA) không áp dụng (N/A).",
      "Tỷ trọng chi tiết cần xác minh theo đề cương HK1 2026-2027.",
    ],
  },
  SS006: {
    code: "SS006",
    canonicalName: "Pháp luật đại cương",
    credits: 2,
    theoryCredits: 2,
    practiceCredits: 0,
    academicCategory: "dai_cuong",
    isMandatory: true,
    teachingStructure: "ly_thuyet",
    hasPracticeCredits: false,
    defaultExamType: "centralized_exam",
    excludedFromGpaByRule: false,
    notApplicableKeys: ["th", "da"],
    sourceUrl: "https://daa.uit.edu.vn/content/cu-nhan-nganh-khoa-hoc-may-tinh-ap-dung-tu-khoa-19-2024",
    sourceTitle: "CTĐT ngành KHMT UIT — Khối kiến thức Đại cương",
    notes: [
      "Môn lý thuyết thuần (2 TC, 0 TC thực hành) -> TH và ĐA không áp dụng (N/A).",
      "Tỷ trọng chi tiết cần xác minh theo đề cương HK1 2026-2027.",
    ],
  },
  MA003: {
    code: "MA003",
    canonicalName: "Đại số tuyến tính",
    credits: 3,
    theoryCredits: 3,
    practiceCredits: 0,
    academicCategory: "dai_cuong",
    isMandatory: true,
    teachingStructure: "ly_thuyet",
    hasPracticeCredits: false,
    defaultExamType: "centralized_exam",
    excludedFromGpaByRule: false,
    notApplicableKeys: ["th", "da"],
    sourceUrl: "https://daa.uit.edu.vn/content/cu-nhan-nganh-khoa-hoc-may-tinh-ap-dung-tu-khoa-19-2024",
    sourceTitle: "CTĐT ngành KHMT UIT — Khối Toán – Tin học – KHTN",
    notes: [
      "Môn Toán đại cương (3 TC lý thuyết, 0 TC thực hành) -> TH và ĐA không áp dụng (N/A).",
      "Tỷ trọng chi tiết cần xác minh theo đề cương HK1 2026-2027.",
    ],
  },
  MA006: {
    code: "MA006",
    canonicalName: "Giải tích",
    credits: 4,
    theoryCredits: 4,
    practiceCredits: 0,
    academicCategory: "dai_cuong",
    isMandatory: true,
    teachingStructure: "ly_thuyet",
    hasPracticeCredits: false,
    defaultExamType: "centralized_exam",
    excludedFromGpaByRule: false,
    notApplicableKeys: ["th", "da"],
    sourceUrl: "https://daa.uit.edu.vn/content/cu-nhan-nganh-khoa-hoc-may-tinh-ap-dung-tu-khoa-19-2024",
    sourceTitle: "CTĐT ngành KHMT UIT — Khối Toán – Tin học – KHTN",
    notes: [
      "Môn Toán đại cương (4 TC lý thuyết, 0 TC thực hành) -> TH và ĐA không áp dụng (N/A).",
      "Tỷ trọng chi tiết cần xác minh theo đề cương HK1 2026-2027.",
    ],
  },
  IEL04: {
    code: "IEL04",
    canonicalName: "IELTS 4",
    academicCategory: "ngoai_ngu",
    isMandatory: true,
    teachingStructure: "ly_thuyet",
    hasPracticeCredits: false,
    defaultExamType: "unknown",
    excludedFromGpaByRule: false,
    exemptionRuleNote:
      "Áp dụng QĐ 956/QĐ-ĐHCNTT (10/08/2026) từ khóa 2026: KHÔNG tự động miễn chỉ vì tên IELTS. Chỉ nhận điểm M (miễn, không tính GPA, không gán 10/A+, tính tín chỉ tích lũy theo Điều 10) khi sinh viên nộp chứng chỉ/văn bằng hợp lệ và được UIT xác nhận.",
    notApplicableKeys: ["th", "da"],
    sourceUrl: "https://daa.uit.edu.vn/sites/daa/files/202608/956-qd-dhcntt_10-8-2026_quy_che_dao_tao_ngoai_ngu_tu_khoa_2026_0.pdf",
    sourceTitle: "QĐ 956/QĐ-ĐHCNTT (10/08/2026) — Quy định đào tạo ngoại ngữ từ khóa 2026",
    notes: [
      "Học phần ngoại ngữ lộ trình IELTS tại UIT (ghi nhận lớp thực tế trên portal.uit.edu.vn, vd. IEL04.R11.CTTT).",
      "KHÔNG tự động miễn và KHÔNG tự suy luận chương trình đào tạo của sinh viên chỉ từ mã môn/hậu tố lớp.",
      "Nếu chưa được xác nhận miễn (M), tính điểm và tỷ trọng theo đề cương chính thức của Trung tâm Ngoại ngữ / OEP.",
    ],
  },
  IEL05: {
    code: "IEL05",
    canonicalName: "IELTS 5",
    academicCategory: "ngoai_ngu",
    isMandatory: true,
    teachingStructure: "ly_thuyet",
    hasPracticeCredits: false,
    defaultExamType: "unknown",
    excludedFromGpaByRule: false,
    exemptionRuleNote:
      "Áp dụng QĐ 956/QĐ-ĐHCNTT (10/08/2026) từ khóa 2026: KHÔNG tự động miễn chỉ vì tên IELTS. Chỉ nhận điểm M khi có chứng chỉ/văn bằng hợp lệ được UIT xác nhận (không gán 10/A+, không đưa vào mẫu số GPA).",
    notApplicableKeys: ["th", "da"],
    sourceUrl: "https://daa.uit.edu.vn/sites/daa/files/202608/956-qd-dhcntt_10-8-2026_quy_che_dao_tao_ngoai_ngu_tu_khoa_2026_0.pdf",
    sourceTitle: "QĐ 956/QĐ-ĐHCNTT (10/08/2026) — Quy định đào tạo ngoại ngữ từ khóa 2026",
    notes: [
      "Học phần ngoại ngữ lộ trình IELTS tại UIT.",
      "KHÔNG tự động miễn chỉ vì tên IELTS; cần xác minh trạng thái miễn thực tế từ cổng đào tạo UIT.",
    ],
  },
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
  _profile?: StudentAcademicProfile
): CourseClassificationResult {
  const normalizedCode = normalizeCourseCode(course.courseCode);
  const foldedName = foldVietnamese(course.name);
  const catalog = VERIFIED_UIT_COURSE_CATALOG[normalizedCode];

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
  let hasPracticeCredits: boolean | null =
    catalog !== undefined
      ? catalog.hasPracticeCredits
      : course.hasPracticeCredits !== undefined
        ? Boolean(course.hasPracticeCredits)
        : null;

  if (!catalog) {
    if (academicCategory === "khoa_luan") {
      teachingStructure = "thesis";
    } else if (academicCategory === "thuc_tap") {
      teachingStructure = "internship";
    } else if (academicCategory === "do_an") {
      teachingStructure = "project_based";
    } else if (course.hasPracticeCredits === true) {
      teachingStructure = "ly_thuyet_thuc_hanh";
    } else if (course.hasPracticeCredits === false) {
      teachingStructure = "ly_thuyet";
    } else if (/^(MA|SS)\d+/.test(normalizedCode)) {
      teachingStructure = "ly_thuyet";
      hasPracticeCredits = false;
    }
  }

  // Detect IT001 / paired LT-TH class code rows without merging them
  const isPracticeSubClass = Boolean(course.classCode && /\.\d+$/.test(course.classCode.trim()));
  const linkedTheoryPracticeGroup =
    normalizedCode === "IT001" || (hasPracticeCredits === true && isPracticeSubClass)
      ? normalizedCode
      : undefined;

  // 3. Assessment Structure (distinguish applicable vs not_applicable vs unknown)
  const hasConfirmedWeights =
    course.weightMeta?.userConfirmed === true ||
    course.weightMeta?.status === "user_confirmed" ||
    course.weightMeta?.status === "grounded_verified" ||
    course.weightMeta?.status === "manual";

  const weightSum =
    (course.weights?.qt ?? 0) +
    (course.weights?.gk ?? 0) +
    (course.weights?.th ?? 0) +
    (course.weights?.da ?? 0) +
    (course.weights?.ck ?? 0);

  const hasValidConfiguredWeights =
    (course.customComponents && course.customComponents.length > 0 && course.customComponents.reduce((s, c) => s + c.weight, 0) === 100) ||
    weightSum === 100;

  const notApplicableKeys = new Set<"qt" | "gk" | "th" | "da" | "ck">(catalog?.notApplicableKeys ?? []);
  if (hasPracticeCredits === false) {
    notApplicableKeys.add("th");
  }

  let assessmentComponents: ClassifiedAssessmentComponent[];
  if (course.customComponents && course.customComponents.length > 0) {
    assessmentComponents = course.customComponents.map((comp) => ({
      key: comp.id,
      label: comp.name,
      applicability: comp.weight > 0 ? "applicable" : "not_applicable",
      weight: comp.weight > 0 ? comp.weight : null,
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
      if (hasValidConfiguredWeights) {
        if (w > 0) {
          return { key, label, applicability: "applicable", weight: w };
        }
        return { key, label, applicability: "not_applicable", weight: null };
      }
      if (notApplicableKeys.has(key)) {
        return {
          key,
          label,
          applicability: "not_applicable",
          weight: null,
          reason: "Không áp dụng theo cấu trúc học phần (lý thuyết thuần).",
        };
      }
      if (key === "th" && hasPracticeCredits === true) {
        return {
          key,
          label,
          applicability: "applicable",
          weight: null,
          reason: "Học phần có tín chỉ thực hành; tỷ trọng % cần xác minh từ đề cương.",
        };
      }
      if (key === "ck") {
        return {
          key,
          label,
          applicability: "applicable",
          weight: null,
          reason: "Thành phần cuối kỳ theo QĐ 790/QĐ-ĐHCNTT; tỷ trọng % cần xác minh từ đề cương.",
        };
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

  let weightVerificationStatus: VerificationStatus = "PENDING_VERIFICATION";
  if (hasValidConfiguredWeights && course.weightMeta?.userConfirmed) {
    weightVerificationStatus = "USER_CONFIRMED";
  } else if (hasValidConfiguredWeights && course.weightMeta?.status === "grounded_verified") {
    weightVerificationStatus = "VERIFIED";
  } else if (hasValidConfiguredWeights && hasConfirmedWeights) {
    weightVerificationStatus = "USER_CONFIRMED";
  }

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
  if (params.existingUserConfirmedMeta?.userConfirmed) {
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
  return {
    status: winner.sourcePriority === 4 ? "USER_CONFIRMED" : "VERIFIED",
    selected: winner,
    conflictDetails: [],
    reason: `Đã xác minh tỷ trọng từ ${winner.sourceTitle}.`,
  };
}
