"use client";

import { RecognitionFields } from "./RecognitionFields";
import { revisionOf, validProfile } from "@/lib/gpaPersistence";
import { detectUitSectionKind, reconcileImportBatchRows } from "@/lib/syllabusParser";
import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { getVietnamDateKey, type ExamDeadlineItem } from "@/lib/realms";
import type { UserProfile } from "@/lib/types";
import {
  applySafeMergeImport,
  ASSESSMENT_TYPE_LABELS,
  clampScore10,
  classifySafeMergeImportBatch,
  computeFullGpaReport, computeCreditDashboard, coursesInScope,
  findDuplicateCourseGroups,
  mergeDuplicateCourseGroups,
  normalizeSemesterLabel,
  optimizeGpaTarget, verifyAiProposedPlan,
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
  validateStudySchedule, vietnamMinutes, getVietnamWeekDates,
  DEFAULT_STUDY_PLANNER_PROFILE,
  type StudyMode,
  type StudyPlannerProfile,
  type StudySessionSlot,
} from "@/lib/studyPlannerEngine";
import type { TranscriptImportRow } from "@/app/api/gpa/import/route";
import {
  AlertTriangle,
  BarChart3,
  Bot,
  Calculator,
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  FileUp,
  GraduationCap,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Table2,
  Target,
  Trash2,
  Unlock,
  X,
} from "lucide-react";
import dynamic from "next/dynamic";
import { SubjectBadgeIcon } from "./SubjectBadgeIcon";
import type { AdvisorMessage } from "./AiAdvisorChat";
const AiAdvisorChat = dynamic(() => import("./AiAdvisorChat").then((m) => m.AiAdvisorChat), {
  ssr: false,
  loading: () => <div className="academy-muted">Đang mở Thiên Đạo Quân Sư…</div>,
});
const StudyPlannerTab = dynamic(() => import("./StudyPlannerTab").then((m) => m.StudyPlannerTab), {
  ssr: false,
  loading: () => <div className="academy-muted">Đang mở Lập lịch ôn thi…</div>,
});
const CourseWeightsTab = dynamic(() => import("./CourseWeightsTab").then((m) => m.CourseWeightsTab), {
  ssr: false,
  loading: () => <div className="academy-muted">Đang mở Cấu hình tỷ trọng…</div>,
});
const AcademyAnalyticsTab = dynamic(() => import("./AcademyAnalyticsTab").then((m) => m.AcademyAnalyticsTab), {
  ssr: false,
  loading: () => <div className="academy-muted">Đang mở Phân tích &amp; Mô phỏng…</div>,
});
import { UitKnowledgeDashboard } from "./UitKnowledgeDashboard";
import { AcademyStudyFootprint } from "./AcademyStudyFootprint";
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
  return { ...prev, specialGrade: mode === "exempt_m" ? "M" : mode === "credit_bl" ? "BL" : null,
    excludedFromGpa: mode !== "gpa" };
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
  const [saveState, setSaveState] = useState<"idle" | "dirty" | "saving" | "saved" | "error" | "commitError" | "retry">("idle");
  const [saveError, setSaveError] = useState("");
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(initialProfile.updatedAt ?? null);
  const revision = useRef(revisionOf(user.preferences.gpaProfile));
  const pending = useRef<UitGpaProfile | null>(null);
  const queue = useRef(Promise.resolve());
  const [scope, changeScope] = useState<GpaScopeType>(initialProfile.scope ?? "dtbc");
  const cacheKey = "academy-draft-v3:" + user.id;
  const [recovery, setRecovery] = useState<UitGpaProfile | null>(null);
  const [subTab, setSubTab] = useState<"grades" | "weights" | "optimizer" | "analytics" | "planner" | "advisor">("planner");
  const [activePlanId, setActivePlanId] = useState<"safe" | "balanced" | "breakthrough">("balanced");
  const [gradeViewMode, changeView] = useState<"excel" | "cards">(initialProfile.gradeViewMode ?? "excel");
  const [expandedCourseId, setExpandedCourseId] = useState<string | null>(null);
  const [showUitScale, setShowUitScale] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "official" | "projected" | "pending" | "failed" | "exempt" | "dual">("all");
  const [sortBy, setSortBy] = useState<"default" | "score_desc" | "score_asc" | "credits_desc" | "name_asc">("default");
  const [planScoreOverrides, setPlanScoreOverrides] = useState<Record<string, Record<string, number>>>({});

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
  const [recognition, setRecognition] = useState<Parameters<typeof RecognitionFields>[0]["course"]>({courseCode:"",credits:0,locked:false});
  const [newExcluded, setNewExcluded] = useState(false);

  // SAFE MERGE keeps the original queue until the server acknowledges the transaction.
  const commitGuard = useRef(false);
  const analysisGuard = useRef(false);
  const previewUrls = useRef(new Set<string>());
  React.useEffect(() => {
    const urls = previewUrls.current;
    return () => { for (const url of urls) URL.revokeObjectURL(url); };
  }, []);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [queuedImportFiles, setQueuedImportFiles] = useState<Array<{ id: string; file: File; previewUrl?: string }>>([]);
  const [importConsentFiles, setImportConsentFiles] = useState<File[] | null>(null);
  const [importConsentNotice, setImportConsentNotice] = useState<string | null>(null);
  const [importPreview, setImportPreview] = useState<TranscriptImportRow[] | null>(null);
  const [importImageCount, setImportImageCount] = useState<number>(0);
  const [committingImport, setCommittingImport] = useState(false);
  const [overwriteConflictIds, setOverwriteConflictIds] = useState<string[]>([]);
  const [isDraggingImport, setIsDraggingImport] = useState(false);
  const [bulkImportSemester, setBulkImportSemester] = useState<string>("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const confirmedProfile = user.preferences.academicKnowledge?.profile;
  const defaultAcademicSemester = confirmedProfile?.userConfirmed
    ? normalizeSemesterLabel(confirmedProfile.semester) : "";

  React.useEffect(() => {
    try {
      const draft = JSON.parse(sessionStorage.getItem(cacheKey) || "null");
      if (!draft) return;
      if (draft.expires < Date.now() || draft.profile?.revision === revision.current) {
        sessionStorage.removeItem(cacheKey);
      } else if (validProfile(draft.profile)) {
        setRecovery(draft.profile);
        if (draft.base !== revision.current) setSaveError("Xung đột với bản nháp. Hãy đối chiếu trước khi khôi phục.");
      }
    } catch { setSaveError("Không đọc được bản nháp trên trình duyệt."); }
  }, [cacheKey]);

  React.useEffect(() => {
    const server = user.preferences.gpaProfile;
    if (!server || revisionOf(server) === revision.current || pending.current || recovery) return;
    revision.current = revisionOf(server);
    setCourses(server.courses);
    setTargetGpa4(server.targetGpa4);
    setNewSemester(server.activeSemester);
    changeScope(server.scope ?? "dtbc");
    changeView(server.gradeViewMode ?? "excel");
    setLastSavedAt(server.updatedAt ?? null);
    setUndoStack([]);
  }, [user.preferences.gpaProfile, recovery]);

  const enqueue = useCallback((profile: UitGpaProfile, immediate: boolean, retry = false) => {
    pending.current = profile;
    setSaveError("");
    setSaveState(retry ? "retry" : immediate ? "saving" : "dirty");
    const remember = () => {
      try {
        sessionStorage.setItem(cacheKey, JSON.stringify({
          expires: Date.now() + 86400000, base: revision.current, profile,
        }));
      } catch { setSaveError("Trình duyệt không cho lưu bản nháp."); }
    };
    remember();
    const run = async () => {
      if (pending.current !== profile) return false;
      if (!retry) setSaveState("saving");
      remember();
      try {
        await onUpdatePreferences({ gpaProfile: profile, baseRevision: revision.current }, true);
        revision.current = revisionOf(profile);
        if (pending.current === profile) {
          pending.current = null;
          setLastSavedAt(profile.updatedAt ?? null);
          setSaveState("saved");
          try {
            if (JSON.parse(sessionStorage.getItem(cacheKey) || "null")?.profile?.revision === profile.revision) {
              sessionStorage.removeItem(cacheKey);
            }
          } catch { setSaveError("Không dọn được bản nháp đã lưu."); }
        }
        return true;
      } catch (error) {
        if (pending.current === profile) {
          setSaveState("error");
          setSaveError(error instanceof Error ? error.message : "Lỗi kết nối.");
        }
        return false;
      }
    };
    const delay = immediate ? Promise.resolve() : new Promise<void>(resolve => setTimeout(resolve, 275));
    const task = queue.current.then(() => delay).then(run);
    queue.current = task.then(() => undefined);
    return task;
  }, [cacheKey, onUpdatePreferences]);

  // A preview is never an autosave draft. Drain older edits first. On failure,
  // only the explicit confirmation action may resubmit these imported grades.
  const commitPreview = useCallback((profile: UitGpaProfile) => {
    const submit = async () => {
      if (pending.current) {
        setSaveError("Hãy lưu các chỉnh sửa trước khi xác nhận bảng điểm.");
        return false;
      }
      setSaveState("saving");
      setSaveError("");
      try {
        await onUpdatePreferences({ gpaProfile: profile, baseRevision: revision.current }, true);
        revision.current = revisionOf(profile);
        setLastSavedAt(profile.updatedAt ?? null);
        setSaveState("saved");
        return true;
      } catch (error) {
        setSaveState("commitError");
        setSaveError(error instanceof Error ? error.message : "Lỗi kết nối.");
        return false;
      }
    };
    const task = queue.current.then(submit);
    queue.current = task.then(() => undefined);
    return task;
  }, [onUpdatePreferences]);

  const persistProfile = useCallback(
    (nextCourses: UitCourseRecord[], nextTarget: number, nextSemester?: string, immediate = false,
      options?: Pick<UitGpaProfile, "scope" | "gradeViewMode">): Promise<boolean> =>
      (immediate ? commitPreview : enqueue)({
        targetGpa4: nextTarget,
        activeSemester: nextSemester ?? newSemester,
        courses: nextCourses,
        scope, gradeViewMode, ...options,
        revision: crypto.randomUUID(),
        updatedAt: new Date().toISOString(),
      }, immediate),
    [enqueue, commitPreview, newSemester, scope, gradeViewMode]
  );

  function setScope(next: GpaScopeType) {
    changeScope(next);
    void persistProfile(courses, targetGpa4, undefined, false, { scope: next });
  }
  function setGradeViewMode(value: React.SetStateAction<"excel" | "cards">) {
    const next = typeof value === "function" ? value(gradeViewMode) : value;
    changeView(next);
    void persistProfile(courses, targetGpa4, undefined, false, { gradeViewMode: next });
  }

  const persistStudyProfile = useCallback(
    (next: StudyPlannerProfile) => {
      setStudyProfile(next);
      // Keep an append-only notebook snapshot so regenerating or editing the planner
      // never erases the study tasks that were previously scheduled.
      const weekDates = getVietnamWeekDates(getVietnamDateKey());
      const existing = user.preferences.studyPlannerNotebook ?? [];
      const notebook = new Map(existing.map((entry) => [entry.id, entry] as const));
      for (const session of next.sessions) {
        const date = session.date || weekDates[session.dayOfWeek];
        if (!date) continue;
        const id = `${date}:${session.id}`;
        if (notebook.has(id)) continue;
        notebook.set(id, {
          id,
          date,
          startTime: session.startTime,
          endTime: session.endTime,
          durationMinutes: session.durationMinutes,
          courseCode: session.courseCode,
          courseName: session.courseName,
          goal: session.goal,
          focusType: session.focusType,
          savedAt: new Date().toISOString(),
        });
      }
      void onUpdatePreferences({
        studyPlannerProfile: next,
        studyPlannerNotebook: Array.from(notebook.values()).slice(-2000),
      }, true).catch(() => onNotify("Chưa lưu được lịch và sổ tay học tập. Hãy thử lại."));
    },
    [onUpdatePreferences,onNotify,user.preferences.studyPlannerNotebook]
  );

  const notebookSeeded = useRef(false);
  useEffect(() => {
    if (notebookSeeded.current) return;
    notebookSeeded.current = true;
    if (studyProfile.sessions.length > 0 && !(user.preferences.studyPlannerNotebook?.length)) {
      persistStudyProfile(studyProfile);
    }
  }, [studyProfile, user.preferences.studyPlannerNotebook, persistStudyProfile]);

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

  const deferredCourses = useDeferredValue(courses);
  const deferredTargetGpa4 = useDeferredValue(targetGpa4);
  const report = useMemo(() => computeFullGpaReport(courses), [courses]);
  const optimizer = useMemo(
    () => optimizeGpaTarget({ courses: deferredCourses, targetGpa4: deferredTargetGpa4, scope, examDaysByCourseKey }),
    [deferredCourses, deferredTargetGpa4, scope, examDaysByCourseKey]
  );
  const strategyReport = useMemo(
    () =>
      buildMultiCourseStrategyReport({
        courses: deferredCourses,
        targetGpa4: deferredTargetGpa4,
        scope,
        examDaysByCourseKey,
        examDateByCourseKey,
      }),
    [deferredCourses, deferredTargetGpa4, scope, examDaysByCourseKey, examDateByCourseKey]
  );
  const activeStrategy = strategyReport.strategies[activePlanId];

  const visibleCourses = useMemo(()=>coursesInScope(courses, scope), [courses,scope]);
  const credits = useMemo(()=>computeCreditDashboard(courses,scope),[courses,scope]);

  const filteredVisibleCourses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = visibleCourses.filter((c) => {
      if (q) {
        const hay = `${c.courseCode} ${c.classCode ?? ""} ${c.name} ${c.semester}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (statusFilter === "all") return true;
      const ev = report.evaluatedById[c.id];
      if (statusFilter === "official") return c.status === "official";
      if (statusFilter === "projected") return c.status === "projected";
      if (statusFilter === "pending") return c.status === "pending" || ev?.score10 === null;
      if (statusFilter === "failed") return ev?.passed === false;
      if (statusFilter === "exempt") return Boolean(c.specialGrade || c.excludedFromGpa);
      if (statusFilter === "dual") return detectUitSectionKind(c, courses) !== null;
      return true;
    });
    if (sortBy !== "default") {
      list = [...list].sort((a, b) => {
        if (sortBy === "name_asc") return a.name.localeCompare(b.name, "vi");
        if (sortBy === "credits_desc") return b.credits - a.credits;
        const sa = report.evaluatedById[a.id]?.score10 ?? -1;
        const sb = report.evaluatedById[b.id]?.score10 ?? -1;
        if (sortBy === "score_desc") return sb - sa;
        if (sortBy === "score_asc") return (sa < 0 ? 99 : sa) - (sb < 0 ? 99 : sb);
        return 0;
      });
    }
    return list;
  }, [visibleCourses, searchQuery, statusFilter, sortBy, report.evaluatedById, courses]);

  function handleDuplicateCourse(c: UitCourseRecord) {
    const copy: UitCourseRecord = {
      ...c,
      id: makeId("dup"),
      classCode: c.classCode ? `${c.classCode}.copy` : undefined,
      locked: false,
      status: "projected",
      aiSuggested: false,
      scores: { ...c.scores },
      weights: { ...c.weights },
      customComponents: c.customComponents?.map((item) => ({ ...item, id: `${item.id}_${Date.now()}` })),
    };
    const next = [...courses, copy];
    setCourses(next);
    void persistProfile(next, targetGpa4);
    onNotify(`Đã nhân bản môn ${c.courseCode} thành bản ghi riêng (chưa khóa).`);
  }

  function handleScoreCellKeyDown(e: React.KeyboardEvent<HTMLInputElement>, rowIdx: number, colKey: string) {
    if (e.key === "Enter" || e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const delta = e.key === "ArrowUp" ? -1 : 1;
      const targetRow = rowIdx + delta;
      const nextInput = document.querySelector<HTMLInputElement>(
        `input[data-score-row="${targetRow}"][data-score-col="${colKey}"]`
      );
      if (nextInput && !nextInput.disabled) {
        nextInput.focus();
        nextInput.select();
      }
    }
  }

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
    const next = courses.map(c=>{
      if(c.id!==id) return c;
      const edited = updater(c);
      if((edited.recognizedCredits??0)>edited.credits) {
        onNotify("Hãy chỉnh số tín chỉ công nhận trước khi giảm tín chỉ của môn.");
        return c;
      }
      if(edited.customComponents && c.scores!==edited.scores) {
        edited.customComponents = edited.customComponents.map(item=>{
          const key = item.id as keyof CourseComponentScores;
          return Object.hasOwn(edited.scores,key) && c.scores[key]!==edited.scores[key] ? {...item,score:edited.scores[key]} : item;
        });
      }
      return edited;
    });
    setCourses(next);
    void persistProfile(next, targetGpa4);
  }

  function extraFields(c: UitCourseRecord) {
    return c.customComponents?.filter(item=>!Object.hasOwn(c.scores,item.id)).map(item=>{
      const hint = activeProposalByCourseId.get(c.id)?.missingComponents.find(m=>m.key===item.id && m.feasible);
      return <label key={item.id} style={{display:"block"}}>{item.name} ({item.weight}%)
        <input type="number" className="input" min={0} max={10} step={0.5} disabled={c.locked || !!item.subItems?.length}
          placeholder={hint?.neededScore?.toString() ?? "—"} value={item.score ?? ""}
          onChange={e=>{
            const score = e.target.value==="" ? null : clampScore10(Number(e.target.value));
            updateCourse(c.id,prev=>({...prev,customComponents:prev.customComponents?.map(it=>it.id===item.id?{...it,score}:it)}));
          }}/></label>
    });
  }

  function handleAddCourse(e: React.FormEvent) {
    e.preventDefault();
    const code = newCode.trim().toUpperCase();
    const name = newName.trim();
    if (!code || !name) return;
    const sem = newSemester.trim() || defaultAcademicSemester;
    if (!sem || !Number.isInteger(Number(newCredits))) return onNotify("Cần học kỳ và số tín chỉ hợp lệ.");
    if (courses.some(c=>normalizeCode(c.courseCode)===normalizeCode(code) &&
        normalizeCode(c.classCode)===normalizeCode(newClassCode) && normalizeSemesterLabel(c.semester,defaultAcademicSemester)===normalizeSemesterLabel(sem,defaultAcademicSemester))) {
      onNotify("Môn và lớp đã có trong học kỳ này. Hãy sửa dòng hiện có.");
      return;
    }
    if((recognition.recognizedCredits??0)>newCredits) return onNotify("Số tín chỉ công nhận vượt quá tín chỉ học phần.");
    const entry: UitCourseRecord = {
      ...recognition,
      id: makeId("crs"),
      semester: normalizeSemesterLabel(sem,defaultAcademicSemester)||sem,
      courseCode: code.slice(0, 24),
      classCode: newClassCode.trim().toUpperCase().slice(0, 40) || undefined,
      name: name.slice(0, 120),
      credits: Math.max(0, Math.min(12, Math.round(Number(newCredits)))),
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
    setRecognition({courseCode:"",credits:0,locked:false});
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
      courses.filter(c=>normalizeSemesterLabel(c.semester,defaultAcademicSemester)===normalizeSemesterLabel(newSemester,defaultAcademicSemester)).flatMap((c) => [normalizeCode(c.classCode), normalizeCode(c.courseCode)].filter(Boolean))
    );
    const added: UitCourseRecord[] = [];
    for (const ex of deadlines) {
      if (ex.kind === "event") continue;
      const clsKey = normalizeCode(ex.classCode);
      const codeKey = normalizeCode(ex.courseCode);
      if (clsKey ? existingKeys.has(clsKey) : (codeKey && existingKeys.has(codeKey))) continue;
      const courseCode = (ex.courseCode || ex.classCode || ex.name.slice(0, 10)).trim().toUpperCase().slice(0, 24);
      if (!courseCode) continue;
      existingKeys.add(normalizeCode(courseCode));
      if (clsKey) existingKeys.add(clsKey);
      added.push({
        id: makeId("cal"),
        semester: newSemester.trim() || "HK hiện tại",
        courseCode,
        classCode: ex.classCode?.trim().toUpperCase() || undefined,
        name: ex.name.trim().slice(0, 120),
        credits: 0,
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
    if(!window.confirm("Thêm các lớp vào "+newSemester+" với 0 TC chờ bạn xác nhận?\n"+added.map(c=>c.classCode||c.courseCode).join(", "))) return;
    const next = [...courses, ...added];
    setCourses(next);
    persistProfile(next, targetGpa4);
    onNotify(`Đã đồng bộ ${added.length} môn từ Thiên Đạo Học Lịch (hãy xác nhận số tín chỉ trước khi tính GPA).`);
  }

  function handleDeleteCourse(id: string) {
    if (!window.confirm("Xóa học phần và các điểm đã lưu của dòng này?")) return;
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
      const knownPlan = optimizer.plans.find(plan=>plan.meetsTarget && plan.proposals.length===proposals.length &&
        plan.proposals.every(p=>proposals.some(q=>q.courseId===p.courseId && q.targetScore10===p.targetScore10)));
      const checked = knownPlan ? null : verifyAiProposedPlan({courses, scope, proposed:proposals});
      const verified = knownPlan ?? (checked && checked.validProposals.length===proposals.length &&
        checked.verifiedRawGpa4!=null && checked.verifiedRawGpa4>=targetGpa4 ? {proposals:checked.validProposals} : null);
      if (!verified) return onNotify("Phương án chưa đạt mục tiêu hoặc dữ liệu đã thay đổi. Hãy tính lại.");
      const byId = new Map(verified.proposals.map(p=>[p.courseId,p]));
      const changes = courses.filter(c=>byId.has(c.id) && !c.locked && c.status!=="official");
      const appliedCount = changes.length;
      if (!appliedCount) return onNotify("Không có môn chưa khóa nào để áp dụng.");
      if (!window.confirm(["Chỉ thay đổi mục tiêu, giữ nguyên điểm đã nhập.",...changes.map(c=>
        (c.classCode||c.courseCode)+" → "+byId.get(c.id)?.targetScore10)].join("\n"))) return;
      setUndoStack(prev=>[...prev.slice(-9),courses]);
      const next = courses.map(c=>changes.includes(c) ? {...c, targetScore10:byId.get(c.id)?.targetScore10, proposedPlanLabel:planTitle} : c);
      setCourses(next);
      persistProfile(next, targetGpa4);
      onNotify(`Đã áp dụng "${planTitle}" cho ${appliedCount} môn dự kiến (giữ nguyên môn đã khóa).`);
    },
    [courses, persistProfile, targetGpa4, onNotify, optimizer.plans, scope]
  );

  function handleUndoPlan() {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    const restored = courses.map(c=>{
      const before = prev.find(item=>item.id===c.id);
      return !before || c.locked || c.status==="official" ? c : {...c,targetScore10:before.targetScore10,proposedPlanLabel:before.proposedPlanLabel};
    });
    setCourses(restored);
    persistProfile(restored, targetGpa4);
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
    if (importPreview || importing || importConsentFiles) {
      setImportError("Hãy hoàn tất hoặc hủy lần phân tích hiện tại trước khi thêm tệp.");
      return;
    }
    if (queuedImportFiles.length + incoming.length > 10) {
      setImportError("Tối đa 10 tệp mỗi lần. Chưa thêm các tệp vừa chọn.");
      return;
    }
    setImportError(null);
    const additions = incoming.map(file => {
      const previewUrl = /^image\/(png|jpeg|webp)$/.test(file.type) ? URL.createObjectURL(file) : undefined;
      if (previewUrl) previewUrls.current.add(previewUrl);
      return { id: makeId("img"), file, previewUrl };
    });
    setQueuedImportFiles(prev => [...prev, ...additions]);
  }

  function releasePreviews() {
    for (const url of previewUrls.current) URL.revokeObjectURL(url);
    previewUrls.current.clear();
    setQueuedImportFiles([]);
  }

  async function runTranscriptImportBatch(files: File[], allowAi: boolean) {
    if (files.length === 0 || analysisGuard.current || importPreview) return;
    analysisGuard.current = true;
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
      if (data.status === "preview" && Array.isArray(data.courses) && data.courses.length > 0) {
        setOverwriteConflictIds([]);
        const reconciled = reconcileImportBatchRows(
          data.courses as TranscriptImportRow[],
          courses,
          defaultAcademicSemester || newSemester || "HK1 2026-2027"
        );
        setBulkImportSemester(reconciled.inferredSemester);
        setImportPreview(reconciled.rows);
        setImportImageCount(Number(data.imageCount) || files.length);
        if (reconciled.mergedPairsCount > 0 || reconciled.alignedWithExistingCount > 0) {
          onNotify(
            `Đã tự động khớp ${reconciled.mergedPairsCount + reconciled.alignedWithExistingCount} môn giữa TKB và Bảng điểm (giữ tách riêng LT/TH).`
          );
        }
      } else setImportError("Không có dòng học phần hợp lệ. Hãy kiểm tra tệp.");
    } catch {
      setImportError("Lỗi kết nối khi đọc tệp bảng điểm.");
    } finally {
      analysisGuard.current = false;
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

  async function saveTranscript(next: UitCourseRecord[]) {
    if (commitGuard.current) return false;
    commitGuard.current = true;
    setCommittingImport(true);
    setImportError(null);
    try {
      if (!await persistProfile(next, targetGpa4, undefined, true)) {
        setImportError("Chưa lưu được. Xem lỗi ở trạng thái lưu. Dữ liệu vẫn được giữ để thử lại.");
        return false;
      }
      setCourses(next);
      return true;
    } catch (error) {
      setImportError(error instanceof Error ? error.message : "Không thể lưu. Hãy thử lại.");
      return false;
    } finally {
      commitGuard.current = false;
      setCommittingImport(false);
    }
  }

  async function handleMergeDuplicates() {
    const { nextCourses, removedCount } = mergeDuplicateCourseGroups(courses, defaultAcademicSemester);
    if (!removedCount || !window.confirm(`Xác nhận hợp nhất ${removedCount} dòng dư theo bản xem trước? Các nhóm xung đột sẽ giữ nguyên.`)) return;
    if (await saveTranscript(nextCourses)) onNotify(`Đã hợp nhất ${removedCount} dòng dư.`);
  }

  const needsReview = Boolean(importClassification?.needsReview.length);
  async function handleCommitTranscriptPreview() {
    if (!importPreview?.length || commitGuard.current || needsReview) return;
    const { nextCourses, addedCourses, updatedCourseIds, classification } = applySafeMergeImport({
      existingCourses: courses,
      incomingRows: importPreview,
      defaultSemester: defaultAcademicSemester,
      overwriteConflictIds: new Set(overwriteConflictIds),
      idFactory: (idx) => makeId(`imp${idx}`),
    });
    if (!await saveTranscript(nextCourses)) return;
    setImportPreview(null);
    setOverwriteConflictIds([]);
    releasePreviews();
    setImportImageCount(0);
    onNotify(
      `SAFE MERGE: Thêm ${addedCourses.length} môn, cập nhật ${updatedCourseIds.length} môn, giữ nguyên ${classification.items.length - addedCourses.length - updatedCourseIds.length} dòng.`
    );
  }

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
    const table = e.clipboardData.getData("text/plain");
    if (!pasted.length && table && !(e.target as HTMLElement).closest("input,textarea,select,[contenteditable]")) {
      pasted.push(new File([table], "Bang-diem.txt", { type: "text/plain" }));
    }
    if (pasted.length > 0) {
      e.preventDefault();
      enqueueImportFiles(pasted);

    }
  }

  function handlePanelDrop(e: React.DragEvent) {
    setIsDraggingImport(false);
    if (subTab !== "grades") return;
    const dropped = Array.from(e.dataTransfer?.files ?? []);
    if (dropped.length === 0) return;
    e.preventDefault();
    enqueueImportFiles(dropped);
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
        : report.semesters.find((s) => s.semester === scope)?.official ?? computeFullGpaReport([]).officialDtbc;
  const activeScopeProjected =
    scope === "dtbctl"
      ? report.projectedDtbctl
      : scope === "dtbc" || scope === "cumulative"
        ? report.projectedDtbc
        : report.semesters.find((s) => s.semester === scope)?.projected ?? computeFullGpaReport([]).projectedDtbc;

  const activeScopeLabel =
    scope === "dtbctl" ? "ĐTBCTL" : scope === "dtbc" || scope === "cumulative" ? "ĐTBC" : `ĐTBHK (${scope})`;

  const todayDow = ((new Date(todayVn+"T00:00:00Z").getUTCDay() + 6) % 7) + 1;
  const todayStudySessions = useMemo(
    () => studyProfile.sessions.filter((s) => s.dayOfWeek === todayDow && (!s.date || s.date===todayVn)),
    [studyProfile.sessions, todayDow, todayVn]
  );

  if (recovery) return (
    <section className="academy-hall surface" role="alert">
      <h2>Bản nháp Thiên Cơ Các</h2>
      <p>{saveError} Máy chủ có {courses.length} môn, mục tiêu {targetGpa4}. Bản nháp có {recovery.courses.length} môn, mục tiêu {recovery.targetGpa4}.</p>
      <details><summary>Đối chiếu dữ liệu</summary><pre style={{whiteSpace:"pre-wrap"}}>{JSON.stringify({mayChu: initialProfile, banNhap: recovery}, null, 2)}</pre></details>
      <button type="button" onClick={() => {
        if (!window.confirm("Lưu bản nháp thay cho bảng điểm trên máy chủ?")) return;
        setCourses(recovery.courses);
        setNewSemester(recovery.activeSemester);
        setTargetGpa4(recovery.targetGpa4);
        changeScope(recovery.scope ?? "dtbc");
        changeView(recovery.gradeViewMode ?? "excel");
        setRecovery(null);
        void enqueue({...recovery, revision: crypto.randomUUID(), updatedAt: new Date().toISOString()}, true);
      }}>Khôi phục bản nháp</button>
      <button type="button" onClick={() => {
        sessionStorage.removeItem(cacheKey);
        setRecovery(null);
        setSaveError("");
      }}>Bỏ bản nháp và dùng dữ liệu máy chủ</button>
    </section>
  );

  return (
    <section
      className="academy-hall surface"
      id="academy-hall-section"
      inert={committingImport}
      aria-busy={committingImport}
      tabIndex={0}
      onPaste={handlePanelPaste}
      onDragOver={(e) => {
        if (subTab === "grades") e.preventDefault();
      }}
      onDrop={handlePanelDrop}
    >
      {/* Header + Main Sub-tabs of 天機閣 · Thiên Cơ Các */}
      <div className="academy-header">
        <div className="academy-title-row">
          <span className="academy-emblem" aria-hidden="true">
            <GraduationCap size={20} />
          </span>
          <div>
            <h2 className="academy-title">
              <span className="xianxia-seal-mark" aria-hidden="true">天機閣</span>
              <span>Thiên Cơ Các</span>
            </h2>
            <p className="academy-subtitle">
              Trung tâm học vụ &amp; tu vi GPA UIT (QĐ 790 &amp; 1393 · Hệ 4 tham khảo · Phân tách Chính thức / Dự kiến).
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
            Học vụ &amp; Điểm ({courses.length})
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
            Trọng số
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
            Thiên Cơ suy diễn (GPA)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === "analytics"}
            className={`academy-subtab ${subTab === "analytics" ? "is-active" : ""}`}
            onClick={() => setSubTab("analytics")}
            id="tab-academy-analytics"
          >
            <BarChart3 size={14} />
            Phân tích &amp; Mô phỏng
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
            Nhiệm vụ học ({todayStudySessions.length})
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
            Quân Sư AI
          </button>
        </div>
      </div>

      {/* Thiên Cơ Đạo Tàng — Collapsible UIT Academic Profile & Knowledge */}
      <details className="academy-collapsible">
        <summary className="academy-collapsible-summary">
          <span>Hồ sơ học vụ &amp; Quy chế UIT</span>
          <span className="academy-muted" style={{ fontSize: "0.75rem" }}>
            {confirmedProfile?.userConfirmed
              ? `✓ Đã xác nhận · ${confirmedProfile.semester || "HK hiện tại"}`
              : "Bấm để xem / xác nhận khóa & học kỳ"}
          </span>
        </summary>
        <div style={{ marginTop: "8px" }}>
          <UitKnowledgeDashboard
            courses={courses}
            initialKnowledge={user.preferences.academicKnowledge}
            onSaveKnowledge={async (nextKnowledge) => {
              await onUpdatePreferences({ academicKnowledge: nextKnowledge }, true);
            }}
            onNotify={onNotify}
            onOpenWeightsTab={() => setSubTab("weights")}
          />
        </div>
      </details>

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
          <span className="academy-kpi-label">{optimizer.theoretical ? "Trần GPA lý thuyết" : "GPA tối đa"}</span>
          <strong className="academy-kpi-val font-mono" id="kpi-max-gpa4">
            {fmtGpa(optimizer.maxPossibleGpa4)}
          </strong>
          <span className="academy-kpi-meta">
            Thô tối đa: {fmtGpa(optimizer.maxPossibleRawGpa4, 4)} ·{" "}
            {optimizer.projectedRawGpa4 !== null && optimizer.projectedRawGpa4 >= targetGpa4 - 1e-9
              ? `Đạt mục tiêu ${targetGpa4.toFixed(2)}`
              : optimizer.gapToTarget === null ? "Chưa đủ dữ liệu" : `Còn cách mục tiêu +${Math.max(0, optimizer.gapToTarget).toFixed(2)}`}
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
              <span role="status">{
                saveState === "dirty" ? "Chưa lưu" : saveState === "retry" ? "Đang thử lại…" :
                saveState === "saving" ? "Đang lưu…" : (saveState === "error" || saveState === "commitError") ? "Lỗi lưu" :
                saveState === "saved" || lastSavedAt ? "✓ Đã lưu" : "Sẵn sàng"
              } {saveError}</span>
              {saveState === "error" && <button type="button" onClick={() => {
                if (pending.current) void enqueue(pending.current, true, true);
              }}>Thử lại</button>}
            </span>
          </span>
          <div className="academy-target-inline">
            <input
              type="number"
              min={0}
              max={4}
              step={0.01}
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

      {/* Dashboard Tín chỉ tích lũy — Compact single-row summary strip */}
      <section
        id="academy-credit-dashboard"
        aria-label="Dashboard Tín chỉ tích lũy"
        className="academy-credit-strip"
      >
        <strong className="academy-credit-strip-title">Tín chỉ ({activeScopeLabel}):</strong>
        <div className="academy-credit-pills">
          {([
            ["total", "Tổng", credits.listed],
            ["registered", "ĐK", credits.registered],
            ["passed", "Đạt", credits.passed],
            ["exempt", "Công nhận", credits.recognized],
            ["official-acc", "Tích lũy CT", credits.accumulated],
            ["projected-acc", "Tích lũy DK", credits.predicted],
            ["pending", "Đang học", credits.inProgress],
            ["failed", "Chưa đạt", credits.failed],
            ["gpa-eligible", "Tính GPA", credits.eligible],
            ["graded", "Đủ điểm", credits.graded],
          ] as const).map(([id, label, value]) => (
            <span key={id} className="academy-credit-pill">
              <span className="academy-muted">{label}:</span>{" "}
              <strong id={"credit-" + id} className="font-mono">{value} TC</strong>
            </span>
          ))}
        </div>
      </section>

      {/* Thiên Cơ Chiến Lược — Multi-Course GPA Priority Optimizer (shown in Optimizer tab) */}
      {subTab === "optimizer" && (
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
              Không tham gia GPA: {activeStrategy.counts.exemptCount}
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

            {activeStrategy.sourcePlan?.meetsTarget && activeStrategy.sourcePlan.proposals.length > 0 && (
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
      )}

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
              accept=".xlsx,.xls,.csv,.txt,.tsv,.pdf,.png,.jpg,.jpeg,.webp"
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
              disabled={importing || !!importPreview || !!importConsentFiles}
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

          {/* Dedicated Visual Dropzone (Drag & Drop + Ctrl+V + Click) */}
          {!importPreview && !importConsentFiles && (
            <div
              id="academy-import-dropzone"
              className={`academy-import-dropzone ${isDraggingImport ? "is-drag" : ""}`}
              onClick={() => {
                if (!importing) fileInputRef.current?.click();
              }}
              onDragEnter={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsDraggingImport(true);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (!isDraggingImport) setIsDraggingImport(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (e.currentTarget === e.target) setIsDraggingImport(false);
              }}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsDraggingImport(false);
                const dropped = Array.from(e.dataTransfer?.files ?? []);
                if (dropped.length > 0) enqueueImportFiles(dropped);
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if ((e.key === "Enter" || e.key === " ") && !importing) {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
            >
              <FileUp size={16} />
              <span>
                <strong>Kéo thả ảnh / PDF / Excel bảng điểm vào đây</strong>, bấm để chọn tệp, hoặc nhấn <kbd>Ctrl+V</kbd> để dán ảnh trực tiếp (hỗ trợ nhiều ảnh).
              </span>
            </div>
          )}

          {/* Transcript queue (SAFE MERGE) */}
          {queuedImportFiles.length > 0 && (
            <div className="academy-import-preview" id="academy-import-queue">
              <div className="smart-review-head">
                <strong>Hàng đợi nhập bảng điểm — SAFE MERGE ({queuedImportFiles.length} tệp/ảnh)</strong>
                <span className="smart-review-meta">
                  Dán ảnh hoặc bảng bằng Ctrl+V / Cmd+V. Tự động nhận diện học phần và điểm số, bổ sung điểm còn thiếu và bảo vệ điểm đã lưu. Xem trước rồi xác nhận.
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
                      disabled={importing || !!importPreview || !!importConsentFiles}
                      onClick={() => {
                        if (q.previewUrl) {
                          URL.revokeObjectURL(q.previewUrl);
                          previewUrls.current.delete(q.previewUrl);
                        }
                        setQueuedImportFiles(prev => prev.filter(x => x.id !== q.id));
                      }}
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
                  disabled={importing || !!importPreview || !!importConsentFiles}
                  onClick={() => void runTranscriptImportBatch(queuedImportFiles.map((q) => q.file), false)}
                  id="btn-academy-analyze-batch"
                >
                  <Sparkles size={13} />
                  {importing ? "Đang phân tích..." : "Phân tích học phần & điểm số"}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={importing || !!importPreview || !!importConsentFiles}
                  onClick={releasePreviews}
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
                {duplicateGroups.map(group => (
                  <details key={group.key} style={{width:"100%"}}>
                    <summary>{group.classCode || group.courseCode} · {group.normalizedSemester} · {group.conflicts.join(", ") || "Xem trước hợp nhất"}</summary>
                    {group.courses.map(c => <p key={c.id}>{c.name} · {c.semester} · {c.credits} TC · {Object.entries(c.scores).map(([k,v])=>k.toUpperCase()+" "+(v??"—")).join(" · ")} · TK {c.manualFinal10??"—"}</p>)}
                    {group.conflicts.length ? <p>Giữ nguyên. Hãy đối chiếu và sửa trên bảng điểm.</p> :
                      <p>Sau hợp nhất · {Object.entries(group.mergedPreview.scores).map(([k,v])=>k.toUpperCase()+" "+(v??"—")).join(" · ")} · TK {group.mergedPreview.manualFinal10??"—"}</p>}
                  </details>
                ))}
                <button
                  type="button"
                  disabled={!!importPreview || duplicateGroups.every(g => g.conflicts.length > 0)}
                  id="btn-merge-duplicates"
                  className="btn btn-primary btn-sm"
                  onClick={() => void handleMergeDuplicates()}
                >
                  Hợp nhất an toàn ({duplicateGroups.filter(g => !g.conflicts.length).reduce((s, g) => s + g.courses.length - 1, 0)} dòng dư)
                </button>
              </div>
            </div>
          )}

          {/* Transcript Import Preview (SAFE MERGE IMPORT) */}
          {importPreview && (
            <div
              className="academy-import-preview"
              id="academy-import-preview"
              tabIndex={0}
              onChangeCapture={e => {
                if ((e.target as HTMLElement).closest("table")) setOverwriteConflictIds([]);
              }}
              onKeyDown={(e) => {
                if (e.target === e.currentTarget && e.key === "Enter" && !e.nativeEvent.isComposing && !e.repeat && !e.shiftKey && !committingImport) {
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
                  SAFE MERGE: Giữ nguyên điểm đã lưu, chỉ bổ sung ô trống. Nhấn Enter hoặc bấm <strong>Đồng ý &amp; Lưu</strong> để xác nhận.
                </span>
              </div>

              {/* 1-click Bulk Semester Bar — fixes "HK hiện tại" across all rows in 1 click */}
              <div className="academy-bulk-sem-bar">
                <span style={{ fontSize: "0.78rem", fontWeight: 600 }}>Gán nhanh Học kỳ cho tất cả ({importPreview.length} dòng):</span>
                <input
                  type="text"
                  className="input font-mono"
                  style={{ width: "136px", padding: "4px 8px", fontSize: "0.78rem" }}
                  placeholder="VD: HK1 2026-2027"
                  value={bulkImportSemester}
                  onChange={(e) => setBulkImportSemester(e.target.value)}
                  id="input-bulk-import-semester"
                />
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  id="btn-apply-bulk-semester"
                  onClick={() => {
                    const targetSem = bulkImportSemester.trim() || defaultAcademicSemester || normalizeSemesterLabel(newSemester) || "HK1 2026-2027";
                    setBulkImportSemester(targetSem);
                    setImportPreview((prev) => {
                      if (!prev) return null;
                      const updated = prev.map((r) => ({ ...r, semester: targetSem }));
                      return reconcileImportBatchRows(updated, courses, targetSem).rows;
                    });
                    onNotify(`Đã áp dụng học kỳ "${targetSem}" và đối chiếu TKB + Điểm cho các dòng.`);
                  }}
                >
                  <Check size={13} /> Áp dụng &amp; Gộp trùng mã
                </button>
                {(["HK1 2025-2026", "HK2 2025-2026", "HK1 2026-2027", "HK2 2026-2027"] as const).map((semPreset) => (
                  <button
                    key={semPreset}
                    type="button"
                    className={`academy-preset-chip font-mono ${bulkImportSemester === semPreset ? "is-active" : ""}`}
                    onClick={() => {
                      setBulkImportSemester(semPreset);
                      setImportPreview((prev) => {
                        if (!prev) return null;
                        const updated = prev.map((r) => ({ ...r, semester: semPreset }));
                        return reconcileImportBatchRows(updated, courses, semPreset).rows;
                      });
                    }}
                  >
                    {semPreset}
                  </button>
                ))}
              </div>

              <div className="academy-excel-wrap">
                <table className="academy-excel-table">
                  <thead>
                    <tr>
                      <th>Nguồn / Đối chiếu</th>
                      <th>Học kỳ</th>
                      <th>Mã môn</th>
                      <th>Mã lớp (LT/TH)</th>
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
                    {importPreview.map((row, idx) => {
                      const secKind = detectUitSectionKind(row, importPreview);
                      return (
                      <tr key={idx}>
                        <td style={{whiteSpace:"normal", minWidth:175, maxWidth:220, fontSize:"0.76rem"}}>
                          <strong>{row.sourceImage}</strong>
                          <div role={importClassification?.items[idx].action === "needs_review" ? "alert" : undefined} style={{ opacity: 0.9 }}>
                            {importClassification?.items[idx].reason}
                          </div>
                          {row.weights && <small>Tỷ trọng: {Object.entries(row.weights).map(([k,v])=>k.toUpperCase()+" "+v+"%").join(" · ")}</small>}
                        </td>
                        <td>
                          <input
                            type="text"
                            className="input academy-cell-in"
                            style={{ minWidth: 112 }}
                            value={row.semester}
                            onChange={(e) =>
                              setImportPreview((prev) =>
                                prev ? prev.map((r, i) => (i === idx ? { ...r, semester: e.target.value } : r)) : null
                              )
                            }
                          />
                        </td>
                        <td>
                          <div style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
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
                            {secKind && (
                              <span className={`uit-sec-badge ${secKind === "TH" ? "is-th" : "is-lt"} font-mono`}>
                                {secKind}
                              </span>
                            )}
                          </div>
                        </td>
                        <td>
                          <input
                            type="text"
                            className="input font-mono academy-cell-in"
                            style={{ minWidth: 124 }}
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
                            min={0}
                            max={12}
                            className="input font-mono academy-cell-num"
                            value={row.credits === -1 ? "" : row.credits}
                            placeholder="?"
                            onChange={(e) =>
                              setImportPreview((prev) =>
                                prev ? prev.map((r, i) => (i === idx ? { ...r, credits: e.target.value === "" ? -1 : Number(e.target.value) } : r)) : null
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
                              step={0.01}
                              placeholder="—"
                              className="input font-mono academy-cell-num"
                              value={row[field] ?? ""}
                              onChange={(e) => {
                                const v = e.target.value === "" ? null : Number(e.target.value);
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
                            disabled={!!importClassification?.items[idx].matchedExistingId}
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
                          {importClassification?.items[idx].matchedExistingId
                            ? <small>Giữ miễn/công nhận đã lưu</small>
                            : <RecognitionFields course={{...row, locked:false}} change={patch =>
                                setImportPreview(prev => prev?.map((r,i)=>i===idx ? {...r,...patch} : r) ?? null)
                              }/>}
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
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {needsReview && <p role="alert">Kiểm tra hoặc bỏ {importClassification?.needsReview.length} dòng chưa hợp lệ trước khi lưu.</p>}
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
                  disabled={committingImport || needsReview || !importPreview.length}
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
                placeholder="Học kỳ (vd: HK hiện tại)"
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
                min={0}
                max={12}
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
              <RecognitionFields course={{...recognition,courseCode:newCode,credits:Number(newCredits)}} change={patch=>setRecognition(prev=>({...prev,...patch}))}/>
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

          {/* Search, Filter & Sort Bar */}
          {visibleCourses.length > 0 && (
            <div className="academy-filter-bar" id="academy-course-filter-bar">
              <div className="academy-search-wrap">
                <Search size={14} aria-hidden="true" />
                <input
                  type="text"
                  className="input"
                  placeholder="Tìm mã môn, mã lớp, tên môn..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  id="input-academy-search"
                />
                {searchQuery && (
                  <button
                    type="button"
                    className="icon-only-btn"
                    onClick={() => setSearchQuery("")}
                    aria-label="Xóa tìm kiếm"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
              <select
                className="input academy-filter-select"
                aria-label="Lọc theo trạng thái"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                id="select-academy-status-filter"
              >
                <option value="all">Tất cả ({visibleCourses.length})</option>
                <option value="official">Chính thức</option>
                <option value="projected">Dự kiến</option>
                <option value="pending">Chưa có điểm</option>
                <option value="failed">Chưa đạt (F)</option>
                <option value="exempt">Miễn / Không tính GPA</option>
                <option value="dual">Môn có LT &amp; TH</option>
              </select>
              <select
                className="input academy-filter-select"
                aria-label="Sắp xếp học phần"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                id="select-academy-sort"
              >
                <option value="default">Sắp xếp: Mặc định</option>
                <option value="score_desc">Điểm: Cao → Thấp</option>
                <option value="score_asc">Điểm: Thấp → Cao</option>
                <option value="credits_desc">Tín chỉ: Nhiều → Ít</option>
                <option value="name_asc">Tên môn: A → Z</option>
              </select>
              {(searchQuery || statusFilter !== "all" || sortBy !== "default") && (
                <span className="academy-muted font-mono" style={{ fontSize: "0.75rem" }}>
                  Hiển thị {filteredVisibleCourses.length}/{visibleCourses.length}
                </span>
              )}
            </div>
          )}

          {/* Course List / Excel Table */}
          {visibleCourses.length === 0 ? (
            <div className="academy-empty">
              <p>
                Chưa có môn học nào. Bấm <strong>Thêm môn học</strong>, <strong>Đồng bộ từ Học Lịch</strong> hoặc{" "}
                <strong>Nhập bảng điểm (Excel/PDF/Ảnh · Ctrl+V)</strong> để bắt đầu tính GPA UIT & tối ưu mục tiêu!
              </p>
            </div>
          ) : filteredVisibleCourses.length === 0 ? (
            <div className="academy-empty">
              <p>Không tìm thấy môn học nào khớp bộ lọc hiện tại.</p>
            </div>
          ) : gradeViewMode === "excel" ? (
            <div className="academy-excel-wrap" id="academy-excel-table">
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem", marginBottom: "0.5rem", fontSize: "0.8rem" }}>
                <span className="academy-muted">
                  Nhập nhanh: <kbd>Tab</kbd> sang ô kế · <kbd>Enter</kbd>/<kbd>↑</kbd>/<kbd>↓</kbd> chuyển dòng (gợi ý điểm nằm trong ô trống):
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
                  {filteredVisibleCourses.map((c, rowIdx) => {
                    const ev = report.evaluatedById[c.id];
                    const activeProp = activeProposalByCourseId.get(c.id);
                    const rowClass =
                      c.status === "official"
                        ? "is-official-row"
                        : c.aiSuggested
                          ? "is-ai-row"
                          : "is-pending-row";
                    const secKind = detectUitSectionKind(c, courses);
                    return (
                      <tr key={c.id} className={rowClass}>
                        <td>
                          <div style={{ display: "inline-flex", alignItems: "center", gap: "4px", flexWrap: "wrap" }}>
                            <span className="exam-code-badge font-mono">{c.courseCode}</span>
                            {secKind && (
                              <span className={`uit-sec-badge ${secKind === "TH" ? "is-th" : "is-lt"} font-mono`}>
                                {secKind}
                              </span>
                            )}
                          </div>
                          {c.classCode && <div className="academy-sub-code font-mono">{c.classCode}</div>}
                        </td>
                        <td>
                          <div className="academy-excel-name">{c.name}</div>{extraFields(c)}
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
                            min={0}
                            max={12}
                            disabled={c.locked}
                            className="input font-mono academy-cell-num"
                            value={c.credits}
                            onChange={(e) =>
                              updateCourse(c.id, (p) => ({
                                ...p,
                                credits: Math.max(0, Math.min(12, Math.round(Number(e.target.value)))),
                              }))
                            }
                          />
                        </td>
                        {(["qt", "gk", "th", "da", "ck"] as Array<keyof CourseComponentScores>).map((k) => {
                          const component = c.customComponents?.find(item=>item.id===k);
                          const weightPct = component?.weight ?? (c.customComponents?.length ? 0 : c.weights[k] ?? 0);
                          const hasScoreValue = (component?.score ?? c.scores[k]) != null;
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
                                data-score-row={rowIdx}
                                data-score-col={k}
                                onKeyDown={(e) => handleScoreCellKeyDown(e, rowIdx, k)}
                                aria-label={k.toUpperCase()+" "+(c.classCode||c.courseCode)} value={component?.score ?? c.scores[k] ?? ""}
                                onChange={(e) => {
                                  const v = e.target.value === "" ? null : clampScore10(Number(e.target.value));
                                  updateCourse(c.id, (p) => ({
                                    ...p,
                                    aiSuggested: false,
                                    status: p.status === "pending" && v !== null ? "projected" : p.status,
                                    scores: { ...p.scores, [k]: v },
                                  }));
                                }}
                              />
                              {hasNaScoreConflict && <small>⚠ Có điểm dù N/A</small>}
                              {hasScoreValue && isUnknownWeight && <small>Chưa rõ %</small>}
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
                            data-score-row={rowIdx}
                            data-score-col="total10"
                            onKeyDown={(e) => handleScoreCellKeyDown(e, rowIdx, "total10")}
                            title={c.manualFinal10 != null ? "Điểm tổng kết nhập thủ công" : "Điểm tổng kết tự tính theo trọng số"}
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
                          {ev?.score10 != null && (
                            <div className="academy-muted" style={{ fontSize: "0.64rem", textAlign: "center", marginTop: 1 }}>
                              {c.manualFinal10 != null ? "Thủ công" : "Tự tính"}
                            </div>
                          )}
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
                            disabled={c.locked} value={getExemptionMode({...c})}
                            onChange={(e) => {
                              const mode = e.target.value as ExemptionUiMode;
                              updateCourse(c.id, (p) => applyExemptionModeToCourse(p, mode));
                            }}
                          >
                            <option value="gpa">Tính GPA</option>
                            <option value="exempt_m">Miễn (M)</option>
                            <option value="credit_bl">Bảo lưu (BL)</option>
                            <option value="non_gpa">Không tính GPA</option>
                          </select>
                          <RecognitionFields course={c} change={patch=>updateCourse(c.id,prev=>({...prev,...patch}))}/>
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
                              onClick={() => handleDuplicateCourse(c)}
                              title="Nhân bản môn (tạo bản ghi riêng)"
                            >
                              <Copy size={13} />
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
              {filteredVisibleCourses.map((c) => {
                const ev = report.evaluatedById[c.id];
                const linkedExam = findLinkedExam(c);
                const isOpen = expandedCourseId === c.id;
                const sliderVal = ev?.score10 ?? 7.5;
                const secKind = detectUitSectionKind(c, courses);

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
                        {secKind && (
                          <span className={`uit-sec-badge ${secKind === "TH" ? "is-th" : "is-lt"} font-mono`}>
                            {secKind}
                          </span>
                        )}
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
                          disabled={c.locked} value={getExemptionMode({...c})}
                          onChange={(e) => {
                            const mode = e.target.value as ExemptionUiMode;
                            updateCourse(c.id, (prev) => applyExemptionModeToCourse(prev, mode));
                          }}
                        >
                          <option value="gpa">Tính GPA</option>
                          <option value="exempt_m">Miễn (M)</option>
                          <option value="credit_bl">Bảo lưu (BL)</option>
                          <option value="non_gpa">Không tính GPA</option>
                        </select>
                          <RecognitionFields course={c} change={patch=>updateCourse(c.id,prev=>({...prev,...patch}))}/>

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
                    {!c.locked && c.status!=="official" && (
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
                      <div className="academy-components-drawer">{extraFields(c)}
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
                                {label} ({ev?.hasValidWeights ? ((c.customComponents?.length ? c.customComponents.find(item=>item.id===key)?.weight : c.weights[key]) || "N/A") : "Chưa rõ tỷ trọng"})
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
                                  value={c.customComponents?.find(item=>item.id===key)?.score ?? c.scores[key] ?? ""}
                                  onChange={(e) => {
                                    const raw = e.target.value;
                                    const num = raw === "" ? null : clampScore10(Number(raw));
                                    updateCourse(c.id, (prev) => ({
                                      ...prev,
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
                                  disabled={c.locked || !!c.customComponents?.length} value={c.customComponents?.length ? c.customComponents.find(item=>item.id===key)?.weight ?? "" : c.weights[key]}
                                  onChange={(e) => {
                                    const wVal = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                                    updateCourse(c.id, (prev) => ({
                                      ...prev,
                                      weightMeta: {status:"manual", userConfirmed:false},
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
        <CourseWeightsTab initialProgram={user.preferences.academicKnowledge?.profile.program}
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
                  <p className="academy-muted">Chưa có điểm nền để tính mức tăng GPA.</p>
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
              {optimizer.plans.some(p=>p.duplicateOf) && <p>Các phương án có cùng tổ hợp điểm được gộp lại.</p>}
              {optimizer.plans.filter(p=>!p.duplicateOf).map((plan) => {
                const overrides = planScoreOverrides[plan.id] ?? {};
                const hasPlanEdits = Object.keys(overrides).length > 0;
                const effectiveProposals = plan.proposals.map((p) => {
                  const customScore = overrides[p.courseId];
                  if (customScore === undefined) return p;
                  const rounded = round1(clampScore10(customScore));
                  const tier =
                    UIT_GRADE_TABLE.find((t) => rounded >= t.min10 - 1e-9) ??
                    UIT_GRADE_TABLE[UIT_GRADE_TABLE.length - 1];
                  return {
                    ...p,
                    targetScore10: rounded,
                    targetLetter: tier.letter,
                  };
                });

                let displayGpa4 = plan.achievedGpa4;
                let displayRawGpa4 = plan.achievedRawGpa4;
                let displayMeetsTarget = plan.meetsTarget;
                let displayBuffer = plan.bufferToTarget;
                let displayCreditsPassed = plan.creditsPassed;

                if (hasPlanEdits) {
                  const propMap = new Map(effectiveProposals.map((p) => [p.courseId, p.targetScore10]));
                  const simCourses = courses.map((c) => {
                    const target10 = propMap.get(c.id);
                    if (target10 === undefined || c.locked || c.status === "official") return c;
                    return { ...c, manualFinal10: target10, status: "projected" as const };
                  });
                  const simRep = computeFullGpaReport(simCourses);
                  const bucket =
                    scope === "dtbctl"
                      ? simRep.projectedDtbctl
                      : scope === "dtbc" || scope === "cumulative"
                        ? simRep.projectedDtbc
                        : simRep.semesters.find((s) => s.semester === scope)?.projected ?? simRep.projectedDtbc;
                  displayGpa4 = bucket.gpa4;
                  displayRawGpa4 = bucket.rawGpa4;
                  displayMeetsTarget = bucket.rawGpa4 !== null && bucket.rawGpa4 >= targetGpa4 - 1e-9;
                  displayBuffer = bucket.rawGpa4 !== null ? bucket.rawGpa4 - targetGpa4 : plan.bufferToTarget;
                  displayCreditsPassed = bucket.creditsPassed;
                }

                const setPlanCourseScore = (courseId: string, val: number) => {
                  const nextVal = round1(clampScore10(val));
                  setPlanScoreOverrides((prev) => ({
                    ...prev,
                    [plan.id]: { ...(prev[plan.id] ?? {}), [courseId]: nextVal },
                  }));
                };

                const clearPlanCourseScore = (courseId: string) => {
                  setPlanScoreOverrides((prev) => {
                    const current = { ...(prev[plan.id] ?? {}) };
                    delete current[courseId];
                    if (Object.keys(current).length === 0) {
                      const rest = { ...prev };
                      delete rest[plan.id];
                      return rest;
                    }
                    return { ...prev, [plan.id]: current };
                  });
                };

                return (
                <div className={`academy-plan-card is-${plan.id}`} key={plan.id}>
                  <div className="academy-plan-head">
                    <div className="academy-plan-title-wrap">
                      <h4>
                        {plan.title}
                        {hasPlanEdits && <span className="academy-plan-edited-tag">Đã tùy chỉnh</span>}
                      </h4>
                      <p>{plan.subtitle}</p>
                    </div>
                    <div className="academy-plan-gpa font-mono">
                      <strong>{fmtGpa(displayGpa4)}</strong>
                      <small>
                        Thô: {fmtGpa(displayRawGpa4, 4)} · {displayMeetsTarget ? "✓ Đạt mục tiêu" : "Chưa đạt mục tiêu"} · Dự phòng{" "}
                        {displayBuffer >= 0 ? `+${displayBuffer.toFixed(2)}` : displayBuffer.toFixed(2)} · {displayCreditsPassed} TC đạt
                      </small>
                    </div>
                  </div>

                  <div className="academy-plan-table">
                    {effectiveProposals.map((p) => {
                      const courseObj = courses.find((c) => c.id === p.courseId);
                      const secKind = courseObj ? detectUitSectionKind(courseObj, courses) : null;
                      const isEdited = overrides[p.courseId] !== undefined;
                      return (
                      <div className={`academy-plan-row-wrap ${isEdited ? "is-edited" : ""}`} key={p.courseId}>
                        <div className="academy-plan-row">
                          <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                            <span className="exam-code-badge font-mono">{p.courseCode}</span>
                            {secKind && (
                              <span className={`uit-sec-badge ${secKind === "TH" ? "is-th" : "is-lt"} font-mono`}>
                                {secKind}
                              </span>
                            )}
                          </span>
                          <span className="academy-plan-cname">
                            {p.name} ({p.credits} TC)
                          </span>
                          <div className="academy-plan-score-editor" aria-label={`Điểm dự kiến ${p.courseCode}`}>
                            <button
                              type="button"
                              className="academy-step-btn font-mono"
                              onClick={() => setPlanCourseScore(p.courseId, p.targetScore10 - 0.5)}
                              title="Giảm 0.5 điểm"
                              aria-label={`Giảm điểm ${p.courseCode}`}
                            >
                              −
                            </button>
                            <input
                              type="number"
                              min={0}
                              max={10}
                              step={0.1}
                              className="input font-mono academy-plan-score-in"
                              value={p.targetScore10}
                              onChange={(e) => {
                                const raw = e.target.value;
                                if (raw === "") {
                                  clearPlanCourseScore(p.courseId);
                                  return;
                                }
                                setPlanCourseScore(p.courseId, Number(raw));
                              }}
                              aria-label={`Chỉnh điểm dự kiến ${p.courseCode}`}
                            />
                            <button
                              type="button"
                              className="academy-step-btn font-mono"
                              onClick={() => setPlanCourseScore(p.courseId, p.targetScore10 + 0.5)}
                              title="Tăng 0.5 điểm"
                              aria-label={`Tăng điểm ${p.courseCode}`}
                            >
                              +
                            </button>
                            <span className="font-mono academy-plan-letter">({p.targetLetter})</span>
                            {isEdited && (
                              <button
                                type="button"
                                className="icon-only-btn"
                                onClick={() => clearPlanCourseScore(p.courseId)}
                                title="Khôi phục điểm gợi ý"
                                aria-label={`Đặt lại điểm ${p.courseCode}`}
                              >
                                <RotateCcw size={11} />
                              </button>
                            )}
                          </div>
                          <span className={`academy-diff-pill is-${p.difficulty === "Dễ" ? "easy" : p.difficulty === "Khó" || p.difficulty === "Rất khó" ? "hard" : "med"}`}>
                            {p.difficulty}
                          </span>
                        </div>
                        <div className="academy-plan-quick-row">
                          <span className="academy-muted" style={{ fontSize: "0.7rem" }}>Chọn nhanh:</span>
                          {([
                            ["C", 5.5],
                            ["B", 6.5],
                            ["B+", 7.5],
                            ["A", 8.5],
                            ["A+", 9.5],
                          ] as const).map(([lbl, sc]) => (
                            <button
                              key={lbl}
                              type="button"
                              className={`academy-mini-grade-chip font-mono ${p.targetLetter === lbl ? "is-active" : ""}`}
                              onClick={() => setPlanCourseScore(p.courseId, sc)}
                            >
                              {lbl}
                            </button>
                          ))}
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
                      );
                    })}
                  </div>

                  {plan.assumptions.length > 0 && (
                    <div className="academy-muted" style={{ fontSize: "0.75rem", marginBottom: "0.5rem" }}>
                      Giả định: {plan.assumptions.join(" · ")}
                    </div>
                  )}

                  <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" }}>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={!displayMeetsTarget && !hasPlanEdits}
                      onClick={() => handleApplyPlan(effectiveProposals, `Phương án ${plan.title}${hasPlanEdits ? " (tùy chỉnh)" : ""}`)}
                      id={`btn-apply-plan-${plan.id}`}
                    >
                      <Check size={14} />
                      Áp dụng phương án {plan.title}{hasPlanEdits ? " (đã chỉnh)" : ""}
                    </button>
                    {hasPlanEdits && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() =>
                          setPlanScoreOverrides((prev) => {
                            const next = { ...prev };
                            delete next[plan.id];
                            return next;
                          })
                        }
                      >
                        <RotateCcw size={13} /> Đặt lại mặc định
                      </button>
                    )}
                  </div>
                </div>
                );
              })}
            </div>
          ) : (
            <div className="academy-empty">
              <p>Thêm ít nhất 1 môn chưa khóa để bộ tối ưu sinh 3 phương án An toàn / Cân bằng / Bứt phá.</p>
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 3.5: ANALYTICS & WHAT-IF SIMULATOR ==================== */}
      {subTab === "analytics" && (
        <AcademyAnalyticsTab
          courses={courses}
          report={report}
          optimizer={optimizer}
          scope={scope}
          targetGpa4={targetGpa4}
          examDeadlines={user.preferences.examDeadlines}
        />
      )}

      <AcademyStudyFootprint user={user} />

      {/* ==================== TAB 4: STUDY PLANNER ==================== */}
      {subTab === "planner" && (
        <StudyPlannerTab
          userId={user.id}
          courses={courses}
          examDeadlines={user.preferences.examDeadlines ?? []}
          profile={studyProfile}
          onSaveProfile={persistStudyProfile}
          onStartPomodoro={(subjectCode, plannedMinutes, goalText) => {
            const key = normalizeCode(subjectCode);
            const course = courses.find(item => normalizeCode(item.courseCode) === key || normalizeCode(item.id) === key || normalizeCode(item.name) === key);
            const isUuid = (value:string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
            const resolvedCode = course
              ? (isUuid(course.courseCode) ? course.name : course.courseCode)
              : subjectCode;
            if (onStartPomodoro) {
              onStartPomodoro(resolvedCode, plannedMinutes, goalText);
            } else {
              onNotify(`Đã chọn môn ${course?.name ?? resolvedCode} (${plannedMinutes} phút). Mở Tĩnh Tâm Đàn để bắt đầu!`);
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
            if (!studyProfile.windowStart || !validateStudySchedule({...studyProfile,sessions,todayVn,nowMinutes:vietnamMinutes(),examDeadlines:user.preferences.examDeadlines}).valid ||
              studyProfile.sessions.some(old=>old.locked && !sessions.some(s=>s.id===old.id)) ||
              freeHoursPerDay!==studyProfile.freeHoursPerDay) return onNotify("Kiểm tra lại lịch và giờ rảnh ở Thời khóa biểu.");
            if(!window.confirm("Thay lịch chưa khóa bằng lịch vừa xem?")) return;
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
