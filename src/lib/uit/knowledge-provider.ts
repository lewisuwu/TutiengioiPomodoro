/**
 * Thiên Cơ Đạo Tàng — Centralized UIT Knowledge Provider
 *
 * Unified facade consumed by:
 * - Local GPA Engine / Credit Engine / Multi-Course Optimizer
 * - Course Classifier & Assessment Weight Engine
 * - Study Planner & Smart Import
 * - AI Quân Sư (via Runtime Context Builder)
 * - Knowledge Status Dashboard UI
 *
 * Token optimization:
 * - Deterministic rule selection by query/task (never dumps entire regulation corpus).
 * - Caches course classifications deterministically by course signature.
 */

import type { UitCourseRecord } from "../uitGpaEngine";
import {
  ACADEMIC_RULES_VERSION,
  createDefaultStudentAcademicProfile,
  getForeignLanguageRegulationForCohort,
  resolveApplicableRegulations,
  UIT_CORE_ACADEMIC_RULES,
  type StudentAcademicProfile,
} from "./academic-rules";
import {
  classifyUitCourse,
  type CourseClassificationResult,
} from "./course-classifier";
import {
  createInitialKnowledgeSyncState,
  type KnowledgeSyncState,
} from "./sync-state";
import {
  OFFICIAL_UIT_SOURCES,
  VERIFIED_UIT_REGULATIONS,
  type VerifiedRegulationRecord,
} from "./source-registry";

export interface KnowledgeStatusSummary {
  rulesVersion: string;
  profile: StudentAcademicProfile;
  lastCheckedAt: string | null;
  lastSyncStatus: KnowledgeSyncState["lastSyncStatus"];
  schedulerMode: KnowledgeSyncState["schedulerMode"];
  schedulerNote: string;
  applicableRegulationsCount: number;
  verifiedRegulationsCount: number;
  pendingRegulationsCount: number;
  verifiedCourseWeightsCount: number;
  unverifiedCourseWeightsCount: number;
  newlyDetectedDocumentsCount: number;
  applicableRegulations: VerifiedRegulationRecord[];
  pendingReview: KnowledgeSyncState["pendingReview"];
  history: KnowledgeSyncState["history"];
  officialSources: typeof OFFICIAL_UIT_SOURCES;
}

export interface PersistedAcademicKnowledgeState {
  profile: StudentAcademicProfile;
  syncState: KnowledgeSyncState;
}

export function createInitialAcademicKnowledgeState(
  profileOverrides?: Partial<StudentAcademicProfile>
): PersistedAcademicKnowledgeState {
  return {
    profile: createDefaultStudentAcademicProfile(profileOverrides),
    syncState: createInitialKnowledgeSyncState(),
  };
}

/**
 * Deterministic rule retrieval for a specific user question or AI task.
 * Selects ONLY the relevant regulation clauses to minimize token usage
 * while always keeping core GPA & exemption constraints.
 */
export function selectRelevantRulesForQuery(params: {
  query: string;
  profile: StudentAcademicProfile;
  courses: UitCourseRecord[];
  regulations?: readonly VerifiedRegulationRecord[];
}): VerifiedRegulationRecord[] {
  const applicable = resolveApplicableRegulations(params.profile, params.regulations ?? VERIFIED_UIT_REGULATIONS);
  const folded = params.query
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

  const selected = new Map<string, VerifiedRegulationRecord>();

  // Always include core GPA regulations (790/QĐ & 1393/QĐ)
  for (const reg of applicable) {
    if (reg.scope === "gpa_and_grading") {
      selected.set(reg.ruleId, reg);
    }
  }

  const wantsForeignLang =
    /\b(ielts|iel04|iel05|eng0|ngoai ngu|tieng anh|tieng nhat|vstep|mien|chuan dau ra)\b/.test(folded) ||
    params.courses.some((c) => /^(IEL|ENG|PET|JAN)\d+/i.test(c.courseCode));

  if (wantsForeignLang) {
    const fl = getForeignLanguageRegulationForCohort(params.profile.admissionCohort, applicable);
    if (fl) selected.set(fl.ruleId, fl);
  }

  const wantsCreditRecognition =
    /\b(cong nhan tin chi|tin chi tich luy|mien|412|513|chuyen doi|mooc)\b/.test(folded) ||
    params.courses.some((c) => c.courseExempt || c.examExempt || c.recognitionConfirmed || c.specialGrade === "M" || c.specialGrade === "BL");

  if (wantsCreditRecognition) {
    for (const reg of applicable) {
      if (reg.scope === "credit_recognition") selected.set(reg.ruleId, reg);
    }
  }

  const wantsCurriculumOrProgram =
    /\b(chuong trinh|ctdt|khoa 2026|k21|cttt|cttn|tien tien|tai nang|tot nghiep|khoa luan|126)\b/.test(folded);

  if (wantsCurriculumOrProgram) {
    for (const reg of applicable) {
      if (
        reg.scope === "curriculum" ||
        reg.scope === "advanced_program" ||
        reg.scope === "honors_program" ||
        reg.scope === "english_taught_program"
      ) {
        selected.set(reg.ruleId, reg);
      }
    }
  }

  if (/\b(ects|chau au|371)\b/.test(folded)) {
    for (const reg of applicable) {
      if (reg.scope === "ects_conversion") selected.set(reg.ruleId, reg);
    }
  }

  return Array.from(selected.values());
}

/**
 * Classifies a list of courses deterministically (0 AI calls).
 */
export function classifyCourseList(
  courses: UitCourseRecord[],
  profile: StudentAcademicProfile
): Record<string, CourseClassificationResult> {
  const out: Record<string, CourseClassificationResult> = {};
  for (const course of courses) {
    out[course.id] = classifyUitCourse(course, profile);
  }
  return out;
}

/**
 * Computes the compact summary shown in the "Thiên Cơ Đạo Tàng — Kiến thức học vụ UIT" dashboard.
 */
export function buildKnowledgeStatusSummary(params: {
  profile?: StudentAcademicProfile;
  syncState?: KnowledgeSyncState;
  courses: UitCourseRecord[];
}): KnowledgeStatusSummary {
  const profile = params.profile ?? createDefaultStudentAcademicProfile();
  const syncState = params.syncState ?? createInitialKnowledgeSyncState();
  const applicable = resolveApplicableRegulations(profile, VERIFIED_UIT_REGULATIONS);

  let verifiedCourseWeightsCount = 0;
  let unverifiedCourseWeightsCount = 0;

  for (const c of params.courses) {
    const cls = classifyUitCourse(c, profile);
    if (cls.weightVerificationStatus === "VERIFIED" || cls.weightVerificationStatus === "USER_CONFIRMED") {
      verifiedCourseWeightsCount += 1;
    } else {
      unverifiedCourseWeightsCount += 1;
    }
  }

  return {
    rulesVersion: ACADEMIC_RULES_VERSION,
    profile,
    lastCheckedAt: syncState.lastCheckedAt,
    lastSyncStatus: syncState.lastSyncStatus,
    schedulerMode: syncState.schedulerMode,
    schedulerNote: syncState.schedulerNote,
    applicableRegulationsCount: applicable.length,
    verifiedRegulationsCount: applicable.filter((r) => r.verificationStatus === "VERIFIED").length,
    pendingRegulationsCount: applicable.filter(
      (r) => r.verificationStatus === "PENDING_VERIFICATION" || r.verificationStatus === "CONFLICTING"
    ).length,
    verifiedCourseWeightsCount,
    unverifiedCourseWeightsCount,
    newlyDetectedDocumentsCount: syncState.pendingReview.length,
    applicableRegulations: applicable,
    pendingReview: syncState.pendingReview,
    history: syncState.history,
    officialSources: OFFICIAL_UIT_SOURCES,
  };
}

export { ACADEMIC_RULES_VERSION, UIT_CORE_ACADEMIC_RULES };
