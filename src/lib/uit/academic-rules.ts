/**
 * Thiên Cơ Đạo Tàng — Verified UIT Academic Rules & Student Academic Profile
 *
 * Single source of truth for:
 * - Academic Rules Version (`UIT-2026.2`)
 * - Student Academic Profile (cohort, major, program, semester — never guessed from class suffix)
 * - Complete UIT GPA knowledge (scales, rounding, pass conditions, ĐTBHK/ĐTBC/ĐTBCTL, exemptions)
 * - Scope-aware regulation resolution (never mixes postgraduate rules or wrong-cohort rules)
 */

import { UIT_GRADE_TABLE, type UitGradeTier } from "../uitGpaEngine";
import {
  KNOWLEDGE_DATA_VERSION,
  VERIFIED_UIT_REGULATIONS,
  type VerifiedRegulationRecord,
} from "./source-registry";

export const ACADEMIC_RULES_VERSION = KNOWLEDGE_DATA_VERSION;

export type UitDegreeLevel = "dai_hoc";

export type UitProgramType =
  | "chuong_trinh_chuan"
  | "chuong_trinh_tai_nang"
  | "chuong_trinh_tien_tien"
  | "chuong_trinh_tieng_anh"
  | "chuong_trinh_chat_luong_cao"
  | "chua_xac_nhan";

export type UitTrainingType = "chinh_quy" | "vb2" | "lien_thong" | "khac";

export const UIT_PROGRAM_LABELS: Record<UitProgramType, string> = {
  chuong_trinh_chuan: "Chương trình Chuẩn (CTC)",
  chuong_trinh_tai_nang: "Chương trình Tài năng (CTTN)",
  chuong_trinh_tien_tien: "Chương trình Tiên tiến (CTTT)",
  chuong_trinh_tieng_anh: "Chương trình Dạy & Học bằng Tiếng Anh (CTA)",
  chuong_trinh_chat_luong_cao: "Chương trình Chất lượng cao (CLC)",
  chua_xac_nhan: "Chưa xác nhận chương trình",
};

export interface StudentAcademicProfile {
  university: "UIT";
  degreeLevel: UitDegreeLevel;
  major: string;
  program: UitProgramType;
  admissionCohort: number; // e.g., 2026 (Khóa 21)
  academicYear: string; // e.g., "2026-2027"
  semester: string; // e.g., "HK1 2026-2027"
  classCode?: string;
  trainingType: UitTrainingType;
  curriculumVersion: string; // e.g., "K21-2026"
  userConfirmed: boolean;
  updatedAt?: string;
}

/**
 * Default academic profile tailored for K2026 Computer Science HK1 2026-2027.
 * IMPORTANT: `program` defaults to `"chua_xac_nhan"` until explicitly confirmed by the user —
 * never inferred solely from a class code suffix (e.g. `.CTTT`, `.KHTN`, `.CNCL`).
 */
export function createDefaultStudentAcademicProfile(
  overrides?: Partial<StudentAcademicProfile>
): StudentAcademicProfile {
  return {
    university: "UIT",
    degreeLevel: "dai_hoc",
    major: "Khoa học Máy tính",
    program: "chua_xac_nhan",
    admissionCohort: 2026,
    academicYear: "2026-2027",
    semester: "HK1 2026-2027",
    trainingType: "chinh_quy",
    curriculumVersion: "K21-2026",
    userConfirmed: false,
    ...overrides,
  };
}

export interface UitAcademicStandingTier {
  label: string;
  minGpa4: number;
  maxGpa4: number;
  minGpa10: number;
  maxGpa10: number;
}

export const UIT_ACADEMIC_STANDING_TABLE: readonly UitAcademicStandingTier[] = [
  { label: "Xuất sắc", minGpa4: 3.6, maxGpa4: 4.0, minGpa10: 9.0, maxGpa10: 10.0 },
  { label: "Giỏi", minGpa4: 3.2, maxGpa4: 3.59, minGpa10: 8.0, maxGpa10: 8.99 },
  { label: "Khá", minGpa4: 2.5, maxGpa4: 3.19, minGpa10: 7.0, maxGpa10: 7.99 },
  { label: "Trung bình", minGpa4: 2.0, maxGpa4: 2.49, minGpa10: 5.0, maxGpa10: 6.99 },
  { label: "Yếu", minGpa4: 1.0, maxGpa4: 1.99, minGpa10: 4.0, maxGpa10: 4.99 },
  { label: "Kém", minGpa4: 0.0, maxGpa4: 0.99, minGpa10: 0.0, maxGpa10: 3.99 },
] as const;

export interface UitCoreAcademicRuleSet {
  version: string;
  university: "UIT (ĐHQG-HCM)";
  degreeLevel: UitDegreeLevel;
  gradeTable: readonly UitGradeTier[];
  standingTable: readonly UitAcademicStandingTier[];
  rounding: {
    componentStep: 0.5;
    courseTotalDecimalPlaces: 1;
    gpaDecimalPlaces: 2;
    neverReRoundOfficialFinal: true;
  };
  passCondition: {
    defaultMinScore10: 5.0;
    allowCourseSpecificThreshold: true;
    note: string;
  };
  gpaScopes: {
    dtbhk: string;
    dtbc: string;
    dtbctl: string;
    zeroDenominatorReturnsNull: true;
  };
  exclusionsAndExemptions: {
    nonGpaMandatoryCategories: readonly string[];
    specialGradesExcludedFromGpa: readonly ("I" | "M" | "BL")[];
    exemptGradeNeverAssignedTenOrAPlus: true;
    creditRecognitionRequiresConfirmation: true;
    retakeAndImprovementRule: string;
  };
  foreignLanguageByCohort: {
    k2026AndLater: string;
    k2022To2025: string;
  };
}

export const UIT_CORE_ACADEMIC_RULES: UitCoreAcademicRuleSet = {
  version: ACADEMIC_RULES_VERSION,
  university: "UIT (ĐHQG-HCM)",
  degreeLevel: "dai_hoc",
  gradeTable: UIT_GRADE_TABLE,
  standingTable: UIT_ACADEMIC_STANDING_TABLE,
  rounding: {
    componentStep: 0.5,
    courseTotalDecimalPlaces: 1,
    gpaDecimalPlaces: 2,
    neverReRoundOfficialFinal: true,
  },
  passCondition: {
    defaultMinScore10: 5.0,
    allowCourseSpecificThreshold: true,
    note: "Mặc định đạt học phần khi điểm tổng kết ≥ 5.0 (thang 10) theo QĐ 790/QĐ-ĐHCNTT; một số học phần/chương trình có thể có điều kiện riêng theo đề cương (điểm liệt/điều kiện dự thi) và không mặc định giống nhau.",
  },
  gpaScopes: {
    dtbhk: "ĐTBHK gồm cả môn trượt, kỳ hè gộp vào kỳ chính liền trước.",
    dtbc: "ĐTBC tính toàn khóa gồm cả học phần không đạt (lấy điểm cao nhất theo mã học phần hoặc học phần tương đương/thay thế đã xác nhận).",
    dtbctl: "ĐTBCTL chỉ tính các học phần đạt (≥ ngưỡng đạt), lấy điểm cao nhất theo mã học phần hoặc tương đương.",
    zeroDenominatorReturnsNull: true,
  },
  exclusionsAndExemptions: {
    nonGpaMandatoryCategories: ["Giáo dục thể chất (GDTC)", "Giáo dục quốc phòng - An ninh (GDQP-AN)"],
    specialGradesExcludedFromGpa: ["I", "M", "BL"],
    exemptGradeNeverAssignedTenOrAPlus: true,
    creditRecognitionRequiresConfirmation: true,
    retakeAndImprovementRule:
      "Học lại / học cải thiện / học phần tương đương: lấy điểm cao nhất khi tính ĐTBC & ĐTBCTL; không cộng trùng tín chỉ tích lũy.",
  },
  foreignLanguageByCohort: {
    k2026AndLater:
      "QĐ 956/QĐ-ĐHCNTT (10/08/2026): bắt buộc từ khóa 2026 (CTC, CTA, CTTN, CTTT, VB2, LT). Xét miễn môn tiếng Anh/Nhật theo chứng chỉ/văn bằng hợp lệ (Điều 7–10), nhận điểm M (tính tín chỉ tích lũy theo Điều 10, không tính vào mẫu số GPA, không gán 10/A+).",
    k2022To2025:
      "Cần đối chiếu QĐ 828 và sửa đổi đúng khóa.",
  },
};

/**
 * Resolves regulations strictly applicable to the student's undergraduate profile
 * (cohort + program + degreeLevel). Never returns postgraduate rules.
 */
export function resolveApplicableRegulations(
  profile: StudentAcademicProfile,
  regulations: readonly VerifiedRegulationRecord[] = VERIFIED_UIT_REGULATIONS
): VerifiedRegulationRecord[] {
  const cohort = profile.admissionCohort;
  if (!Number.isInteger(cohort) || profile.university !== "UIT" || profile.degreeLevel !== "dai_hoc") return [];
  const program = profile.program;

  return regulations.filter((reg) => {
    // Hard rule: never apply postgraduate regulations to undergraduate GPA
    if (reg.degreeLevel !== "dai_hoc") return false;

    if (reg.scope === "curriculum" && !/^(khoa học máy tính|khmt|computer science|7480101)$/i.test(profile.major.trim())) return false;
    if (reg.scope === "gpa_and_grading" && reg.ruleId.startsWith("UIT-") && profile.trainingType !== "chinh_quy") return false;
    // Cohort range check
    if (reg.admissionCohorts.minCohort !== null && cohort < reg.admissionCohorts.minCohort) {
      return false;
    }
    if (reg.admissionCohorts.maxCohort !== null && cohort > reg.admissionCohorts.maxCohort) {
      return false;
    }

    // Program filter: empty list means general undergraduate rule
    if (reg.programs.length > 0) {
      if (program === "chua_xac_nhan") {
        // Keep curriculum overview if cohort matches, exclude program-specific decisions until confirmed
        if (reg.scope !== "curriculum") return false;
      } else if (!reg.programs.includes(program)) {
        return false;
      }
    }

    return true;
  });
}

/**
 * Returns the active foreign language regulation for a given admission cohort.
 * Preserves historical regulations for older cohorts while activating 956/QĐ-ĐHCNTT for K2026+.
 */
export function getForeignLanguageRegulationForCohort(
  admissionCohort: number,
  regulations: readonly VerifiedRegulationRecord[] = VERIFIED_UIT_REGULATIONS
): VerifiedRegulationRecord | undefined {
  return regulations.find((r) =>
    r.scope === "foreign_language" && r.degreeLevel === "dai_hoc" &&
    Number.isInteger(admissionCohort) &&
    (r.admissionCohorts.minCohort === null || admissionCohort >= r.admissionCohorts.minCohort) &&
    (r.admissionCohorts.maxCohort === null || admissionCohort <= r.admissionCohorts.maxCohort)
  );
}
