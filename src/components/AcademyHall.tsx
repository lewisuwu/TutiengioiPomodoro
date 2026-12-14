"use client";

import React, { useCallback, useMemo, useRef, useState } from "react";
import { getVietnamDateKey, type ExamDeadlineItem } from "@/lib/realms";
import type { UserProfile } from "@/lib/types";
import {
  applySafeMergeImport,
  ASSESSMENT_TYPE_LABELS,
  clampScore10,
  classifySafeMergeImportBatch,
  computeFullGpaReport,
  findDuplicateCourseGroups,
  mergeDuplicateCourseGroups,
  normalizeSemesterLabel,
  optimizeGpaTarget,
  round1,
  UIT_GRADE_TABLE,
  UNCONFIGURED_UIT_WEIGHTS,
  type CourseAssessmentType,
  type CourseComponentScores,
  type CourseComponentWeights,
  type CourseConfidence,
  type GpaScopeType,
  type OptimizerCourseProposal,
  type UitCourseRecord,
  type UitGpaProfile,
} from "@/lib/uitGpaEngine";
import {
  buildMultiCourseStrategyReport,
  type PriorityGroup,
} from "@/lib/multiCoursePriorityEngine";
import {
  DAY_LABELS,
  DEFAULT_STUDY_PLANNER_PROFILE,
  type StudyMode,
  type StudyPlannerProfile,
  type StudySessionSlot,
} from "@/lib/studyPlannerEngine";
import type { TranscriptImportRow } from "@/app/api/gpa/import/route";
import {
  AlertTriangle,
  Bot,
  Calculator,
  CalendarClock,
  Check,
  CheckCircle2,
  FileUp,
  GraduationCap,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Table2,
  Target,
  Trash2,
  Unlock,
  X,
} from "lucide-react";
import { SubjectBadgeIcon } from "./SubjectBadgeIcon";
import { AiAdvisorChat, type AdvisorMessage } from "./AiAdvisorChat";
import { StudyPlannerTab } from "./StudyPlannerTab";
import { CourseWeightsTab } from "./CourseWeightsTab";
import { UitKnowledgeDashboard } from "./UitKnowledgeDashboard";
import { classifyUitCourse } from "@/lib/uit/course-classifier";

interface AcademyHallProps {
  user: UserProfile;
  onUpdatePreferences: (partial: Record<string, unknown>, immediate?: boolean) => Promise<void>;
  onNotify: (msg: string) => void;
  onStartPomodoro?: (subjectCode: string, plannedMinutes: number, goalText?: string) => void;
}

const TARGET_PRESETS = [3.2, 3.5, 3.6, 3.8, 4.0];
const UNCONFIGURED_WEIGHTS: CourseComponentWeights = { ...UNCONFIGURED_UIT_WEIGHTS };

function fmtGpa(v: number | null | undefined, digits = 2): string {
  return v !== null && v !== undefined && Number.isFinite(v) ? v.toFixed(digits) : "—";
}

function makeId(prefix: string): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

function daysBetween(today: string, target: string): number {
  const t1 = Date.parse(today + "T00:00:00Z");
  const t2 = Date.parse(target + "T00:00:00Z");
  if (!Number.isFinite(t1) || !Number.isFinite(t2)) return 0;
  return Math.round((t2 - t1) / 86400000);
}

function normalizeCode(v?: string): string {
  return (v ?? "").trim().toUpperCase().replace(/\s+/g, "");
}

type ExemptionUiMode = "gpa" | "exempt_m" | "credit_bl" | "non_gpa";

function getExemptionMode(c: { specialGrade?: UitCourseRecord["specialGrade"]; excludedFromGpa?: boolean }): ExemptionUiMode {
  if (c.specialGrade === "M") return "exempt_m";
  if (c.specialGrade === "BL") return "credit_bl";
  if (c.excludedFromGpa) return "non_gpa";
  return "gpa";
}

function applyExemptionModeToCourse(prev: UitCourseRecord, mode: ExemptionUiMode): UitCourseRecord {
  if (mode === "exempt_m") {
    return {
      ...prev,
      specialGrade: "M",
      excludedFromGpa: true,
      manualFinal10: null,
      aiSuggested: false,
    };
  }
  if (mode === "credit_bl") {
    return {
      ...prev,
      specialGrade: "BL",
      excludedFromGpa: true,
      manualFinal10: null,
      aiSuggested: false,
    };
  }
  if (mode === "non_gpa") {
    return {
      ...prev,
      specialGrade: null,
      excludedFromGpa: true,
    };
  }
  return {
    ...prev,
    specialGrade: null,
    excludedFromGpa: false,
  };
}

export const AcademyHall = React.memo(function AcademyHall({
  user,
  onUpdatePreferences,
  onNotify,
  onStartPomodoro,
}: AcademyHallProps) {
  const initialProfile: UitGpaProfile = user.preferences.gpaProfile ?? {
    targetGpa4: 3.6,
    activeSemester: "HK1 2026-2027",
    courses: [],
  };

  const [courses, setCourses] = useState<UitCourseRecord[]>(initialProfile.courses ?? []);
  const [undoStack, setUndoStack] = useState<UitCourseRecord[][]>([]);
  const [targetGpa4, setTargetGpa4] = useState<number>(initialProfile.targetGpa4 ?? 3.6);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(initialProfile.updatedAt ?? null);
  const lastLocalUpdatedAtRef = useRef<string | null>(initialProfile.updatedAt ?? null);
  const [scope, setScope] = useState<GpaScopeType>("dtbc");
  const [subTab, setSubTab] = useState<"grades" | "weights" | "optimizer" | "planner" | "advisor">("grades");
  const [activePlanId, setActivePlanId] = useState<"safe" | "balanced" | "breakthrough">("balanced");
  const [gradeViewMode, setGradeViewMode] = useState<"excel" | "cards">("excel");
  const [expandedCourseId, setExpandedCourseId] = useState<string | null>(null);
  const [showUitScale, setShowUitScale] = useState(false);

  // Sync if server gpaProfile updates externally (e.g., cross-tab sync or fresh fetchAll)
  React.useEffect(() => {
    const serverProfile = user.preferences.gpaProfile;
    if (!serverProfile || !serverProfile.updatedAt) return;
    if (serverProfile.updatedAt === lastLocalUpdatedAtRef.current) return;
    lastLocalUpdatedAtRef.current = serverProfile.updatedAt;
    setCourses(serverProfile.courses ?? []);
    if (typeof serverProfile.targetGpa4 === "number" && Number.isFinite(serverProfile.targetGpa4)) {
      setTargetGpa4(serverProfile.targetGpa4);
    }
    setLastSavedAt(serverProfile.updatedAt);
  }, [user.preferences.gpaProfile]);

  // Study Planner state
  const [studyProfile, setStudyProfile] = useState<StudyPlannerProfile>(
    user.preferences.studyPlannerProfile ?? DEFAULT_STUDY_PLANNER_PROFILE
  );

  // AI Strategy Advisor state (Tab 2 "Quân Sư đề xuất")
  const [aiStrategyBusy, setAiStrategyBusy] = useState(false);
  const [aiStrategyCache, setAiStrategyCache] = useState<{ hash: string; text: string; usedAi: boolean } | null>(null);

  // Add course form state
  const [showAddForm, setShowAddForm] = useState(false);
  const [newSemester, setNewSemester] = useState(initialProfile.activeSemester || "HK1 2026-2027");
  const [newCode, setNewCode] = useState("");
  const [newClassCode, setNewClassCode] = useState("");
  const [newName, setNewName] = useState("");
  const [newCredits, setNewCredits] = useState(4);
  const [newExcluded, setNewExcluded] = useState(false);

  // Multi-image / batch transcript import state (V1.1 ADD-ONLY default)
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [queuedImportFiles, setQueuedImportFiles] = useState<Array<{ id: string; file: File; previewUrl?: string }>>([]);
  const [importConsentFiles, setImportConsentFiles] = useState<File[] | null>(null);
  const [importConsentNotice, setImportConsentNotice] = useState<string | null>(null);
  const [importPreview, setImportPreview] = useState<TranscriptImportRow[] | null>(null);
  const [importImageCount, setImportImageCount] = useState<number>(0);
  const [committingImport, setCommittingImport] = useState(false);
  const [overwriteConflictIds, setOverwriteConflictIds] = useState<string[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const defaultAcademicSemester = useMemo(
    () =>
      normalizeSemesterLabel(
        user.preferences.academicKnowledge?.profile.semester || newSemester || "HK1 2026-2027",
        "HK1 2026-2027"
      ),
    [user.preferences.academicKnowledge?.profile.semester, newSemester]
  );

  const persistProfile = useCallback(
    async (nextCourses: UitCourseRecord[], nextTarget: number, nextSemester?: string): Promise<boolean> => {
      const savedIso = new Date().toISOString();
      lastLocalUpdatedAtRef.current = savedIso;
      const profile: UitGpaProfile = {
        targetGpa4: nextTarget,
        activeSemester: nextSemester ?? newSemester,
        courses: nextCourses,
        updatedAt: savedIso,
      };
      setSaveState("saving");
      try {
        await onUpdatePreferences({ gpaProfile: profile }, true);
        setSaveState("saved");
        setLastSavedAt(savedIso);
        return true;
      } catch {
        setSaveState("error");
        return false;
      }
    },
    [onUpdatePreferences, newSemester]
  );

  const persistStudyProfile = useCallback(
    (next: StudyPlannerProfile) => {
      setStudyProfile(next);
      void onUpdatePreferences({ studyPlannerProfile: next });
    },
    [onUpdatePreferences]
  );

  const todayVn = getVietnamDateKey();
  const examDaysByCourseKey = useMemo(() => {
    const out: Record<string, number> = {};
    for (const ex of user.preferences.examDeadlines ?? []) {
      if (ex.done) continue;
      const dl = daysBetween(todayVn, ex.date);
      if (dl < 0) continue;
      const clsKey = normalizeCode(ex.classCode);
      const codeKey = normalizeCode(ex.courseCode);
      if (clsKey) out[clsKey] = dl;
      if (codeKey && out[codeKey] === undefined) out[codeKey] = dl;
    }
    return out;
  }, [user.preferences.examDeadlines, todayVn]);

  const [showAllStrategyCourses, setShowAllStrategyCourses] = useState(false);

  const examDateByCourseKey = useMemo(() => {
    const out: Record<string, string> = {};
    for (const ex of user.preferences.examDeadlines ?? []) {
      if (ex.done || !ex.date) continue;
      const clsKey = normalizeCode(ex.classCode);
      const codeKey = normalizeCode(ex.courseCode);
      if (clsKey) out[clsKey] = ex.date;
      if (codeKey && out[codeKey] === undefined) out[codeKey] = ex.date;
    }
    return out;
  }, [user.preferences.examDeadlines]);

  const report = useMemo(() => computeFullGpaReport(courses), [courses]);
  const optimizer = useMemo(
    () => optimizeGpaTarget({ courses, targetGpa4, scope, examDaysByCourseKey }),
    [courses, targetGpa4, scope, examDaysByCourseKey]
  );
  const strategyReport = useMemo(
    () =>
      buildMultiCourseStrategyReport({
        courses,
        targetGpa4,
        scope,
        examDaysByCourseKey,
        examDateByCourseKey,
      }),
    [courses, targetGpa4, scope, examDaysByCourseKey, examDateByCourseKey]
  );
  const activeStrategy = strategyReport.strategies[activePlanId];

  const visibleCourses = useMemo(() => {
    if (scope === "cumulative" || scope === "dtbc" || scope === "dtbctl") return courses;
    return courses.filter((c) => (c.semester.trim() || "HK hiện tại") === scope);
  }, [courses, scope]);

  // Link courses to Thiên Đạo Học Lịch exam deadlines by classCode or courseCode
  const examByCourseKey = useMemo(() => {
    const map = new Map<string, ExamDeadlineItem & { daysLeft: number }>();
    for (const ex of user.preferences.examDeadlines ?? []) {
      if (ex.done) continue;
      const daysLeft = daysBetween(todayVn, ex.date);
      const clsKey = normalizeCode(ex.classCode);
      const codeKey = normalizeCode(ex.courseCode);
      if (clsKey) map.set(`cls:${clsKey}`, { ...ex, daysLeft });
      if (codeKey && !map.has(`code:${codeKey}`)) map.set(`code:${codeKey}`, { ...ex, daysLeft });
    }
    return map;
  }, [user.preferences.examDeadlines, todayVn]);

  function findLinkedExam(c: UitCourseRecord) {
    if (c.classCode) {
      const byCls = examByCourseKey.get(`cls:${normalizeCode(c.classCode)}`);
      if (byCls) return byCls;
    }
    return examByCourseKey.get(`code:${normalizeCode(c.courseCode)}`);
  }

  function updateCourse(id: string, updater: (prev: UitCourseRecord) => UitCourseRecord) {
    setCourses((prev) => {
      const next = prev.map((c) => (c.id === id ? updater(c) : c));
      persistProfile(next, targetGpa4);
      return next;
    });
  }

  function handleAddCourse(e: React.FormEvent) {
    e.preventDefault();
    const code = newCode.trim().toUpperCase();
    const name = newName.trim();
    if (!code || !name) return;
    const sem = newSemester.trim() || "HK1 2025-2026";
    const entry: UitCourseRecord = {
      id: makeId("crs"),
      semester: sem,
      courseCode: code.slice(0, 24),
      classCode: newClassCode.trim().toUpperCase().slice(0, 40) || undefined,
      name: name.slice(0, 120),
      credits: Math.max(1, Math.min(10, Math.round(Number(newCredits) || 3))),
      status: "pending",
      locked: false,
      excludedFromGpa: newExcluded,
      weights: { ...UNCONFIGURED_WEIGHTS },
      weightMeta: { status: "unconfigured" },
      scores: { qt: null, gk: null, th: null, da: null, ck: null },
      manualFinal10: null,
      confidence: "medium",
    };
    const next = [...courses, entry];
    setCourses(next);
    persistProfile(next, targetGpa4, sem);
    setNewCode("");
    setNewClassCode("");
    setNewName("");
    setNewExcluded(false);
    setShowAddForm(false);
    onNotify(`Đã thêm môn ${entry.courseCode} — ${entry.name} (hãy cấu hình tỷ trọng ở tab Tỷ trọng học phần).`);
  }

  function handleSyncFromCalendar() {
    const deadlines = user.preferences.examDeadlines ?? [];
    if (deadlines.length === 0) {
      onNotify("Chưa có môn nào trong Thiên Đạo Học Lịch.");
      return;
    }
    const existingKeys = new Set(
      courses.flatMap((c) => [normalizeCode(c.classCode), normalizeCode(c.courseCode)].filter(Boolean))
    );
    const added: UitCourseRecord[] = [];
    for (const ex of deadlines) {
      if (ex.kind === "event") continue;
      const clsKey = normalizeCode(ex.classCode);
      const codeKey = normalizeCode(ex.courseCode);
      if ((clsKey && existingKeys.has(clsKey)) || (codeKey && existingKeys.has(codeKey))) continue;
      const courseCode = (ex.courseCode || ex.classCode || ex.name.slice(0, 10)).trim().toUpperCase().slice(0, 24);
      if (!courseCode) continue;
      existingKeys.add(normalizeCode(courseCode));
      if (clsKey) existingKeys.add(clsKey);
      added.push({
        id: makeId("cal"),
        semester: newSemester.trim() || "HK1 2025-2026",
        courseCode,
        classCode: ex.classCode?.trim().toUpperCase() || undefined,
        name: ex.name.trim().slice(0, 120),
        credits: 3,
        status: "pending",
        locked: false,
        weights: { ...UNCONFIGURED_WEIGHTS },
        weightMeta: { status: "unconfigured" },
        scores: { qt: null, gk: null, th: null, da: null, ck: null },
        manualFinal10: null,
        confidence: "medium",
      });
    }
    if (added.length === 0) {
      onNotify("Tất cả môn trong Thiên Đạo Học Lịch đã có sẵn trong Thiên Cơ Các.");
      return;
    }
    const next = [...courses, ...added];
    setCourses(next);
    persistProfile(next, targetGpa4);
    onNotify(`Đã đồng bộ ${added.length} môn từ Thiên Đạo Học Lịch (không cần nhập lại).`);
  }

  function handleDeleteCourse(id: string) {
    const next = courses.filter((c) => c.id !== id);
    setCourses(next);
    persistProfile(next, targetGpa4);
  }

  function handleTargetChange(val: number) {
    const clamped = Math.max(0, Math.min(4.0, Math.round(val * 100) / 100));
    setTargetGpa4(clamped);
    persistProfile(courses, clamped);
  }

  const handleApplyPlan = useCallback(
    (proposals: OptimizerCourseProposal[], planTitle: string) => {
      const byId = new Map(proposals.map((p) => [p.courseId, p]));
      const appliedCount = courses.filter(
        (c) => byId.has(c.id) && !c.locked && c.status !== "official"
      ).length;
      if (appliedCount === 0) {
        onNotify("Không có môn chưa khóa nào để áp dụng.");
        return;
      }
      setUndoStack((prev) => [...prev.slice(-9), courses]);
      const next = courses.map((c) => {
        const prop = byId.get(c.id);
        if (!prop || c.locked || c.status === "official") return c;
        const nextScores = { ...c.scores };
        let nextCustom = c.customComponents;
        if (prop.hasValidWeights && prop.missingComponents.length > 0) {
          if (Array.isArray(c.customComponents) && c.customComponents.length > 0) {
            const needById = new Map(prop.missingComponents.map((m) => [m.key, m.neededScore]));
            nextCustom = c.customComponents.map((comp) => {
              const need = needById.get(comp.id);
              if (comp.score === null && need !== null && need !== undefined && need <= 10) {
                return { ...comp, score: round1(clampScore10(need)) };
              }
              return comp;
            });
          } else {
            for (const mc of prop.missingComponents) {
              const k = mc.key as keyof CourseComponentScores;
              if (k in nextScores && nextScores[k] === null && mc.neededScore !== null && mc.neededScore <= 10) {
                nextScores[k] = round1(clampScore10(mc.neededScore));
              }
            }
          }
        }
        return {
          ...c,
          status: "projected" as const,
          scores: nextScores,
          customComponents: nextCustom,
          manualFinal10: round1(clampScore10(prop.targetScore10)),
          targetScore10: round1(clampScore10(prop.targetScore10)),
          aiSuggested: true,
          proposedPlanLabel: planTitle,
        };
      });
      setCourses(next);
      persistProfile(next, targetGpa4);
      onNotify(`Đã áp dụng "${planTitle}" cho ${appliedCount} môn dự kiến (giữ nguyên môn đã khóa).`);
    },
    [courses, persistProfile, targetGpa4, onNotify]
  );

  function handleUndoPlan() {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setCourses(prev);
    persistProfile(prev, targetGpa4);
    onNotify("Đã hoàn tác phương án điểm vừa áp dụng.");
  }

  async function handleAskAiStrategy() {
    const hash = JSON.stringify({
      targetGpa4,
      scope,
      c: courses.map((x) => [x.id, x.status, x.locked, x.manualFinal10, x.scores, x.confidence]),
    });
    if (aiStrategyCache && aiStrategyCache.hash === hash) {
      onNotify("Đang hiển thị phân tích Quân Sư đã lưu cho bảng điểm hiện tại (tiết kiệm quota).");
      return;
    }
    setAiStrategyBusy(true);
    try {
      const res = await fetch("/api/ai-advisor/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: `Phân tích 3 phương án (An toàn, Cân bằng, Bứt phá) cho mục tiêu GPA ${targetGpa4.toFixed(2)} (${scope === "cumulative" ? "tích lũy" : scope}). Chỉ rõ nên chọn phương án nào, môn ưu tiên, khoảng dự phòng và mức độ khó dựa trên số ngày còn lại.`,
          courses,
          targetGpa4,
          scope,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.reply) {
        setAiStrategyCache({ hash, text: String(data.reply), usedAi: Boolean(data.usedAi) });
      } else {
        onNotify(data.error || "Không thể gọi Quân Sư lúc này.");
      }
    } catch {
      onNotify("Lỗi kết nối Quân Sư.");
    } finally {
      setAiStrategyBusy(false);
    }
  }

  function enqueueImportFiles(incoming: File[]) {
    if (incoming.length === 0) return;
    setImportError(null);
    setQueuedImportFiles((prev) => {
      const next = [...prev];
      for (const f of incoming) {
        if (next.length >= 10) break;
        const previewUrl = f.type.startsWith("image/") ? URL.createObjectURL(f) : undefined;
        next.push({ id: makeId("img"), file: f, previewUrl });
      }
      return next;
    });
  }

  async function runTranscriptImportBatch(files: File[], allowAi: boolean) {
    if (files.length === 0) return;
    setImporting(true);
    setImportError(null);
    setImportConsentFiles(null);
    setImportConsentNotice(null);

    try {
      const fd = new FormData();
      for (const f of files) {
        fd.append("files", f);
      }
      fd.append("allowAi", allowAi ? "true" : "false");
      const res = await fetch("/api/gpa/import", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setImportError(data.error || `Không thể đọc tệp bảng điểm (HTTP ${res.status}).`);
        return;
      }
      if (data.status === "ai_consent_required") {
        setImportConsentFiles(files);
        setImportConsentNotice(data.notice);
        return;
      }
      if (data.status === "preview" && Array.isArray(data.courses)) {
        setImportPreview(data.courses as TranscriptImportRow[]);
        setImportImageCount(Number(data.imageCount) || files.length);
      }
    } catch {
      setImportError("Lỗi kết nối khi đọc tệp bảng điểm.");
    } finally {
      setImporting(false);
    }
  }

  const importClassification = useMemo(
    () =>
      importPreview
        ? classifySafeMergeImportBatch(courses, importPreview, defaultAcademicSemester)
        : null,
    [courses, importPreview, defaultAcademicSemester]
  );

  const duplicateGroups = useMemo(
    () => findDuplicateCourseGroups(courses, defaultAcademicSemester),
    [courses, defaultAcademicSemester]
  );

  const handleMergeDuplicates = useCallback(async () => {
    const { nextCourses, removedCount } = mergeDuplicateCourseGroups(courses, defaultAcademicSemester);
    if (removedCount === 0) return;
    const prevCourses = courses;
    setCourses(nextCourses);
    const ok = await persistProfile(nextCourses, targetGpa4);
    if (!ok) {
      setCourses(prevCourses);
      onNotify("Không thể lưu hợp nhất bản ghi trùng lên máy chủ. Vui lòng thử lại.");
      return;
    }
    onNotify(`Đã hợp nhất an toàn ${removedCount} bản ghi trùng (bảo toàn điểm & tách riêng LT/TH).`);
  }, [courses, defaultAcademicSemester, persistProfile, targetGpa4, onNotify]);

  const handleCommitTranscriptPreview = useCallback(async () => {
    if (!importPreview || importPreview.length === 0 || committingImport) return;
    setCommittingImport(true);
    setImportError(null);
    const prevCourses = courses;
    const { nextCourses, addedCourses, updatedCourseIds, classification } = applySafeMergeImport({
      existingCourses: courses,
      incomingRows: importPreview,
      defaultSemester: defaultAcademicSemester,
      overwriteConflictIds: new Set(overwriteConflictIds),
      idFactory: (idx) => makeId(`imp${idx}`),
    });

    const ok = await persistProfile(nextCourses, targetGpa4);
    setCommittingImport(false);
    if (!ok) {
      // Keep preview & extracted scores intact so the user can retry!
      setCourses(prevCourses);
      setImportError("Không thể lưu lên máy chủ (API save thất bại). Dữ liệu xem trước và điểm đã trích xuất vẫn được giữ nguyên — hãy thử lại.");
      return;
    }

    setCourses(nextCourses);
    setImportPreview(null);
    setOverwriteConflictIds([]);
    setQueuedImportFiles([]);
    setImportImageCount(0);
    onNotify(
      `SAFE MERGE: Đã thêm ${addedCourses.length} môn mới, bổ sung điểm cho ${updatedCourseIds.length} môn đã có, giữ nguyên ${classification.unchangedRows.length + classification.lockedSkipped.length} môn không đổi.`
    );
  }, [
    importPreview,
    committingImport,
    courses,
    defaultAcademicSemester,
    overwriteConflictIds,
    persistProfile,
    targetGpa4,
    onNotify,
  ]);

  function handlePanelPaste(e: React.ClipboardEvent) {
    // Allow consecutive Ctrl+V/Cmd+V image pastes into the Grades tab queue!
    if (subTab !== "grades") return;
    const items = e.clipboardData?.items;
    if (!items) return;
    const pasted: File[] = [];
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith("image/")) {
        const file = items[i].getAsFile();
        if (file) pasted.push(file);
      }
    }
    if (pasted.length > 0) {
      e.preventDefault();
      enqueueImportFiles(pasted);
      onNotify(`Đã thêm ${pasted.length} ảnh vào hàng đợi import (bấm Phân tích để xem trước ADD-ONLY).`);
    }
  }

  function handlePanelDrop(e: React.DragEvent) {
    if (subTab !== "grades") return;
    const dropped = Array.from(e.dataTransfer?.files ?? []);
    if (dropped.length === 0) return;
    e.preventDefault();
    enqueueImportFiles(dropped);
    onNotify(`Đã thêm ${dropped.length} tệp/ảnh vào hàng đợi import.`);
  }

  const activeProposalByCourseId = useMemo(() => {
    const map = new Map<string, OptimizerCourseProposal>();
    const activePlan =
      optimizer.plans.find((p) => p.id === activePlanId) ?? optimizer.plans[1] ?? optimizer.plans[0];
    if (!activePlan) return map;
    for (const prop of activePlan.proposals) {
      map.set(prop.courseId, prop);
    }
    return map;
  }, [optimizer.plans, activePlanId]);

  const activeScopeOfficial =
    scope === "dtbctl"
      ? report.officialDtbctl
      : scope === "dtbc" || scope === "cumulative"
        ? report.officialDtbc
        : report.semesters.find((s) => s.semester === scope)?.official ?? report.officialDtbc;
  const activeScopeProjected =
    scope === "dtbctl"
      ? report.projectedDtbctl
      : scope === "dtbc" || scope === "cumulative"
        ? report.projectedDtbc
        : report.semesters.find((s) => s.semester === scope)?.projected ?? report.projectedDtbc;

  const activeScopeLabel =
    scope === "dtbctl" ? "ĐTBCTL" : scope === "dtbc" || scope === "cumulative" ? "ĐTBC" : `ĐTBHK (${scope})`;

  const todayDow = ((new Date().getDay() + 6) % 7) + 1;
  const todayStudySessions = useMemo(
    () => studyProfile.sessions.filter((s) => s.dayOfWeek === todayDow),
    [studyProfile.sessions, todayDow]
  );

  return (
    <section
      className="academy-hall surface"
      id="academy-hall-section"
      onPaste={handlePanelPaste}
      onDragOver={(e) => {
        if (subTab === "grades") e.preventDefault();
      }}
      onDrop={handlePanelDrop}
    >
      {/* Header + 5 Main Sub-tabs of Thiên Cơ Các */}
      <div className="academy-header">
        <div className="academy-title-row">
          <span className="academy-emblem" aria-hidden="true">
            <GraduationCap size={20} />
          </span>
          <div>
            <h2 className="academy-title">Thiên Cơ Các — UIT GPA & AI Quân Sư</h2>
            <p className="academy-subtitle">
              Quy chế UIT (790/QĐ-ĐHCNTT & 1393/QĐ-ĐHCNTT) · Tách ĐTBHK / ĐTBC / ĐTBCTL · Tối ưu GPA thô · Thời khóa biểu & AI Quân Sư
            </p>
          </div>
        </div>

        <div className="academy-subtabs" role="tablist" aria-label="Chức năng Thiên Cơ Các">
          <button
            type="button"
            role="tab"
            aria-selected={subTab === "grades"}
            className={`academy-subtab ${subTab === "grades" ? "is-active" : ""}`}
            onClick={() => setSubTab("grades")}
            id="tab-academy-grades"
          >
            <Calculator size={14} />
            Bảng điểm & GPA ({courses.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === "weights"}
            className={`academy-subtab ${subTab === "weights" ? "is-active" : ""}`}
            onClick={() => setSubTab("weights")}
            id="tab-academy-weights"
          >
            <SlidersHorizontal size={14} />
            Tỷ trọng học phần
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === "optimizer"}
            className={`academy-subtab ${subTab === "optimizer" ? "is-active" : ""}`}
            onClick={() => setSubTab("optimizer")}
            id="tab-academy-optimizer"
          >
            <Target size={14} />
            Tối ưu GPA
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === "planner"}
            className={`academy-subtab ${subTab === "planner" ? "is-active" : ""}`}
            onClick={() => setSubTab("planner")}
            id="tab-academy-planner"
          >
            <CalendarClock size={14} />
            Thời khóa biểu ({studyProfile.sessions.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === "advisor"}
            className={`academy-subtab ${subTab === "advisor" ? "is-active" : ""}`}
            onClick={() => setSubTab("advisor")}
            id="tab-academy-advisor"
          >
            <Bot size={14} />
            AI Quân Sư
          </button>
        </div>
      </div>

      {/* Thiên Cơ Đạo Tàng — UIT Academic Knowledge Status Dashboard */}
      <UitKnowledgeDashboard
        courses={courses}
        initialKnowledge={user.preferences.academicKnowledge}
        onSaveKnowledge={async (nextKnowledge) => {
          await onUpdatePreferences({ academicKnowledge: nextKnowledge }, true);
        }}
        onNotify={onNotify}
        onOpenWeightsTab={() => setSubTab("weights")}
      />

      {/* Top KPI Summary Strip */}
      <div className="academy-kpi-grid">
        <div className="academy-kpi-card">
          <span className="academy-kpi-label">{activeScopeLabel} Chính Thức (Hệ 4 mô phỏng)</span>
          <strong className="academy-kpi-val font-mono" id="kpi-official-gpa4">
            {fmtGpa(activeScopeOfficial.gpa4)}
          </strong>
          <span className="academy-kpi-meta">
            Hệ 10: {fmtGpa(activeScopeOfficial.gpa10)} · {activeScopeOfficial.classification} · Bao phủ:{" "}
            {activeScopeOfficial.creditsAttempted}/{activeScopeOfficial.totalEligibleCreditsInScope} TC ({activeScopeOfficial.creditsPassed} TC đạt)
          </span>
        </div>

        <div className="academy-kpi-card is-accent">
          <span className="academy-kpi-label">{activeScopeLabel} Dự Kiến (Hệ 4 mô phỏng)</span>
          <strong className="academy-kpi-val font-mono" id="kpi-projected-gpa4">
            {fmtGpa(activeScopeProjected.gpa4)}
          </strong>
          <span className="academy-kpi-meta">
            Hệ 10: {fmtGpa(activeScopeProjected.gpa10)} · Thô: {fmtGpa(activeScopeProjected.rawGpa4, 4)} · {activeScopeProjected.classification}
          </span>
        </div>

        <div className="academy-kpi-card">
          <span className="academy-kpi-label">Trần GPA Tối Đa</span>
          <strong className="academy-kpi-val font-mono" id="kpi-max-gpa4">
            {fmtGpa(optimizer.maxPossibleGpa4)}
          </strong>
          <span className="academy-kpi-meta">
            Thô tối đa: {fmtGpa(optimizer.maxPossibleRawGpa4, 4)} ·{" "}
            {optimizer.projectedRawGpa4 !== null && optimizer.projectedRawGpa4 >= targetGpa4 - 1e-9
              ? `Đạt mục tiêu ${targetGpa4.toFixed(2)}`
              : `Còn cách mục tiêu +${Math.max(0, optimizer.gapToTarget).toFixed(2)}`}
          </span>
        </div>

        <div
          className={`academy-kpi-card ${
            courses.length === 0 || optimizer.maxPossibleGpa4 === null
              ? ""
              : optimizer.feasible
                ? "is-feasible"
                : "is-infeasible"
          }`}
        >
          <span className="academy-kpi-label" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.4rem" }}>
            <span>Mục Tiêu ({activeScopeLabel} · theo GPA thô)</span>
            <span
              id="academy-autosave-status"
              className="font-mono"
              style={{ fontSize: "0.7rem", opacity: 0.85 }}
              title={lastSavedAt ? `Lần lưu DB gần nhất: ${new Date(lastSavedAt).toLocaleString("vi-VN")}` : "Tự động lưu vào tài khoản"}
            >
              {saveState === "saving"
                ? "Đang lưu DB…"
                : saveState === "error"
                  ? "⚠ Lỗi lưu DB"
                  : saveState === "saved" || lastSavedAt
                    ? "✓ Đã lưu DB"
                    : "Auto-Save sẵn sàng"}
            </span>
          </span>
          <div className="academy-target-inline">
            <input
              type="number"
              min={0}
              max={4}
              step={0.05}
              value={targetGpa4}
              onChange={(e) => handleTargetChange(Number(e.target.value))}
              className="input font-mono academy-target-input"
              aria-label="Mục tiêu GPA hệ 4"
              id="input-gpa-target"
            />
            <span
              id="kpi-feasibility-pill"
              className={`academy-feas-pill ${
                courses.length === 0 || optimizer.maxPossibleGpa4 === null
                  ? ""
                  : optimizer.feasible
                    ? "is-ok"
                    : "is-no"
              }`}
            >
              {courses.length === 0 || optimizer.maxPossibleGpa4 === null
                ? "Chưa có dữ liệu"
                : optimizer.feasible
                  ? "Khả thi"
                  : "Bất khả thi"}
            </span>
          </div>
          <div className="academy-preset-row">
            {TARGET_PRESETS.map((p) => (
              <button
                key={p}
                type="button"
                className={`academy-preset-chip font-mono ${Math.abs(targetGpa4 - p) < 0.01 ? "is-active" : ""}`}
                onClick={() => handleTargetChange(p)}
              >
                {p.toFixed(1)}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Dashboard Tín chỉ tích lũy (Local Credit Engine) */}
      <section
        id="academy-credit-dashboard"
        aria-label="Dashboard Tín chỉ tích lũy"
        style={{
          marginTop: "10px",
          marginBottom: "10px",
          padding: "10px 14px",
          borderRadius: "12px",
          border: "1px solid var(--border-subtle, rgba(128,128,128,0.22))",
          background: "var(--bg-card, rgba(128,128,128,0.04))",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.5rem", marginBottom: "8px" }}>
          <strong style={{ fontSize: "0.86rem" }}>Dashboard Tín Chỉ Tích Lũy (Local Credit Engine)</strong>
          <span style={{ fontSize: "0.75rem", opacity: 0.78 }}>
            Tự động tách tín chỉ miễn/công nhận (M/BL) khỏi mẫu số GPA — không gán A+
          </span>
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(145px, 1fr))",
            gap: "8px",
          }}
        >
          <div className="academy-kpi-card" style={{ padding: "8px 10px" }}>
            <span className="academy-kpi-label">Tổng tín chỉ</span>
            <strong className="academy-kpi-val font-mono" id="credit-total" style={{ fontSize: "1.15rem" }}>
              {activeStrategy.creditSummary.totalCredits} TC
            </strong>
          </div>
          <div className="academy-kpi-card" style={{ padding: "8px 10px" }}>
            <span className="academy-kpi-label">Tích lũy chính thức</span>
            <strong className="academy-kpi-val font-mono" id="credit-official-acc" style={{ fontSize: "1.15rem" }}>
              {activeStrategy.creditSummary.officialAccumulatedCredits} TC
            </strong>
          </div>
          <div className="academy-kpi-card" style={{ padding: "8px 10px" }}>
            <span className="academy-kpi-label">Miễn / Công nhận</span>
            <strong className="academy-kpi-val font-mono" id="credit-exempt" style={{ fontSize: "1.15rem" }}>
              {activeStrategy.creditSummary.exemptCredits} TC
            </strong>
          </div>
          <div className="academy-kpi-card" style={{ padding: "8px 10px" }}>
            <span className="academy-kpi-label">Tích lũy dự kiến</span>
            <strong className="academy-kpi-val font-mono" id="credit-projected-acc" style={{ fontSize: "1.15rem" }}>
              {activeStrategy.creditSummary.projectedAccumulatedCredits} TC
            </strong>
          </div>
          <div className="academy-kpi-card is-accent" style={{ padding: "8px 10px" }}>
            <span className="academy-kpi-label">Tín chỉ tính GPA</span>
            <strong className="academy-kpi-val font-mono" id="credit-gpa-eligible" style={{ fontSize: "1.15rem" }}>
              {activeStrategy.creditSummary.gpaEligibleCredits} TC
            </strong>
          </div>
        </div>
      </section>

      {/* Thiên Cơ Chiến Lược — Multi-Course GPA Priority Optimizer (always visible) */}
      <div
        id="thien-co-chien-luoc"
        className="academy-strategy-panel"
        style={{
          marginTop: "10px",
          marginBottom: "12px",
          padding: "12px 14px",
          borderRadius: "12px",
          border: "1px solid var(--border-subtle, rgba(128,128,128,0.22))",
          background: "var(--bg-card, rgba(128,128,128,0.05))",
        }}
      >
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "8px",
              marginBottom: "8px",
            }}
          >
            <div>
              <strong style={{ fontSize: "0.92rem" }}>
                Thiên Cơ Chiến Lược — Nhóm môn ưu tiên
              </strong>
              <span
                className="academy-muted"
                style={{ display: "block", fontSize: "0.75rem", marginTop: "2px" }}
              >
                Mục tiêu: <strong className="font-mono">{targetGpa4.toFixed(2)}</strong> · Dự kiến ({activeStrategy.title}):{" "}
                <strong className="font-mono">
                  {activeStrategy.projectedGpa4 !== null ? activeStrategy.projectedGpa4.toFixed(2) : "—"}
                </strong>
                {activeStrategy.gapToTarget !== null && activeStrategy.gapToTarget > 0
                  ? ` (còn thiếu ${activeStrategy.gapToTarget.toFixed(2)})`
                  : activeStrategy.meetsTarget
                    ? " · Đạt mục tiêu"
                    : ""}
                {" · "}Tín chỉ tích lũy dự kiến:{" "}
                <strong className="font-mono">
                  {activeStrategy.creditSummary.projectedAccumulatedCredits}/{activeStrategy.creditSummary.totalCredits} TC
                </strong>
                {activeStrategy.creditSummary.exemptCredits > 0
                  ? ` (Miễn: ${activeStrategy.creditSummary.exemptCredits} TC · Tính GPA: ${activeStrategy.creditSummary.gpaEligibleCredits} TC)`
                  : ` (Tính GPA: ${activeStrategy.creditSummary.gpaEligibleCredits} TC)`}
              </span>
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: "4px" }}>
              {(
                [
                  ["safe", "An toàn"],
                  ["balanced", "Cân bằng"],
                  ["breakthrough", "Bứt phá"],
                ] as const
              ).map(([sid, label]) => (
                <button
                  key={sid}
                  type="button"
                  className={`academy-preset-chip ${activePlanId === sid ? "is-active" : ""}`}
                  onClick={() => setActivePlanId(sid)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Priority Group Summary Pills */}
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "6px",
              fontSize: "0.75rem",
              marginBottom: "8px",
            }}
          >
            <span className="academy-preset-chip font-mono">
              Cần A+: {activeStrategy.counts.needAPlus}
            </span>
            <span className="academy-preset-chip font-mono">
              Cần A: {activeStrategy.counts.needA}
            </span>
            <span className="academy-preset-chip font-mono">
              Duy trì (B): {activeStrategy.counts.needMaintain}
            </span>
            <span className="academy-preset-chip font-mono">
              Qua môn (C): {activeStrategy.counts.needPass}
            </span>
            <span className="academy-preset-chip font-mono">
              Miễn/Khóa (EX): {activeStrategy.counts.exemptCount}
            </span>
          </div>

          {/* Compact High-Priority Courses Strip */}
          {!showAllStrategyCourses && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginBottom: "8px" }}>
              {activeStrategy.highPriorityItems.length > 0 ? (
                activeStrategy.highPriorityItems.slice(0, 6).map((item) => {
                  const badgeColor: Record<PriorityGroup, string> = {
                    S: "#ef4444",
                    A: "#f59e0b",
                    B: "#3b82f6",
                    C: "#a855f7",
                    EX: "#6b7280",
                  };
                  return (
                    <span
                      key={item.courseId}
                      title={item.reason}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "5px",
                        padding: "3px 8px",
                        borderRadius: "8px",
                        fontSize: "0.76rem",
                        border: "1px solid var(--border-subtle, rgba(128,128,128,0.25))",
                        background: "var(--bg-subtle, rgba(128,128,128,0.06))",
                      }}
                    >
                      <strong style={{ color: badgeColor[item.priorityGroup] }}>
                        [{item.priorityGroup}]
                      </strong>
                      <span className="font-mono">{item.courseCode}</span>
                      <span>
                        → {item.targetScore10 !== null ? item.targetScore10.toFixed(1) : "—"} (
                        {item.targetLetter ?? "—"})
                      </span>
                      <span className="academy-muted font-mono">{item.gpaImpactLabel}</span>
                    </span>
                  );
                })
              ) : (
                <span className="academy-muted" style={{ fontSize: "0.78rem" }}>
                  Chưa có học phần cần tối ưu thêm trong phạm vi này.
                </span>
              )}
            </div>
          )}

          {/* Expandable Full Strategy Table */}
          {showAllStrategyCourses && (
            <div style={{ overflowX: "auto", marginBottom: "8px" }}>
              <table className="advisor-md-table" style={{ width: "100%", fontSize: "0.76rem" }}>
                <thead>
                  <tr>
                    <th>Mã môn</th>
                    <th>Tên môn</th>
                    <th>TC</th>
                    <th>Hiện tại</th>
                    <th>Mục tiêu</th>
                    <th>Chữ</th>
                    <th>GPA Impact</th>
                    <th>Deadline</th>
                    <th>Ưu tiên</th>
                    <th>Lý do</th>
                  </tr>
                </thead>
                <tbody>
                  {activeStrategy.items.map((item) => (
                    <tr key={item.courseId}>
                      <td className="font-mono">{item.courseCode}</td>
                      <td>{item.name}</td>
                      <td className="font-mono">{item.credits}</td>
                      <td className="font-mono">
                        {item.currentScore10 !== null ? item.currentScore10.toFixed(1) : "—"}
                      </td>
                      <td className="font-mono">
                        {item.targetScore10 !== null ? item.targetScore10.toFixed(1) : "—"}
                      </td>
                      <td className="font-mono">
                        <strong>{item.targetLetter ?? "—"}</strong>
                      </td>
                      <td className="font-mono">{item.gpaImpactLabel}</td>
                      <td className="font-mono">
                        {item.daysToExam !== null
                          ? `Còn ${item.daysToExam}d`
                          : item.deadlineIso ?? "—"}
                      </td>
                      <td className="font-mono">
                        <strong>{item.priorityGroup}</strong>
                      </td>
                      <td>{item.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Strategy Action Buttons */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", alignItems: "center" }}>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setShowAllStrategyCourses((v) => !v)}
            >
              {showAllStrategyCourses
                ? "Thu gọn bảng chiến lược"
                : `Xem chiến lược chi tiết (${activeStrategy.items.length} môn)`}
            </button>

            {activeStrategy.sourcePlan && activeStrategy.sourcePlan.proposals.length > 0 && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() =>
                  handleApplyPlan(
                    activeStrategy.sourcePlan!.proposals,
                    `Chiến lược ${activeStrategy.title}`
                  )
                }
              >
                <Check size={13} /> Áp dụng điểm mục tiêu
              </button>
            )}

            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setSubTab("planner")}
            >
              <CalendarClock size={13} /> Lập lịch học theo chiến lược
            </button>

            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setSubTab("advisor")}
            >
              <Bot size={13} /> Hỏi AI Quân Sư
            </button>
          </div>
        </div>

      {/* Scope Bar & UIT Regulation Reference Toggle */}
      <div className="academy-toolbar">
        <div className="academy-scope-bar">
          <label htmlFor="academy-scope-select" className="academy-toolbar-label">
            Phạm vi:
          </label>
          <select
            id="academy-scope-select"
            className="input academy-scope-select"
            value={scope}
            onChange={(e) => setScope(e.target.value)}
          >
            <option value="dtbc">ĐTBC — Điểm TB chung toàn khóa (gồm cả không đạt, lấy điểm cao nhất)</option>
            <option value="dtbctl">ĐTBCTL — Điểm TB chung tích lũy (chỉ môn ĐẠT ≥ 5.0, dùng xét tốt nghiệp)</option>
            {report.semesters.map((s) => (
              <option key={s.semester} value={s.semester}>
                ĐTBHK — {s.semester}
                {s.mergedSummerSemesters.length > 0 ? ` (gộp ${s.mergedSummerSemesters.join(", ")})` : ""}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => setShowUitScale((v) => !v)}
        >
          {showUitScale ? "Ẩn bảng quy đổi UIT" : "Bảng quy đổi UIT (790/QĐ-ĐHCNTT)"}
        </button>
      </div>

      {showUitScale && (
        <div className="academy-uit-scale">
          <div className="academy-scale-grid">
            {UIT_GRADE_TABLE.map((t) => (
              <div key={t.letter} className={`academy-scale-cell ${t.passed ? "is-pass" : "is-fail"}`}>
                <strong className="font-mono">{t.letter}</strong>
                <span className="font-mono">{t.point4.toFixed(1)}</span>
                <small>
                  {t.min10.toFixed(1)}–{t.max10.toFixed(1)}
                </small>
              </div>
            ))}
          </div>
          <p className="academy-scale-note">
            Quy chế UIT (790/QĐ-ĐHCNTT & 1393/QĐ-ĐHCNTT): Hệ 10 là thang chính; thành phần làm tròn 0.5, tổng kết 0.1 (mô phỏng decimal half-up), trung bình 0.01. Loại GDTC, GDQP-AN và I/M/BL khỏi mẫu số GPA. Học kỳ hè gộp vào kỳ trước. Đối chiếu DAA cho kết quả chính thức.
          </p>
        </div>
      )}

      {/* ==================== TAB 1: GRADES & SIMULATOR ==================== */}
      {subTab === "grades" && (
        <div className="academy-grades-pane">
          <div className="academy-pane-actions">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setShowAddForm((v) => !v)}
              id="btn-academy-add-course"
            >
              <Plus size={14} />
              Thêm môn học
            </button>

            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".xlsx,.xls,.csv,.pdf,.png,.jpg,.jpeg,.webp"
              className="sr-only"
              onChange={(e) => {
                const list = Array.from(e.target.files ?? []);
                if (list.length > 0) enqueueImportFiles(list);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => fileInputRef.current?.click()}
              disabled={importing}
              id="btn-academy-import-transcript"
            >
              <FileUp size={14} />
              {importing ? "Đang đọc batch..." : "Thêm ảnh/tệp (Multi · Ctrl+V · Kéo thả)"}
            </button>

            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={handleSyncFromCalendar}
              id="btn-academy-sync-calendar"
              title="Tái sử dụng danh sách môn & mã lớp từ Thiên Đạo Học Lịch"
            >
              <RefreshCw size={14} />
              Đồng bộ từ Học Lịch
            </button>

            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setGradeViewMode((m) => (m === "excel" ? "cards" : "excel"))}
              id="btn-academy-toggle-view"
            >
              <Table2 size={14} />
              {gradeViewMode === "excel" ? "Dạng thẻ chi tiết" : "Dạng bảng Excel"}
            </button>

            {undoStack.length > 0 && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={handleUndoPlan}
                id="btn-academy-undo"
              >
                <RotateCcw size={14} />
                Hoàn tác phương án
              </button>
            )}
          </div>

          {/* V1.1 Multi-Image / File Queue (ADD-ONLY) */}
          {queuedImportFiles.length > 0 && (
            <div className="academy-import-preview" id="academy-import-queue">
              <div className="smart-review-head">
                <strong>Hàng đợi import ({queuedImportFiles.length} tệp/ảnh · Mặc định ADD-ONLY)</strong>
                <span className="smart-review-meta">
                  Dán thêm Ctrl+V liên tiếp hoặc kéo thả thêm ảnh. Chỉ thêm môn mới với ô điểm trống (null), không ghi đè điểm cũ.
                </span>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", margin: "0.5rem 0" }}>
                {queuedImportFiles.map((q) => (
                  <span key={q.id} className="exam-meta-chip font-mono" style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem" }}>
                    {q.previewUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={q.previewUrl} alt={q.file.name} style={{ width: 22, height: 22, objectFit: "cover", borderRadius: 4 }} />
                    )}
                    <span>{q.file.name.slice(0, 28)}</span>
                    <button
                      type="button"
                      className="icon-only-btn"
                      onClick={() => setQueuedImportFiles((prev) => prev.filter((x) => x.id !== q.id))}
                      aria-label={`Xóa ${q.file.name}`}
                    >
                      <X size={11} />
                    </button>
                  </span>
                ))}
              </div>
              <div className="smart-banner-actions">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={importing}
                  onClick={() => void runTranscriptImportBatch(queuedImportFiles.map((q) => q.file), false)}
                  id="btn-academy-analyze-batch"
                >
                  <Sparkles size={13} />
                  {importing ? "Đang phân tích..." : `Phân tích ${queuedImportFiles.length} tệp/ảnh (ADD-ONLY)`}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setQueuedImportFiles([])}
                >
                  Xóa hàng đợi
                </button>
              </div>
            </div>
          )}

          {/* AI Consent for Image/PDF Batch */}
          {importConsentFiles && importConsentNotice && (
            <div className="smart-cal-banner is-warning" role="alert">
              <div className="smart-banner-head">
                <ShieldAlert size={15} />
                <strong>Xác nhận gửi {importConsentFiles.length} ảnh/PDF đến Gemini AI</strong>
              </div>
              <p className="smart-banner-text">{importConsentNotice}</p>
              <div className="smart-banner-actions">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => void runTranscriptImportBatch(importConsentFiles, true)}
                >
                  <Sparkles size={13} />
                  Đồng ý trích xuất
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setImportConsentFiles(null);
                    setImportConsentNotice(null);
                  }}
                >
                  Hủy
                </button>
              </div>
            </div>
          )}

          {importError && (
            <div className="smart-cal-banner is-error" role="alert">
              <div className="smart-banner-head">
                <AlertTriangle size={15} />
                <span>{importError}</span>
              </div>
            </div>
          )}

          {/* Safe Duplicate Merge Banner (when existing duplicates detected) */}
          {duplicateGroups.length > 0 && (
            <div className="smart-cal-banner" id="academy-duplicate-merge-banner" style={{ marginBottom: "10px" }}>
              <div className="smart-banner-head" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: "8px" }}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                  <AlertTriangle size={15} />
                  <strong>
                    Phát hiện {duplicateGroups.length} nhóm lớp trùng học kỳ ({duplicateGroups.map((g) => g.classCode || g.courseCode).join(", ")})
                  </strong>
                  <span style={{ opacity: 0.85, fontSize: "0.78rem" }}>
                    (Giữ nguyên tách riêng IT001 LT/TH và bảo toàn điểm đã có)
                  </span>
                </span>
                <button
                  type="button"
                  id="btn-merge-duplicates"
                  className="btn btn-primary btn-sm"
                  onClick={() => void handleMergeDuplicates()}
                >
                  Hợp nhất an toàn ({duplicateGroups.reduce((s, g) => s + g.courses.length - 1, 0)} dòng dư)
                </button>
              </div>
            </div>
          )}

          {/* Transcript Import Preview (SAFE MERGE IMPORT) */}
          {importPreview && (
            <div
              className="academy-import-preview"
              id="academy-import-preview"
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !committingImport) {
                  e.preventDefault();
                  e.stopPropagation();
                  void handleCommitTranscriptPreview();
                }
              }}
            >
              <div className="smart-review-head">
                <strong>
                  Xem trước SAFE MERGE ({importImageCount} tệp/ảnh · {importPreview.length} dòng):{" "}
                  {importClassification?.newRows.length ?? 0} môn mới ·{" "}
                  {importClassification?.mergeableRows.length ?? 0} bổ sung điểm trống ·{" "}
                  {importClassification?.conflictRows.length ?? 0} xung đột ·{" "}
                  {(importClassification?.unchangedRows.length ?? 0) + (importClassification?.lockedSkipped.length ?? 0)} giữ nguyên
                </strong>
                <span className="smart-review-meta">
                  SAFE MERGE: Lưu đầy đủ điểm đã trích xuất & xác nhận (kể cả điểm 0 và khi tỷ trọng chưa xác minh). Với môn đã có, chỉ bổ sung ô trống; xung đột mặc định giữ điểm cũ. Nhấn Enter hoặc nút Đồng ý để lưu.
                </span>
              </div>
              <div className="academy-excel-wrap">
                <table className="academy-excel-table">
                  <thead>
                    <tr>
                      <th>Học kỳ</th>
                      <th>Mã môn</th>
                      <th>Mã lớp</th>
                      <th>Tên môn</th>
                      <th>TC</th>
                      <th>QT</th>
                      <th>GK</th>
                      <th>TH</th>
                      <th>ĐA</th>
                      <th>CK</th>
                      <th>TK (10)</th>
                      <th>Miễn / Công nhận</th>
                      <th>Trạng thái</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {importPreview.map((row, idx) => (
                      <tr key={idx}>
                        <td>
                          <input
                            type="text"
                            className="input academy-cell-in"
                            value={row.semester}
                            onChange={(e) =>
                              setImportPreview((prev) =>
                                prev ? prev.map((r, i) => (i === idx ? { ...r, semester: e.target.value } : r)) : null
                              )
                            }
                          />
                        </td>
                        <td>
                          <input
                            type="text"
                            className="input font-mono academy-cell-in"
                            value={row.courseCode}
                            onChange={(e) =>
                              setImportPreview((prev) =>
                                prev ? prev.map((r, i) => (i === idx ? { ...r, courseCode: e.target.value } : r)) : null
                              )
                            }
                          />
                        </td>
                        <td>
                          <input
                            type="text"
                            className="input font-mono academy-cell-in"
                            placeholder="—"
                            value={row.classCode ?? ""}
                            onChange={(e) =>
                              setImportPreview((prev) =>
                                prev ? prev.map((r, i) => (i === idx ? { ...r, classCode: e.target.value || undefined } : r)) : null
                              )
                            }
                          />
                        </td>
                        <td>
                          <input
                            type="text"
                            className="input academy-cell-name"
                            value={row.name}
                            onChange={(e) =>
                              setImportPreview((prev) =>
                                prev ? prev.map((r, i) => (i === idx ? { ...r, name: e.target.value } : r)) : null
                              )
                            }
                          />
                          {row.matchedCalendar && <span className="academy-cal-match">✓ Khớp Học Lịch</span>}
                        </td>
                        <td>
                          <input
                            type="number"
                            min={1}
                            max={10}
                            className="input font-mono academy-cell-num"
                            value={row.credits}
                            onChange={(e) =>
                              setImportPreview((prev) =>
                                prev ? prev.map((r, i) => (i === idx ? { ...r, credits: Number(e.target.value) || 3 } : r)) : null
                              )
                            }
                          />
                        </td>
                        {(["qt", "gk", "th", "da", "ck", "total10"] as const).map((field) => (
                          <td key={field}>
                            <input
                              type="number"
                              min={0}
                              max={10}
                              step={0.1}
                              placeholder="—"
                              className="input font-mono academy-cell-num"
                              value={row[field] ?? ""}
                              onChange={(e) => {
                                const v = e.target.value === "" ? null : clampScore10(Number(e.target.value));
                                setImportPreview((prev) =>
                                  prev ? prev.map((r, i) => (i === idx ? { ...r, [field]: v } : r)) : null
                                );
                              }}
                            />
                          </td>
                        ))}
                        <td>
                          <select
                            className="input academy-cell-select"
                            aria-label={`Miễn/Công nhận import ${row.courseCode}`}
                            value={getExemptionMode({ specialGrade: row.specialGrade, excludedFromGpa: row.excludedFromGpa })}
                            onChange={(e) => {
                              const mode = e.target.value as ExemptionUiMode;
                              setImportPreview((prev) =>
                                prev
                                  ? prev.map((r, i) =>
                                      i === idx
                                        ? {
                                            ...r,
                                            specialGrade: mode === "exempt_m" ? "M" : mode === "credit_bl" ? "BL" : null,
                                            excludedFromGpa: mode !== "gpa",
                                            total10: mode === "exempt_m" || mode === "credit_bl" ? null : r.total10,
                                          }
                                        : r
                                    )
                                  : null
                              );
                            }}
                          >
                            <option value="gpa">Tính GPA</option>
                            <option value="exempt_m">Miễn (M)</option>
                            <option value="credit_bl">Công nhận TC (BL)</option>
                            <option value="non_gpa">Không tính GPA</option>
                          </select>
                        </td>
                        <td>
                          <select
                            className="input academy-cell-select"
                            value={row.status}
                            onChange={(e) =>
                              setImportPreview((prev) =>
                                prev
                                  ? prev.map((r, i) =>
                                      i === idx ? { ...r, status: e.target.value as TranscriptImportRow["status"] } : r
                                    )
                                  : null
                              )
                            }
                          >
                            <option value="official">Chính thức</option>
                            <option value="projected">Dự kiến</option>
                            <option value="pending">Chưa có</option>
                          </select>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm icon-only-btn"
                            onClick={() =>
                              setImportPreview((prev) => (prev ? prev.filter((_, i) => i !== idx) : null))
                            }
                            aria-label="Bỏ dòng này"
                          >
                            <X size={13} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {importClassification && importClassification.conflictRows.length > 0 && (
                <div style={{ marginTop: "8px", padding: "8px 10px", borderRadius: "8px", background: "rgba(255,193,7,0.1)", fontSize: "0.78rem" }}>
                  <strong>Xung đột điểm (mặc định giữ điểm cũ — tích chọn nếu muốn ghi đè):</strong>
                  <div style={{ display: "grid", gap: "4px", marginTop: "4px" }}>
                    {importClassification.conflictRows.map((item) => {
                      const id = item.matchedExistingId ?? "";
                      const checked = overwriteConflictIds.includes(id);
                      return (
                        <label key={id} style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setOverwriteConflictIds((prev) =>
                                e.target.checked ? [...prev, id] : prev.filter((x) => x !== id)
                              )
                            }
                          />
                          <span>
                            <strong>{item.row.courseCode}</strong>: {item.reason}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
              <div className="smart-banner-actions">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={committingImport}
                  onClick={() => void handleCommitTranscriptPreview()}
                  id="btn-academy-confirm-import"
                >
                  <CheckCircle2 size={14} />
                  {committingImport ? "Đang lưu vào DB…" : `Đồng ý & Lưu ${importPreview.length} môn`}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={committingImport}
                  onClick={() => {
                    setImportPreview(null);
                    setOverwriteConflictIds([]);
                  }}
                >
                  Hủy
                </button>
              </div>
            </div>
          )}

          {/* Add Course Form */}
          {showAddForm && (
            <form
              className="academy-add-form"
              onSubmit={handleAddCourse}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.stopPropagation();
              }}
            >
              <input
                type="text"
                className="input"
                placeholder="Học kỳ (vd: HK1 2025-2026)"
                value={newSemester}
                onChange={(e) => setNewSemester(e.target.value)}
                required
              />
              <input
                type="text"
                className="input font-mono"
                placeholder="Mã môn (vd: IT001)"
                value={newCode}
                onChange={(e) => setNewCode(e.target.value)}
                required
                id="input-course-code"
              />
              <input
                type="text"
                className="input font-mono"
                placeholder="Mã lớp (vd: IT001.Q11)"
                value={newClassCode}
                onChange={(e) => setNewClassCode(e.target.value)}
              />
              <input
                type="text"
                className="input"
                placeholder="Tên môn học (vd: Nhập môn lập trình)"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                required
                id="input-course-name"
              />
              <input
                type="number"
                min={1}
                max={10}
                className="input font-mono"
                value={newCredits}
                onChange={(e) => setNewCredits(Number(e.target.value))}
                aria-label="Số tín chỉ"
                id="input-course-credits"
              />
              <label className="academy-check-inline">
                <input
                  type="checkbox"
                  checked={newExcluded}
                  onChange={(e) => setNewExcluded(e.target.checked)}
                />
                <span>Môn điều kiện (không tính GPA)</span>
              </label>
              <div className="academy-add-actions">
                <button type="submit" className="btn btn-primary btn-sm" id="btn-submit-new-course">
                  <Check size={14} />
                  Lưu môn
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setShowAddForm(false)}
                >
                  Đóng
                </button>
              </div>
            </form>
          )}

          {/* Course List / Excel Table */}
          {visibleCourses.length === 0 ? (
            <div className="academy-empty">
              <p>
                Chưa có môn học nào. Bấm <strong>Thêm môn học</strong>, <strong>Đồng bộ từ Học Lịch</strong> hoặc{" "}
                <strong>Nhập bảng điểm (Excel/PDF/Ảnh · Ctrl+V)</strong> để bắt đầu tính GPA UIT & tối ưu mục tiêu!
              </p>
            </div>
          ) : gradeViewMode === "excel" ? (
            <div className="academy-excel-wrap" id="academy-excel-table">
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem", marginBottom: "0.5rem", fontSize: "0.8rem" }}>
                <span className="academy-muted">
                  Gợi ý điểm ngay trong ô trống (không tự ghi vào điểm thật/dự kiến):
                </span>
                <div style={{ display: "inline-flex", gap: "0.35rem" }}>
                  {(
                    [
                      ["safe", "An toàn"],
                      ["balanced", "Cân bằng"],
                      ["breakthrough", "Bứt phá"],
                    ] as const
                  ).map(([pid, plabel]) => (
                    <button
                      key={pid}
                      type="button"
                      className={`academy-preset-chip ${activePlanId === pid ? "is-active" : ""}`}
                      onClick={() => setActivePlanId(pid)}
                    >
                      {plabel}
                    </button>
                  ))}
                </div>
              </div>
              <table className="academy-excel-table">
                <thead>
                  <tr>
                    <th>Mã môn</th>
                    <th>Tên môn</th>
                    <th>TC</th>
                    <th>QT</th>
                    <th>GK</th>
                    <th>TH</th>
                    <th>ĐA</th>
                    <th>CK</th>
                    <th>TK (10)</th>
                    <th>Chữ / 4</th>
                    <th>Miễn / Công nhận</th>
                    <th>Mục tiêu</th>
                    <th>Tự tin</th>
                    <th>Trạng thái</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {visibleCourses.map((c) => {
                    const ev = report.evaluatedById[c.id];
                    const activeProp = activeProposalByCourseId.get(c.id);
                    const rowClass =
                      c.status === "official"
                        ? "is-official-row"
                        : c.aiSuggested
                          ? "is-ai-row"
                          : "is-pending-row";
                    return (
                      <tr key={c.id} className={rowClass}>
                        <td>
                          <span className="exam-code-badge font-mono">{c.courseCode}</span>
                          {c.classCode && <div className="academy-sub-code font-mono">{c.classCode}</div>}
                        </td>
                        <td>
                          <div className="academy-excel-name">{c.name}</div>
                          <div className="academy-excel-meta">
                            <span>{c.semester}</span>
                            {c.assessmentType && c.assessmentType !== "unknown" && (
                              <span>{ASSESSMENT_TYPE_LABELS[c.assessmentType]}</span>
                            )}
                            {c.aiSuggested && <span className="academy-ai-tag">AI đề xuất</span>}
                            {c.excludedFromGpa && <span>Không tính GPA</span>}
                          </div>
                        </td>
                        <td>
                          <input
                            type="number"
                            min={1}
                            max={10}
                            disabled={c.locked}
                            className="input font-mono academy-cell-num"
                            value={c.credits}
                            onChange={(e) =>
                              updateCourse(c.id, (p) => ({
                                ...p,
                                credits: Math.max(1, Math.min(10, Math.round(Number(e.target.value) || 3))),
                              }))
                            }
                          />
                        </td>
                        {(["qt", "gk", "th", "da", "ck"] as Array<keyof CourseComponentScores>).map((k) => {
                          const weightPct = c.weights[k] ?? 0;
                          const hasScoreValue = c.scores[k] !== null && c.scores[k] !== undefined;
                          const courseCls = classifyUitCourse(c, user.preferences.academicKnowledge?.profile);
                          const compCls = courseCls.assessmentComponents.find((item) => item.key === k);
                          const classifiedNa =
                            Boolean(ev?.hasValidWeights && weightPct <= 0) ||
                            compCls?.applicability === "not_applicable";
                          // NEVER hide or erase a real score (including 0) even if classified N/A or weights unknown!
                          const isNotApplicable = classifiedNa && !hasScoreValue;
                          const hasNaScoreConflict = classifiedNa && hasScoreValue;
                          const isUnknownWeight = !ev?.hasValidWeights && !isNotApplicable;
                          const missingHint =
                            !isNotApplicable &&
                            !hasScoreValue &&
                            !c.locked &&
                            activeProp?.hasValidWeights
                              ? activeProp.missingComponents.find((m) => m.key === k)
                              : undefined;
                          const hintScore =
                            missingHint && missingHint.feasible && missingHint.neededScore !== null
                              ? missingHint.neededScore
                              : null;

                          if (isNotApplicable) {
                            return (
                              <td
                                key={k}
                                className="font-mono academy-muted"
                                style={{ textAlign: "center", fontSize: "0.75rem" }}
                                title={compCls?.reason || "Thành phần không áp dụng (N/A)"}
                              >
                                N/A
                              </td>
                            );
                          }

                          return (
                            <td key={k}>
                              <input
                                type="number"
                                min={0}
                                max={10}
                                step={0.5}
                                placeholder={
                                  hintScore !== null
                                    ? hintScore.toFixed(1)
                                    : isUnknownWeight
                                      ? "?"
                                      : "—"
                                }
                                disabled={c.locked}
                                title={
                                  hasNaScoreConflict
                                    ? `⚠ Xung đột: đã có điểm ${c.scores[k]} nhưng phân loại học phần là N/A — cần kiểm tra lại đề cương`
                                    : hintScore !== null
                                      ? `${k.toUpperCase()} (${weightPct}%) · ${activeProp?.isMissingCombination ? "Tổ hợp phương án" : "Cần đạt"}: ${hintScore.toFixed(1)}`
                                      : isUnknownWeight
                                        ? `${k.toUpperCase()} — Tỷ trọng chưa xác minh (?) · Điểm đã nhập vẫn được bảo toàn`
                                        : `${k.toUpperCase()} (${weightPct}%)`
                                }
                                className="input font-mono academy-cell-num"
                                value={c.scores[k] ?? ""}
                                onChange={(e) => {
                                  const v = e.target.value === "" ? null : clampScore10(Number(e.target.value));
                                  updateCourse(c.id, (p) => ({
                                    ...p,
                                    manualFinal10: null,
                                    aiSuggested: false,
                                    status: p.status === "pending" && v !== null ? "projected" : p.status,
                                    scores: { ...p.scores, [k]: v },
                                  }));
                                }}
                              />
                              {hintScore !== null && (
                                <div className="font-mono academy-muted" style={{ fontSize: "0.68rem", lineHeight: 1.15, marginTop: 2 }}>
                                  {activeProp?.isMissingCombination ? "Tổ hợp: " : "Cần: "}
                                  {hintScore.toFixed(1)}
                                </div>
                              )}
                            </td>
                          );
                        })}
                        <td>
                          <input
                            type="number"
                            min={0}
                            max={10}
                            step={0.1}
                            placeholder="—"
                            disabled={c.locked}
                            className={`input font-mono academy-cell-num ${c.aiSuggested ? "is-ai-cell" : ""}`}
                            value={ev?.score10 ?? ""}
                            onChange={(e) => {
                              const v = e.target.value === "" ? null : round1(clampScore10(Number(e.target.value)));
                              updateCourse(c.id, (p) => ({
                                ...p,
                                manualFinal10: v,
                                aiSuggested: false,
                                status: v === null ? "pending" : p.status === "pending" ? "projected" : p.status,
                              }));
                            }}
                          />
                        </td>
                        <td className="font-mono academy-grade-cell">
                          <strong>{c.specialGrade ?? ev?.letter ?? "—"}</strong>
                          <small>
                            {c.specialGrade
                              ? "Miễn"
                              : ev?.point4 !== null && ev?.point4 !== undefined
                                ? ev.point4.toFixed(1)
                                : ""}
                          </small>
                        </td>
                        <td>
                          <select
                            className="input academy-cell-select"
                            aria-label={`Miễn/Công nhận ${c.courseCode}`}
                            data-exemption-select={c.courseCode}
                            value={getExemptionMode(c)}
                            onChange={(e) => {
                              const mode = e.target.value as ExemptionUiMode;
                              updateCourse(c.id, (p) => applyExemptionModeToCourse(p, mode));
                            }}
                          >
                            <option value="gpa">Tính GPA</option>
                            <option value="exempt_m">Miễn (M)</option>
                            <option value="credit_bl">Công nhận TC (BL)</option>
                            <option value="non_gpa">Không tính GPA</option>
                          </select>
                        </td>
                        <td>
                          <input
                            type="number"
                            min={0}
                            max={10}
                            step={0.1}
                            placeholder="—"
                            className="input font-mono academy-cell-num"
                            value={c.targetScore10 ?? ""}
                            onChange={(e) => {
                              const v = e.target.value === "" ? null : round1(clampScore10(Number(e.target.value)));
                              updateCourse(c.id, (p) => ({ ...p, targetScore10: v }));
                            }}
                          />
                        </td>
                        <td>
                          <select
                            className="input academy-cell-select"
                            value={c.confidence ?? "medium"}
                            onChange={(e) =>
                              updateCourse(c.id, (p) => ({
                                ...p,
                                confidence: e.target.value as CourseConfidence,
                              }))
                            }
                          >
                            <option value="high">Cao</option>
                            <option value="medium">TB</option>
                            <option value="low">Thấp</option>
                          </select>
                        </td>
                        <td>
                          <select
                            className="input academy-cell-select"
                            value={c.status}
                            onChange={(e) => {
                              const st = e.target.value as UitCourseRecord["status"];
                              updateCourse(c.id, (p) => ({
                                ...p,
                                status: st,
                                locked: st === "official" ? true : p.locked,
                                aiSuggested: st === "official" ? false : p.aiSuggested,
                              }));
                            }}
                          >
                            <option value="official">Chính thức</option>
                            <option value="projected">Dự kiến</option>
                            <option value="pending">Chưa có</option>
                          </select>
                        </td>
                        <td>
                          <div className="academy-cell-actions">
                            <button
                              type="button"
                              className="icon-only-btn"
                              onClick={() => updateCourse(c.id, (p) => ({ ...p, locked: !p.locked }))}
                              title={c.locked ? "Mở khóa" : "Khóa điểm"}
                            >
                              {c.locked ? <Lock size={13} /> : <Unlock size={13} />}
                            </button>
                            <button
                              type="button"
                              className="icon-only-btn"
                              onClick={() => {
                                setGradeViewMode("cards");
                                setExpandedCourseId(c.id);
                              }}
                              title="Sửa trọng số %"
                            >
                              %
                            </button>
                            <button
                              type="button"
                              className="icon-only-btn"
                              onClick={() => handleDeleteCourse(c.id)}
                              title="Xóa môn"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="academy-course-list" id="academy-course-list">
              {visibleCourses.map((c) => {
                const ev = report.evaluatedById[c.id];
                const linkedExam = findLinkedExam(c);
                const isOpen = expandedCourseId === c.id;
                const sliderVal = ev?.score10 ?? 7.5;

                return (
                  <div
                    key={c.id}
                    className={`academy-course-card ${c.locked ? "is-locked" : ""} ${ev?.passed === false ? "is-failed" : ""}`}
                  >
                    <div className="academy-course-top">
                      <div className="academy-course-id">
                        <span className="exam-subject-icon" aria-hidden="true">
                          <SubjectBadgeIcon courseCode={c.courseCode} name={c.name} kind="exam" size={14} />
                        </span>
                        <span className="exam-code-badge font-mono">{c.courseCode}</span>
                        {c.classCode && (
                          <span className="exam-meta-chip font-mono">{c.classCode}</span>
                        )}
                        <strong className="academy-course-name">{c.name}</strong>
                        <span className="exam-meta-chip font-mono">{c.credits} TC</span>
                        <span className="exam-meta-chip">{c.semester}</span>
                        {c.excludedFromGpa && (
                          <span className="exam-meta-chip">Không tính GPA</span>
                        )}
                        {linkedExam && (
                          <span className="academy-exam-link-pill font-mono">
                            Thi: {linkedExam.daysLeft <= 0 ? "Hôm nay" : `Còn ${linkedExam.daysLeft} ngày`}
                          </span>
                        )}
                      </div>

                      <div className="academy-course-right">
                        <div className="academy-grade-pill font-mono">
                          <span>{ev?.score10 !== null && ev?.score10 !== undefined ? ev.score10.toFixed(1) : "—"}</span>
                          <strong>{c.specialGrade ?? ev?.letter ?? "—"}</strong>
                          <small>
                            {c.specialGrade
                              ? "Miễn"
                              : ev?.point4 !== null && ev?.point4 !== undefined
                                ? ev.point4.toFixed(1)
                                : ""}
                          </small>
                        </div>

                        <select
                          className="input academy-status-select"
                          aria-label={`Miễn/Công nhận thẻ ${c.courseCode}`}
                          value={getExemptionMode(c)}
                          onChange={(e) => {
                            const mode = e.target.value as ExemptionUiMode;
                            updateCourse(c.id, (prev) => applyExemptionModeToCourse(prev, mode));
                          }}
                        >
                          <option value="gpa">Tính GPA</option>
                          <option value="exempt_m">Miễn (M)</option>
                          <option value="credit_bl">Công nhận TC (BL)</option>
                          <option value="non_gpa">Không tính GPA</option>
                        </select>

                        <select
                          className="input academy-status-select"
                          value={c.status}
                          aria-label={`Trạng thái điểm ${c.courseCode}`}
                          onChange={(e) => {
                            const st = e.target.value as UitCourseRecord["status"];
                            updateCourse(c.id, (prev) => ({
                              ...prev,
                              status: st,
                              locked: st === "official" ? true : prev.locked,
                            }));
                          }}
                        >
                          <option value="official">Chính thức</option>
                          <option value="projected">Dự kiến</option>
                          <option value="pending">Chưa có</option>
                        </select>

                        <button
                          type="button"
                          className="btn btn-ghost btn-sm icon-only-btn"
                          onClick={() => updateCourse(c.id, (prev) => ({ ...prev, locked: !prev.locked }))}
                          title={c.locked ? "Mở khóa điểm" : "Khóa điểm đã biết"}
                          aria-label={c.locked ? "Mở khóa điểm" : "Khóa điểm"}
                        >
                          {c.locked ? <Lock size={14} /> : <Unlock size={14} />}
                        </button>

                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => setExpandedCourseId(isOpen ? null : c.id)}
                        >
                          {isOpen ? "Ẩn chi tiết" : "Điểm thành phần"}
                        </button>

                        <button
                          type="button"
                          className="btn btn-ghost btn-sm icon-only-btn"
                          onClick={() => handleDeleteCourse(c.id)}
                          title="Xóa môn học"
                          aria-label={`Xóa môn ${c.courseCode}`}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>

                    {/* Instant 0ms Live Projection Slider (no AI calls!) */}
                    {!c.locked && (
                      <div className="academy-slider-row">
                        <span className="academy-slider-label">Mô phỏng tổng kết (0–10):</span>
                        <input
                          type="range"
                          min={0}
                          max={10}
                          step={0.1}
                          value={sliderVal}
                          aria-label={`Thanh trượt điểm dự kiến ${c.courseCode}`}
                          onChange={(e) => {
                            const val = round1(Number(e.target.value));
                            updateCourse(c.id, (prev) => ({
                              ...prev,
                              status: "projected",
                              manualFinal10: val,
                            }));
                          }}
                        />
                        <span className="font-mono academy-slider-val">{sliderVal.toFixed(1)}</span>
                        {ev?.nextTier && (
                          <span className="academy-next-hint">
                            +{ev.nextTier.delta10.toFixed(1)} lên <strong>{ev.nextTier.letter}</strong>
                            {ev.nextTier.minFinalNeeded !== null
                              ? ` (CK ≥ ${ev.nextTier.minFinalNeeded.toFixed(1)})`
                              : ""}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Detailed 5-Component Scores & Weights Drawer */}
                    {isOpen && (
                      <div className="academy-components-drawer">
                        <div className="academy-comp-grid">
                          {(
                            [
                              ["qt", "Quá trình"],
                              ["gk", "Giữa kỳ"],
                              ["th", "Thực hành"],
                              ["da", "Đồ án"],
                              ["ck", "Cuối kỳ"],
                            ] as Array<[keyof CourseComponentScores, string]>
                          ).map(([key, label]) => (
                            <div className="academy-comp-cell" key={key}>
                              <label>
                                {label} ({c.weights[key]}%)
                              </label>
                              <div className="academy-comp-inputs">
                                <input
                                  type="number"
                                  min={0}
                                  max={10}
                                  step={0.1}
                                  placeholder="Điểm"
                                  className="input font-mono"
                                  disabled={c.locked}
                                  value={c.scores[key] ?? ""}
                                  onChange={(e) => {
                                    const raw = e.target.value;
                                    const num = raw === "" ? null : clampScore10(Number(raw));
                                    updateCourse(c.id, (prev) => ({
                                      ...prev,
                                      manualFinal10: null,
                                      status: prev.status === "pending" ? "projected" : prev.status,
                                      scores: { ...prev.scores, [key]: num },
                                    }));
                                  }}
                                />
                                <input
                                  type="number"
                                  min={0}
                                  max={100}
                                  step={5}
                                  title="Trọng số (%)"
                                  className="input font-mono academy-weight-in"
                                  value={c.weights[key]}
                                  onChange={(e) => {
                                    const wVal = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                                    updateCourse(c.id, (prev) => ({
                                      ...prev,
                                      weights: {
                                        ...prev.weights,
                                        [key as keyof CourseComponentWeights]: wVal,
                                      },
                                    }));
                                  }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem", alignItems: "center", margin: "0.5rem 0", fontSize: "0.8rem" }}>
                          <label style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem" }}>
                            <span>Hình thức đánh giá CK:</span>
                            <select
                              className="input academy-cell-select"
                              value={c.assessmentType ?? "unknown"}
                              onChange={(e) =>
                                updateCourse(c.id, (prev) => ({
                                  ...prev,
                                  assessmentType: e.target.value as CourseAssessmentType,
                                }))
                              }
                            >
                              {(Object.entries(ASSESSMENT_TYPE_LABELS) as Array<[CourseAssessmentType, string]>).map(
                                ([val, lbl]) => (
                                  <option key={val} value={val}>
                                    {lbl}
                                  </option>
                                )
                              )}
                            </select>
                          </label>
                          <label style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem" }}>
                            <span>Hạn nộp đồ án / báo cáo / vấn đáp (nếu có):</span>
                            <input
                              type="date"
                              className="input font-mono"
                              value={c.assessmentDeadline ?? ""}
                              onChange={(e) =>
                                updateCourse(c.id, (prev) => ({
                                  ...prev,
                                  assessmentDeadline: e.target.value || undefined,
                                }))
                              }
                            />
                          </label>
                        </div>
                        <div className="academy-comp-footer">
                          <span>
                            Tổng trọng số: <strong>{ev?.weightTotal ?? 0}%</strong>
                            {ev && !ev.hasValidWeights && ev.weightErrors.length > 0 ? ` (${ev.weightErrors[0]})` : ""} · Đóng góp đã biết K:{" "}
                            <strong>{ev?.knownWeightedSum.toFixed(2) ?? "0.00"}</strong> · Khoảng khả thi:{" "}
                            <strong>
                              [{ev?.minReachable10.toFixed(1) ?? "0.0"} – {ev?.maxReachable10.toFixed(1) ?? "10.0"}]
                            </strong>{" "}
                            · CK tối thiểu qua môn (bước 0.5):{" "}
                            <strong>
                              {ev?.minFinalForPass !== null && ev?.minFinalForPass !== undefined
                                ? ev.minFinalForPass.toFixed(1)
                                : "Không thể / Chưa đủ trọng số"}
                            </strong>
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 2: TỶ TRỌNG HỌC PHẦN ==================== */}
      {subTab === "weights" && (
        <CourseWeightsTab
          courses={courses}
          onUpdateCourse={updateCourse}
          onNotify={onNotify}
        />
      )}

      {/* ==================== TAB 3: GPA TARGET OPTIMIZER ==================== */}
      {subTab === "optimizer" && (
        <div className="academy-optimizer-pane" id="academy-optimizer-pane">
          <div className={`smart-cal-banner ${optimizer.feasible ? "is-success" : "is-error"}`}>
            <div className="smart-banner-head">
              {optimizer.feasible ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
              <strong>{optimizer.reason}</strong>
            </div>
            <div className="smart-banner-actions">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => void handleAskAiStrategy()}
                disabled={aiStrategyBusy || courses.length === 0}
                id="btn-quansu-recommend"
              >
                <Sparkles size={14} />
                {aiStrategyBusy ? "Quân Sư đang phân tích..." : "Quân Sư đề xuất"}
              </button>
              {undoStack.length > 0 && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={handleUndoPlan}>
                  <RotateCcw size={14} /> Hoàn tác phương án
                </button>
              )}
            </div>
          </div>

          {aiStrategyCache && (
            <div className="academy-ai-strategy-box">
              <div className="academy-ai-strategy-head">
                <strong>
                  <Bot size={14} /> Phân tích từ Thiên Đạo Quân Sư (
                  {aiStrategyCache.usedAi ? "Gemini AI" : "Thuật toán UIT nội bộ"})
                </strong>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm icon-only-btn"
                  onClick={() => setAiStrategyCache(null)}
                  aria-label="Đóng phân tích"
                >
                  <X size={13} />
                </button>
              </div>
              <pre className="academy-ai-strategy-text">{aiStrategyCache.text}</pre>
            </div>
          )}

          {(optimizer.highImpactCourses.length > 0 || optimizer.nearThresholdCourses.length > 0) && (
            <div className="academy-insights-grid">
              <div className="academy-insight-box">
                <h4>Môn ảnh hưởng lớn nhất đến GPA</h4>
                {optimizer.highImpactCourses.length === 0 ? (
                  <p className="academy-muted">Không còn môn nào chưa đạt mức tối đa.</p>
                ) : (
                  <ul>
                    {optimizer.highImpactCourses.map((h) => (
                      <li key={h.courseId}>
                        <span className="exam-code-badge font-mono">{h.courseCode}</span>{" "}
                        <strong>{h.name}</strong> ({h.credits} TC) · Tối đa{" "}
                        <strong className="font-mono">+{h.potentialGpaGain.toFixed(2)} GPA</strong>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="academy-insight-box">
                <h4>Môn gần ngưỡng điểm chữ tiếp theo (≤ 0.5)</h4>
                {optimizer.nearThresholdCourses.length === 0 ? (
                  <p className="academy-muted">Chưa có môn nào đang sát ngưỡng nâng bậc.</p>
                ) : (
                  <ul>
                    {optimizer.nearThresholdCourses.map((n) => (
                      <li key={n.courseId}>
                        <span className="exam-code-badge font-mono">{n.courseCode}</span>{" "}
                        <strong>{n.name}</strong>: đang {n.currentScore10.toFixed(1)} → thiếu{" "}
                        <strong className="font-mono">+{n.delta10.toFixed(1)}</strong> lên{" "}
                        <strong>{n.nextLetter}</strong>
                        {n.minFinalNeeded !== null ? ` (CK ≥ ${n.minFinalNeeded.toFixed(1)})` : ""}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          {optimizer.plans.length > 0 ? (
            <div className="academy-plans-grid">
              {optimizer.plans.map((plan) => (
                <div className={`academy-plan-card is-${plan.id}`} key={plan.id}>
                  <div className="academy-plan-head">
                    <div>
                      <h4>{plan.title}</h4>
                      <p>{plan.subtitle}</p>
                    </div>
                    <div className="academy-plan-gpa font-mono">
                      <strong>{fmtGpa(plan.achievedGpa4)}</strong>
                      <small>
                        Thô: {fmtGpa(plan.achievedRawGpa4, 4)} · {plan.meetsTarget ? "Đạt mục tiêu" : "Tối đa khả thi"} · Dự phòng{" "}
                        {plan.bufferToTarget >= 0 ? `+${plan.bufferToTarget.toFixed(2)}` : plan.bufferToTarget.toFixed(2)} · {plan.creditsPassed} TC đạt
                      </small>
                    </div>
                  </div>

                  <div className="academy-plan-table">
                    {plan.proposals.map((p) => (
                      <div className="academy-plan-row-wrap" key={p.courseId}>
                        <div className="academy-plan-row">
                          <span className="exam-code-badge font-mono">{p.courseCode}</span>
                          <span className="academy-plan-cname">
                            {p.name} ({p.credits} TC)
                          </span>
                          <span className="font-mono">
                            <strong>{p.targetScore10.toFixed(1)}</strong> ({p.targetLetter})
                          </span>
                          <span className={`academy-diff-pill is-${p.difficulty === "Dễ" ? "easy" : p.difficulty === "Khó" || p.difficulty === "Rất khó" ? "hard" : "med"}`}>
                            {p.difficulty}
                          </span>
                        </div>
                        <div className="academy-plan-subrow">
                          {p.hasValidWeights && p.missingComponents.length > 0 ? (
                            <span className="font-mono">
                              {p.isMissingCombination ? "Tổ hợp bước 0.5 khả thi: " : "Cần ở ô trống (bước 0.5): "}
                              {p.missingComponents
                                .map((m) => `${m.key.toUpperCase()} = ${m.neededScore !== null ? m.neededScore.toFixed(1) : "Bất khả thi"}`)
                                .join(" · ")}
                              {p.isMissingCombination && p.requiredMissingAvgRaw !== null
                                ? ` (TB phần thiếu thô: ${p.requiredMissingAvgRaw.toFixed(2)})`
                                : ""}
                            </span>
                          ) : !p.hasValidWeights ? (
                            <span className="academy-warn-txt">
                              Thiếu trọng số chuẩn 100% — chỉ mô phỏng điểm tổng kết, không bịa điểm CK
                            </span>
                          ) : (
                            <span className="font-mono">
                              {p.requiredFinalScore !== null
                                ? p.feasibleFinal
                                  ? `CK ≥ ${p.requiredFinalScore.toFixed(1)}`
                                  : "CK > 10"
                                : "Đã đủ thành phần"}
                            </span>
                          )}
                          <span className="academy-muted"> · {p.rationale}</span>
                        </div>
                      </div>
                    ))}
                  </div>

                  {plan.assumptions.length > 0 && (
                    <div className="academy-muted" style={{ fontSize: "0.75rem", marginBottom: "0.5rem" }}>
                      Giả định: {plan.assumptions.join(" · ")}
                    </div>
                  )}

                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => handleApplyPlan(plan.proposals, `Phương án ${plan.title}`)}
                    id={`btn-apply-plan-${plan.id}`}
                  >
                    <Check size={14} />
                    Áp dụng phương án {plan.title}
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="academy-empty">
              <p>Thêm ít nhất 1 môn chưa khóa để bộ tối ưu sinh 3 phương án An toàn / Cân bằng / Bứt phá.</p>
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 4: STUDY PLANNER ==================== */}
      {subTab === "planner" && (
        <StudyPlannerTab
          userId={user.id}
          courses={courses}
          examDeadlines={user.preferences.examDeadlines ?? []}
          profile={studyProfile}
          onSaveProfile={persistStudyProfile}
          onStartPomodoro={(subjectCode, plannedMinutes, goalText) => {
            if (onStartPomodoro) {
              onStartPomodoro(subjectCode, plannedMinutes, goalText);
            } else {
              onNotify(`Đã chọn môn ${subjectCode} (${plannedMinutes} phút). Mở Tĩnh Tâm Đàn để bắt đầu!`);
            }
          }}
          onNotify={onNotify}
        />
      )}

      {/* ==================== TAB 4: AI QUÂN SƯ ==================== */}
      {subTab === "advisor" && (
        <AiAdvisorChat
          userId={user.id}
          courses={courses}
          targetGpa4={targetGpa4}
          scope={scope}
          onApplyPlan={handleApplyPlan}
          onApplyStudyPlan={(sessions: StudySessionSlot[], mode: StudyMode, freeHoursPerDay: number, title: string) => {
            persistStudyProfile({
              ...studyProfile,
              mode,
              freeHoursPerDay,
              sessions,
              updatedAt: new Date().toISOString(),
            });
            onNotify(`Đã áp dụng "${title}" (${sessions.length} buổi) vào Thời khóa biểu tự học.`);
          }}
          initialHistory={user.preferences.advisorChatHistory as AdvisorMessage[] | undefined}
          onSaveHistory={(hist) => {
            void onUpdatePreferences({ advisorChatHistory: hist });
          }}
        />
      )}
    </section>
  );
});
