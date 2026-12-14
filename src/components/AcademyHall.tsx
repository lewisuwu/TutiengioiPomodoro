"use client";

import React, { useCallback, useMemo, useRef, useState } from "react";
import { getVietnamDateKey, type ExamDeadlineItem } from "@/lib/realms";
import type { UserProfile } from "@/lib/types";
import {
  clampScore10,
  computeFullGpaReport,
  DEFAULT_UIT_WEIGHTS,
  optimizeGpaTarget,
  round1,
  UIT_GRADE_TABLE,
  type CourseComponentScores,
  type CourseComponentWeights,
  type OptimizerCourseProposal,
  type UitCourseRecord,
  type UitGpaProfile,
} from "@/lib/uitGpaEngine";
import type { TranscriptImportRow } from "@/app/api/gpa/import/route";
import {
  AlertTriangle,
  Bot,
  Calculator,
  Check,
  CheckCircle2,
  FileUp,
  GraduationCap,
  Lock,
  Plus,
  ShieldAlert,
  Sparkles,
  Target,
  Trash2,
  Unlock,
  X,
} from "lucide-react";
import { SubjectBadgeIcon } from "./SubjectBadgeIcon";
import { AiAdvisorChat } from "./AiAdvisorChat";

interface AcademyHallProps {
  user: UserProfile;
  onUpdatePreferences: (partial: Record<string, unknown>, immediate?: boolean) => Promise<void>;
  onNotify: (msg: string) => void;
}

const TARGET_PRESETS = [3.2, 3.5, 3.6, 3.8, 4.0];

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

export const AcademyHall = React.memo(function AcademyHall({
  user,
  onUpdatePreferences,
  onNotify,
}: AcademyHallProps) {
  const initialProfile: UitGpaProfile = user.preferences.gpaProfile ?? {
    targetGpa4: 3.6,
    activeSemester: "HK1 2025-2026",
    courses: [],
  };

  const [courses, setCourses] = useState<UitCourseRecord[]>(initialProfile.courses ?? []);
  const [targetGpa4, setTargetGpa4] = useState<number>(initialProfile.targetGpa4 ?? 3.6);
  const [scope, setScope] = useState<"cumulative" | string>("cumulative");
  const [subTab, setSubTab] = useState<"grades" | "optimizer" | "advisor">("grades");
  const [expandedCourseId, setExpandedCourseId] = useState<string | null>(null);
  const [showUitScale, setShowUitScale] = useState(false);

  // Add course form state
  const [showAddForm, setShowAddForm] = useState(false);
  const [newSemester, setNewSemester] = useState(initialProfile.activeSemester || "HK1 2025-2026");
  const [newCode, setNewCode] = useState("");
  const [newClassCode, setNewClassCode] = useState("");
  const [newName, setNewName] = useState("");
  const [newCredits, setNewCredits] = useState(4);
  const [newExcluded, setNewExcluded] = useState(false);

  // Transcript import state
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importConsentFile, setImportConsentFile] = useState<File | null>(null);
  const [importConsentNotice, setImportConsentNotice] = useState<string | null>(null);
  const [importPreview, setImportPreview] = useState<TranscriptImportRow[] | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const persistProfile = useCallback(
    (nextCourses: UitCourseRecord[], nextTarget: number, nextSemester?: string) => {
      const profile: UitGpaProfile = {
        targetGpa4: nextTarget,
        activeSemester: nextSemester ?? newSemester,
        courses: nextCourses,
        updatedAt: new Date().toISOString(),
      };
      void onUpdatePreferences({ gpaProfile: profile });
    },
    [onUpdatePreferences, newSemester]
  );

  const report = useMemo(() => computeFullGpaReport(courses), [courses]);
  const optimizer = useMemo(
    () => optimizeGpaTarget({ courses, targetGpa4, scope }),
    [courses, targetGpa4, scope]
  );

  const semesterOptions = useMemo(() => {
    const set = new Set<string>();
    for (const c of courses) {
      if (c.semester.trim()) set.add(c.semester.trim());
    }
    return Array.from(set);
  }, [courses]);

  const visibleCourses = useMemo(() => {
    if (scope === "cumulative") return courses;
    return courses.filter((c) => (c.semester.trim() || "HK hiện tại") === scope);
  }, [courses, scope]);

  // Link courses to Thiên Đạo Học Lịch exam deadlines by classCode or courseCode
  const todayVn = getVietnamDateKey();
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
      weights: { ...DEFAULT_UIT_WEIGHTS },
      scores: { qt: null, gk: null, th: null, da: null, ck: null },
      manualFinal10: null,
    };
    const next = [...courses, entry];
    setCourses(next);
    persistProfile(next, targetGpa4, sem);
    setNewCode("");
    setNewClassCode("");
    setNewName("");
    setNewExcluded(false);
    setShowAddForm(false);
    onNotify(`Đã thêm môn ${entry.courseCode} — ${entry.name}`);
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
      const next = courses.map((c) => {
        const prop = byId.get(c.id);
        if (!prop || c.locked || c.status === "official") return c;
        return {
          ...c,
          status: "projected" as const,
          manualFinal10: round1(clampScore10(prop.targetScore10)),
        };
      });
      setCourses(next);
      persistProfile(next, targetGpa4);
      onNotify(`Đã áp dụng "${planTitle}" cho ${appliedCount} môn dự kiến (giữ nguyên môn đã khóa).`);
    },
    [courses, persistProfile, targetGpa4, onNotify]
  );

  async function runTranscriptImport(file: File, allowAi: boolean) {
    setImporting(true);
    setImportError(null);
    setImportConsentFile(null);
    setImportConsentNotice(null);

    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("allowAi", allowAi ? "true" : "false");
      const res = await fetch("/api/gpa/import", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setImportError(data.error || `Không thể đọc tệp bảng điểm (HTTP ${res.status}).`);
        return;
      }
      if (data.status === "ai_consent_required") {
        setImportConsentFile(file);
        setImportConsentNotice(data.notice);
        return;
      }
      if (data.status === "preview" && Array.isArray(data.courses)) {
        setImportPreview(data.courses as TranscriptImportRow[]);
      }
    } catch {
      setImportError("Lỗi kết nối khi đọc tệp bảng điểm.");
    } finally {
      setImporting(false);
    }
  }

  function handleCommitTranscriptPreview() {
    if (!importPreview || importPreview.length === 0) return;
    const existingKeys = new Set(
      courses.map((c) => `${c.semester.trim()}::${normalizeCode(c.courseCode)}::${normalizeCode(c.classCode)}`)
    );
    const added: UitCourseRecord[] = [];
    for (const row of importPreview) {
      const key = `${row.semester.trim()}::${normalizeCode(row.courseCode)}::${normalizeCode(row.classCode)}`;
      if (existingKeys.has(key)) continue;
      existingKeys.add(key);
      added.push({
        id: makeId("imp"),
        semester: row.semester.trim() || "HK hiện tại",
        courseCode: row.courseCode.trim().toUpperCase(),
        classCode: row.classCode?.trim().toUpperCase() || undefined,
        name: row.name.trim(),
        credits: Math.max(1, Math.min(10, Math.round(row.credits || 3))),
        status: row.status,
        locked: row.status === "official",
        excludedFromGpa: Boolean(row.excludedFromGpa),
        weights: { ...DEFAULT_UIT_WEIGHTS },
        scores: {
          qt: row.qt,
          gk: row.gk,
          th: row.th,
          da: row.da,
          ck: row.ck,
        },
        manualFinal10: row.total10,
      });
    }
    const next = [...courses, ...added];
    setCourses(next);
    persistProfile(next, targetGpa4);
    setImportPreview(null);
    onNotify(`Đã nhập ${added.length} môn vào Thiên Đạo Học Phủ (chống trùng tự động).`);
  }

  function handlePanelPaste(e: React.ClipboardEvent) {
    // Allow Ctrl+V image paste directly into Grades tab to import transcript!
    if (subTab !== "grades") return;
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith("image/")) {
        const file = items[i].getAsFile();
        if (file) {
          e.preventDefault();
          void runTranscriptImport(file, false);
          return;
        }
      }
    }
  }

  const activeScopeOfficial =
    scope === "cumulative"
      ? report.officialCumulative
      : report.semesters.find((s) => s.semester === scope)?.official ?? report.officialCumulative;
  const activeScopeProjected =
    scope === "cumulative"
      ? report.projectedCumulative
      : report.semesters.find((s) => s.semester === scope)?.projected ?? report.projectedCumulative;

  return (
    <section
      className="academy-hall surface"
      id="academy-hall-section"
      onPaste={handlePanelPaste}
    >
      {/* Header + Sub-tabs */}
      <div className="academy-header">
        <div className="academy-title-row">
          <span className="academy-emblem" aria-hidden="true">
            <GraduationCap size={20} />
          </span>
          <div>
            <h2 className="academy-title">Thiên Đạo Học Phủ — UIT GPA & AI Quân Sư</h2>
            <p className="academy-subtitle">
              Tính GPA theo Quy chế UIT (790/QĐ-ĐHCNTT) · Trọng số tín chỉ chuẩn · Tối ưu mục tiêu & Cố vấn AI
            </p>
          </div>
        </div>

        <div className="academy-subtabs" role="tablist" aria-label="Chức năng Học Phủ">
          <button
            type="button"
            role="tab"
            aria-selected={subTab === "grades"}
            className={`academy-subtab ${subTab === "grades" ? "is-active" : ""}`}
            onClick={() => setSubTab("grades")}
            id="tab-academy-grades"
          >
            <Calculator size={14} />
            Bảng điểm ({courses.length})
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

      {/* Top KPI Summary Strip */}
      <div className="academy-kpi-grid">
        <div className="academy-kpi-card">
          <span className="academy-kpi-label">GPA Chính Thức (Hệ 4)</span>
          <strong className="academy-kpi-val font-mono" id="kpi-official-gpa4">
            {activeScopeOfficial.gpa4.toFixed(2)}
          </strong>
          <span className="academy-kpi-meta">
            Hệ 10: {activeScopeOfficial.gpa10.toFixed(2)} · {activeScopeOfficial.classification} ·{" "}
            {activeScopeOfficial.creditsPassed}/{activeScopeOfficial.creditsAttempted} TC đạt
          </span>
        </div>

        <div className="academy-kpi-card is-accent">
          <span className="academy-kpi-label">GPA Dự Kiến (Hệ 4)</span>
          <strong className="academy-kpi-val font-mono" id="kpi-projected-gpa4">
            {activeScopeProjected.gpa4.toFixed(2)}
          </strong>
          <span className="academy-kpi-meta">
            Hệ 10: {activeScopeProjected.gpa10.toFixed(2)} · {activeScopeProjected.classification}
          </span>
        </div>

        <div className="academy-kpi-card">
          <span className="academy-kpi-label">Trần GPA Tối Đa</span>
          <strong className="academy-kpi-val font-mono" id="kpi-max-gpa4">
            {optimizer.maxPossibleGpa4.toFixed(2)}
          </strong>
          <span className="academy-kpi-meta">
            {optimizer.gapToTarget <= 0
              ? `Đạt mục tiêu ${targetGpa4.toFixed(2)}`
              : `Còn cách mục tiêu +${optimizer.gapToTarget.toFixed(2)}`}
          </span>
        </div>

        <div className={`academy-kpi-card ${optimizer.feasible ? "is-feasible" : "is-infeasible"}`}>
          <span className="academy-kpi-label">Mục Tiêu GPA ({scope === "cumulative" ? "Tích lũy" : scope})</span>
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
            <span className={`academy-feas-pill ${optimizer.feasible ? "is-ok" : "is-no"}`}>
              {optimizer.feasible ? "Khả thi" : "Bất khả thi"}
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
            <option value="cumulative">Tích lũy toàn khóa (CGPA — giữ điểm cao nhất khi học lại/cải thiện)</option>
            {semesterOptions.map((s) => (
              <option key={s} value={s}>
                Học kỳ: {s}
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
            Quy chế UIT: Điểm học phần làm tròn 1 chữ số thập phân · Đạt ≥ 5.0 (C / 2.0) · Dưới 5.0 không đạt (không tính TC tích lũy) · GPA tính theo trọng số tín chỉ, không lấy hệ 10 × 0.4.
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
              accept=".xlsx,.xls,.csv,.pdf,.png,.jpg,.jpeg,.webp"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void runTranscriptImport(f, false);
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
              {importing ? "Đang đọc bảng điểm..." : "Nhập bảng điểm (Excel/PDF/Ảnh · Ctrl+V)"}
            </button>
          </div>

          {/* AI Consent for Image/PDF Transcript */}
          {importConsentFile && importConsentNotice && (
            <div className="smart-cal-banner is-warning" role="alert">
              <div className="smart-banner-head">
                <ShieldAlert size={15} />
                <strong>Xác nhận gửi ảnh/PDF bảng điểm đến Gemini AI</strong>
              </div>
              <p className="smart-banner-text">{importConsentNotice}</p>
              <div className="smart-banner-actions">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => void runTranscriptImport(importConsentFile, true)}
                >
                  <Sparkles size={13} />
                  Đồng ý trích xuất
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setImportConsentFile(null);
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

          {/* Transcript Import Preview */}
          {importPreview && (
            <div className="academy-import-preview" id="academy-import-preview">
              <div className="smart-review-head">
                <strong>Xem trước {importPreview.length} môn trích xuất từ bảng điểm</strong>
                <span className="smart-review-meta">
                  Kiểm tra lại mã môn, tín chỉ và điểm trước khi thêm vào Học Phủ.
                </span>
              </div>
              <div className="academy-preview-list">
                {importPreview.map((row, idx) => (
                  <div className="academy-preview-row" key={idx}>
                    <input
                      type="text"
                      className="input font-mono academy-mini-in"
                      value={row.courseCode}
                      onChange={(e) =>
                        setImportPreview((prev) =>
                          prev
                            ? prev.map((r, i) => (i === idx ? { ...r, courseCode: e.target.value } : r))
                            : null
                        )
                      }
                    />
                    <input
                      type="text"
                      className="input academy-mini-name"
                      value={row.name}
                      onChange={(e) =>
                        setImportPreview((prev) =>
                          prev
                            ? prev.map((r, i) => (i === idx ? { ...r, name: e.target.value } : r))
                            : null
                        )
                      }
                    />
                    <input
                      type="number"
                      min={1}
                      max={10}
                      className="input font-mono academy-mini-cr"
                      value={row.credits}
                      onChange={(e) =>
                        setImportPreview((prev) =>
                          prev
                            ? prev.map((r, i) =>
                                i === idx ? { ...r, credits: Number(e.target.value) || 3 } : r
                              )
                            : null
                        )
                      }
                    />
                    <span className="font-mono academy-preview-score">
                      {row.total10 !== null ? `TK: ${row.total10.toFixed(1)}` : "Chưa có TK"}
                    </span>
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
                  </div>
                ))}
              </div>
              <div className="smart-banner-actions">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={handleCommitTranscriptPreview}
                  id="btn-academy-confirm-import"
                >
                  <CheckCircle2 size={14} />
                  Lưu {importPreview.length} môn vào Học Phủ
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setImportPreview(null)}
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

          {/* Course List */}
          {visibleCourses.length === 0 ? (
            <div className="academy-empty">
              <p>
                Chưa có môn học nào. Bấm <strong>Thêm môn học</strong> hoặc{" "}
                <strong>Nhập bảng điểm (Excel/PDF/Ảnh · Ctrl+V)</strong> để bắt đầu tính GPA UIT & tối ưu mục tiêu!
              </p>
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
                          <strong>{ev?.letter ?? "—"}</strong>
                          <small>{ev?.point4 !== null && ev?.point4 !== undefined ? ev.point4.toFixed(1) : ""}</small>
                        </div>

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
                        <div className="academy-comp-footer">
                          <span>
                            Tổng trọng số: <strong>{ev?.weightTotal ?? 100}%</strong> · Điểm tối đa còn đạt được:{" "}
                            <strong>{ev?.maxReachable10.toFixed(1)}</strong> · Cuối kỳ tối thiểu để qua môn (≥5.0):{" "}
                            <strong>
                              {ev?.minFinalForPass !== null && ev?.minFinalForPass !== undefined
                                ? ev.minFinalForPass.toFixed(1)
                                : "Không thể / Không có CK"}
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

      {/* ==================== TAB 2: GPA TARGET OPTIMIZER ==================== */}
      {subTab === "optimizer" && (
        <div className="academy-optimizer-pane" id="academy-optimizer-pane">
          <div className={`smart-cal-banner ${optimizer.feasible ? "is-success" : "is-error"}`}>
            <div className="smart-banner-head">
              {optimizer.feasible ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
              <strong>{optimizer.reason}</strong>
            </div>
          </div>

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
                      <strong>{plan.achievedGpa4.toFixed(2)}</strong>
                      <small>{plan.meetsTarget ? "Đạt mục tiêu" : "Tối đa khả thi"}</small>
                    </div>
                  </div>

                  <div className="academy-plan-table">
                    {plan.proposals.map((p) => (
                      <div className="academy-plan-row" key={p.courseId}>
                        <span className="exam-code-badge font-mono">{p.courseCode}</span>
                        <span className="academy-plan-cname">
                          {p.name} ({p.credits} TC)
                        </span>
                        <span className="font-mono">
                          <strong>{p.targetScore10.toFixed(1)}</strong> ({p.targetLetter})
                        </span>
                        <span className="font-mono academy-plan-ck">
                          {p.requiredFinalScore !== null
                            ? p.feasibleFinal
                              ? `CK ≥ ${p.requiredFinalScore.toFixed(1)}`
                              : `CK > 10`
                            : "—"}
                        </span>
                      </div>
                    ))}
                  </div>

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

      {/* ==================== TAB 3: AI QUÂN SƯ ==================== */}
      {subTab === "advisor" && (
        <AiAdvisorChat
          userId={user.id}
          courses={courses}
          targetGpa4={targetGpa4}
          scope={scope}
          onApplyPlan={handleApplyPlan}
        />
      )}
    </section>
  );
});
