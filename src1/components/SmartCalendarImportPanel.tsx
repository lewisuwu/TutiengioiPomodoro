"use client";

import React, { useRef, useState } from "react";
import type { ExamDeadlineItem } from "@/lib/realms";
import type {
  MatchPlanResult,
  MergeSummary,
  PlannedCalendarItem,
} from "@/lib/smartCalendarMatcher";
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  FileSpreadsheet,
  FileText,
  Info,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { SubjectBadgeIcon } from "./SubjectBadgeIcon";

const ACCEPT_ATTR =
  ".xlsx,.xls,.csv,.pdf,.png,.jpg,.jpeg,.webp,application/pdf,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,image/png,image/jpeg,image/webp";

const MAX_CLIENT_BYTES = 4 * 1024 * 1024;

interface SmartCalendarImportPanelProps {
  initialEnrolledCoursesText?: string;
  onSavedDeadlines: (next: ExamDeadlineItem[], enrolledText?: string) => void;
}

interface AiConsentPrompt {
  notice: string;
  filesNeedingAi: Array<{ name: string; reason: string }>;
  pendingAutoCommit: boolean;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatVnDateFull(iso: string): string {
  const parts = iso.split("-");
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export const SmartCalendarImportPanel = React.memo(function SmartCalendarImportPanel({
  initialEnrolledCoursesText = "",
  onSavedDeadlines,
}: SmartCalendarImportPanelProps) {
  const [scheduleFile, setScheduleFile] = useState<File | null>(null);
  const [coursesFile, setCoursesFile] = useState<File | null>(null);
  const [manualCoursesText, setManualCoursesText] = useState(initialEnrolledCoursesText);

  const [dragZone, setDragZone] = useState<"schedule" | "courses" | null>(null);
  const [processing, setProcessing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [aiConsent, setAiConsent] = useState<AiConsentPrompt | null>(null);
  const [reviewPlan, setReviewPlan] = useState<MatchPlanResult | null>(null);
  const [reviewMeta, setReviewMeta] = useState<MergeSummary | null>(null);
  const [editedClassCodes, setEditedClassCodes] = useState<Record<string, string>>({});
  const [selectedAmbiguous, setSelectedAmbiguous] = useState<Record<string, string>>({});
  const [confirmedMap, setConfirmedMap] = useState<Record<string, boolean>>({});
  const [confirmClassEdits, setConfirmClassEdits] = useState<Record<string, string>>({});

  const [summary, setSummary] = useState<MergeSummary | null>(null);
  const [summaryKind, setSummaryKind] = useState<"committed" | "no_changes" | null>(null);
  const [invalidPreview, setInvalidPreview] = useState<
    Array<{ rowNumber: number; sheetName?: string; reason: string; rawText?: string }>
  >([]);

  const scheduleInputRef = useRef<HTMLInputElement | null>(null);
  const coursesInputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  function pickFile(target: "schedule" | "courses", file: File | null | undefined) {
    if (!file) return;
    setErrorMsg(null);
    setSummary(null);
    setSummaryKind(null);
    setAiConsent(null);
    setReviewPlan(null);

    if (file.size === 0) {
      setErrorMsg(`Tệp "${file.name}" đang trống (0 byte).`);
      return;
    }
    if (file.size > MAX_CLIENT_BYTES) {
      setErrorMsg(`Tệp "${file.name}" vượt quá giới hạn 4 MB.`);
      return;
    }

    if (target === "schedule") setScheduleFile(file);
    else setCoursesFile(file);
  }

  function handleCancelRequest() {
    abortRef.current?.abort();
    abortRef.current = null;
    setProcessing(false);
    setStatusMessage(null);
  }

  function hydrateReviewState(plan: MatchPlanResult, meta: MergeSummary | null) {
    setReviewPlan(plan);
    setReviewMeta(meta);
    const nextEdits: Record<string, string> = {};
    for (const c of plan.enrolledClasses) {
      nextEdits[c.id] = c.classCode;
    }
    setEditedClassCodes(nextEdits);

    const initAmb: Record<string, string> = {};
    for (const grp of plan.ambiguousGroups) {
      if (grp.options[0]) initAmb[grp.groupId] = grp.options[0].tempId;
    }
    setSelectedAmbiguous(initAmb);

    const initCfm: Record<string, boolean> = {};
    const initCls: Record<string, string> = {};
    for (const item of plan.needsConfirmation) {
      initCfm[item.tempId] = false;
      initCls[item.tempId] = item.classCode ?? "";
    }
    setConfirmedMap(initCfm);
    setConfirmClassEdits(initCls);
    setInvalidPreview(plan.invalidRows ?? []);
  }

  async function runImport(opts: {
    allowAi: boolean;
    autoCommit: boolean;
    overrideClasses?: Array<{ classCode: string; courseCode?: string; name?: string; sourceLabel?: string }>;
  }) {
    if (!scheduleFile || processing) return;

    setProcessing(true);
    setErrorMsg(null);
    setSummary(null);
    setSummaryKind(null);
    setInvalidPreview([]);
    setAiConsent(null);
    if (!opts.overrideClasses) setReviewPlan(null);
    setStatusMessage(
      opts.overrideClasses
        ? "Đang đối chiếu lại mã lớp đã chỉnh sửa (0 AI quota)..."
        : opts.allowAi
          ? "Đang trích xuất mã lớp bằng Gemini AI & đối chiếu chính xác..."
          : "Đang đọc bảng lịch thi & đối chiếu theo Mã lớp học phần..."
    );

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const fd = new FormData();
      fd.append("scheduleFile", scheduleFile);
      if (coursesFile && !opts.overrideClasses) fd.append("coursesFile", coursesFile);
      fd.append("manualCoursesText", manualCoursesText);
      if (opts.overrideClasses) {
        fd.append("overrideClassesJson", JSON.stringify(opts.overrideClasses));
      }
      fd.append("allowAi", opts.allowAi ? "true" : "false");
      fd.append("autoCommit", opts.autoCommit ? "true" : "false");

      const res = await fetch("/api/smart-calendar/import", {
        method: "POST",
        body: fd,
        signal: controller.signal,
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setErrorMsg(data.error || `Lỗi xử lý tài liệu (HTTP ${res.status}).`);
        if (Array.isArray(data.invalidRows)) {
          setInvalidPreview(data.invalidRows);
        }
        return;
      }

      if (data.status === "ai_consent_required") {
        setAiConsent({
          notice: data.notice,
          filesNeedingAi: Array.isArray(data.filesNeedingAi) ? data.filesNeedingAi : [],
          pendingAutoCommit: opts.autoCommit,
        });
        return;
      }

      if (data.status === "committed") {
        if (Array.isArray(data.deadlines)) {
          onSavedDeadlines(data.deadlines, manualCoursesText.trim() || undefined);
        }
        setSummary(data.summary ?? null);
        setSummaryKind("committed");
        setReviewPlan(null);
        setInvalidPreview(Array.isArray(data.invalidRows) ? data.invalidRows : []);
        return;
      }

      if (data.status === "no_changes") {
        setSummary(data.summary ?? null);
        setSummaryKind("no_changes");
        setReviewPlan(null);
        setInvalidPreview(Array.isArray(data.invalidRows) ? data.invalidRows : []);
        return;
      }

      if (data.status === "needs_review" && data.plan) {
        hydrateReviewState(data.plan as MatchPlanResult, data.summary ?? null);
      }
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        setStatusMessage("Đã hủy thao tác đọc tài liệu.");
      } else {
        setErrorMsg("Không thể kết nối đến máy chủ. Vui lòng thử lại.");
      }
    } finally {
      abortRef.current = null;
      setProcessing(false);
      setStatusMessage(null);
    }
  }

  function handleRematchEditedClasses() {
    if (!reviewPlan || processing) return;
    const updatedList = reviewPlan.enrolledClasses.map((c) => ({
      classCode: (editedClassCodes[c.id] ?? c.classCode).trim(),
      courseCode: c.courseCode,
      name: c.name,
      sourceLabel: c.sourceLabel,
    }));
    void runImport({
      allowAi: false,
      autoCommit: false,
      overrideClasses: updatedList,
    });
  }

  async function handleCommitReview() {
    if (!reviewPlan || processing) return;

    const chosen: PlannedCalendarItem[] = [...reviewPlan.readyItems];
    for (const grp of reviewPlan.ambiguousGroups) {
      const pickedId = selectedAmbiguous[grp.groupId];
      const match = grp.options.find((o) => o.tempId === pickedId);
      if (match) chosen.push(match);
    }
    for (const item of reviewPlan.needsConfirmation) {
      if (confirmedMap[item.tempId]) {
        const editedClass = (confirmClassEdits[item.tempId] ?? "").trim().toUpperCase();
        chosen.push({
          ...item,
          classCode: editedClass || undefined,
          kind: editedClass || item.courseCode ? "exam" : "event",
        });
      }
    }

    if (chosen.length === 0) {
      setErrorMsg(
        "Chưa có lịch thi nào khớp mã lớp để lưu. Hãy sửa lại mã lớp bị đọc sai rồi bấm Đối chiếu lại."
      );
      return;
    }

    setProcessing(true);
    setErrorMsg(null);
    setStatusMessage("Đang lưu lịch khớp mã lớp vào cơ sở dữ liệu...");

    try {
      const res = await fetch("/api/smart-calendar/commit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: chosen,
          enrolledCoursesText: manualCoursesText,
          matchedClassCount: reviewPlan.enrolledClasses.filter((c) => c.matched).length,
          unmatchedClassCount: reviewPlan.unmatchedEnrolledClasses.length,
          unmatchedScheduleCount: reviewPlan.unmatchedScheduleCount,
          invalidCount: reviewPlan.invalidRows.length,
          usedAi: reviewMeta?.usedAi ?? false,
          modelUsed: reviewMeta?.modelUsed,
          cacheHit: reviewMeta?.cacheHit ?? false,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.error || "Không thể lưu lịch vào cơ sở dữ liệu.");
        return;
      }
      if (data.status === "no_changes") {
        setSummary(data.summary ?? null);
        setSummaryKind("no_changes");
        setReviewPlan(null);
        setReviewMeta(null);
        return;
      }
      if (Array.isArray(data.deadlines)) {
        onSavedDeadlines(data.deadlines, manualCoursesText.trim() || undefined);
      }
      setSummary(data.summary ?? null);
      setSummaryKind("committed");
      setReviewPlan(null);
      setReviewMeta(null);
    } catch {
      setErrorMsg("Lỗi kết nối khi lưu lịch vào cơ sở dữ liệu.");
    } finally {
      setProcessing(false);
      setStatusMessage(null);
    }
  }

  function handleContainerKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key === "Enter") {
      const target = e.target as HTMLElement | null;
      const isTextarea = target?.tagName === "TEXTAREA";
      if (isTextarea && e.shiftKey) {
        e.stopPropagation();
        return;
      }
      if (target?.tagName === "BUTTON") {
        e.stopPropagation();
        return;
      }
      if (target?.dataset.inlineClassEdit === "1") {
        e.preventDefault();
        e.stopPropagation();
        handleRematchEditedClasses();
        return;
      }
      if (scheduleFile && !processing && !aiConsent && !reviewPlan) {
        e.preventDefault();
        e.stopPropagation();
        void runImport({ allowAi: false, autoCommit: true });
      }
    }
  }

  const totalCommitCandidateCount = reviewPlan
    ? reviewPlan.readyItems.length +
      reviewPlan.ambiguousGroups.filter((g) => Boolean(selectedAmbiguous[g.groupId])).length +
      reviewPlan.needsConfirmation.filter((item) => Boolean(confirmedMap[item.tempId])).length
    : 0;

  return (
    <div
      className="smart-cal-import"
      id="smart-calendar-import-panel"
      onKeyDown={handleContainerKeyDown}
    >
      <div className="smart-cal-grid">
        {/* Zone A: Lịch thi / Sự kiện */}
        <div
          className={`smart-dropzone ${dragZone === "schedule" ? "is-drag" : ""} ${scheduleFile ? "has-file" : ""}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragZone("schedule");
          }}
          onDragLeave={() => setDragZone((z) => (z === "schedule" ? null : z))}
          onDrop={(e) => {
            e.preventDefault();
            setDragZone(null);
            pickFile("schedule", e.dataTransfer.files?.[0]);
          }}
        >
          <div className="smart-dropzone-head">
            <span className="smart-zone-badge">A</span>
            <div>
              <strong className="smart-zone-title">Lịch thi / Sự kiện của trường</strong>
              <p className="smart-zone-sub">
                Excel (.xlsx, .xls), CSV, PDF hoặc ảnh — đọc cột Mã lớp, Tên môn, Ngày, Ca/Giờ, Phòng
              </p>
            </div>
          </div>

          <input
            ref={scheduleInputRef}
            type="file"
            accept={ACCEPT_ATTR}
            className="sr-only"
            id="smart-cal-schedule-input"
            onChange={(e) => {
              pickFile("schedule", e.target.files?.[0]);
              e.target.value = "";
            }}
          />

          {scheduleFile ? (
            <div className="smart-file-chip">
              <FileSpreadsheet size={15} aria-hidden="true" />
              <span className="smart-file-name" title={scheduleFile.name}>
                {scheduleFile.name}
              </span>
              <span className="smart-file-size font-mono">{formatBytes(scheduleFile.size)}</span>
              <button
                type="button"
                className="btn btn-ghost btn-sm smart-chip-btn"
                onClick={() => scheduleInputRef.current?.click()}
                title="Thay thế tệp"
              >
                <RefreshCw size={12} />
                Đổi
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm icon-only-btn"
                onClick={() => {
                  setScheduleFile(null);
                  setAiConsent(null);
                  setReviewPlan(null);
                }}
                title="Xóa tệp đã chọn"
                aria-label="Xóa tệp lịch thi"
              >
                <X size={13} />
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="smart-drop-trigger"
              onClick={() => scheduleInputRef.current?.click()}
            >
              <Upload size={15} aria-hidden="true" />
              <span>Kéo thả hoặc chọn tệp lịch thi (tối đa 4 MB)</span>
            </button>
          )}
        </div>

        {/* Zone B: Danh sách MÃ LỚP HỌC PHẦN đang học */}
        <div
          className={`smart-dropzone ${dragZone === "courses" ? "is-drag" : ""} ${coursesFile ? "has-file" : ""}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragZone("courses");
          }}
          onDragLeave={() => setDragZone((z) => (z === "courses" ? null : z))}
          onDrop={(e) => {
            e.preventDefault();
            setDragZone(null);
            pickFile("courses", e.dataTransfer.files?.[0]);
          }}
        >
          <div className="smart-dropzone-head">
            <span className="smart-zone-badge">B</span>
            <div>
              <strong className="smart-zone-title">Danh sách Mã lớp học phần đang học</strong>
              <p className="smart-zone-sub">
                Khóa đối chiếu chính là <strong>Mã lớp học phần</strong> (giữ nguyên hậu tố). Hỗ trợ Excel/PDF/ảnh hoặc dán trực tiếp.
              </p>
            </div>
          </div>

          <input
            ref={coursesInputRef}
            type="file"
            accept={ACCEPT_ATTR}
            className="sr-only"
            id="smart-cal-courses-input"
            onChange={(e) => {
              pickFile("courses", e.target.files?.[0]);
              e.target.value = "";
            }}
          />

          {coursesFile ? (
            <div className="smart-file-chip">
              <FileText size={15} aria-hidden="true" />
              <span className="smart-file-name" title={coursesFile.name}>
                {coursesFile.name}
              </span>
              <span className="smart-file-size font-mono">{formatBytes(coursesFile.size)}</span>
              <button
                type="button"
                className="btn btn-ghost btn-sm smart-chip-btn"
                onClick={() => coursesInputRef.current?.click()}
                title="Thay thế tệp"
              >
                <RefreshCw size={12} />
                Đổi
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm icon-only-btn"
                onClick={() => setCoursesFile(null)}
                title="Xóa tệp danh sách lớp"
                aria-label="Xóa tệp danh sách lớp"
              >
                <X size={13} />
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="smart-drop-trigger"
              onClick={() => coursesInputRef.current?.click()}
            >
              <Upload size={15} aria-hidden="true" />
              <span>Chọn / kéo thả tệp danh sách lớp đang học</span>
            </button>
          )}

          <textarea
            className="input smart-courses-textarea"
            rows={2}
            placeholder="Hoặc dán Mã lớp học phần (vd: 149201, 251IT3080-01, COMP101.N01)... Nhấn Enter để tự động dò"
            value={manualCoursesText}
            onChange={(e) => setManualCoursesText(e.target.value)}
            aria-label="Nhập hoặc dán danh sách mã lớp học phần đang học"
            id="smart-cal-manual-courses"
          />
        </div>
      </div>

      {/* Primary action bar */}
      <div className="smart-cal-actions">
        <button
          type="button"
          className="btn btn-primary btn-sm smart-cal-run-btn"
          disabled={!scheduleFile || processing}
          onClick={() => void runImport({ allowAi: false, autoCommit: true })}
          id="btn-smart-cal-run"
        >
          {processing ? (
            <>
              <Loader2 size={14} className="spin" />
              Đang xử lý...
            </>
          ) : (
            <>
              <Sparkles size={14} />
              Tự động dò & tạo lịch
            </>
          )}
        </button>

        <button
          type="button"
          className="btn btn-ghost btn-sm"
          disabled={!scheduleFile || processing}
          onClick={() => void runImport({ allowAi: false, autoCommit: false })}
          id="btn-smart-cal-preview"
          title="Xem trước danh sách mã lớp và kết quả đối chiếu trước khi lưu"
        >
          <Eye size={14} />
          Xem trước đối chiếu
        </button>

        {processing && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={handleCancelRequest}
            id="btn-smart-cal-cancel"
          >
            <X size={14} />
            Hủy
          </button>
        )}

        <span className="smart-cal-hint">
          {statusMessage || "Đối chiếu chính xác theo Mã lớp học phần · Không ghép nhầm sang lớp khác."}
        </span>
      </div>

      {/* AI Privacy Consent Banner */}
      {aiConsent && (
        <div className="smart-cal-banner is-warning" role="alert" id="smart-cal-ai-consent">
          <div className="smart-banner-head">
            <ShieldAlert size={16} />
            <strong>Xác nhận gửi tài liệu đến Gemini AI</strong>
          </div>
          <p className="smart-banner-text">{aiConsent.notice}</p>
          {aiConsent.filesNeedingAi.length > 0 && (
            <ul className="smart-banner-list">
              {aiConsent.filesNeedingAi.map((f, i) => (
                <li key={i}>
                  <strong>{f.name}</strong>: {f.reason}
                </li>
              ))}
            </ul>
          )}
          <div className="smart-banner-actions">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() =>
                void runImport({ allowAi: true, autoCommit: aiConsent.pendingAutoCommit })
              }
              disabled={processing}
              id="btn-smart-cal-confirm-ai"
            >
              <Sparkles size={14} />
              Đồng ý đọc bằng Gemini AI
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setAiConsent(null)}
            >
              Hủy
            </button>
          </div>
        </div>
      )}

      {/* Error Banner */}
      {errorMsg && (
        <div className="smart-cal-banner is-error" role="alert" id="smart-cal-error">
          <div className="smart-banner-head">
            <AlertTriangle size={16} />
            <strong>Không thể hoàn tất nhập lịch</strong>
          </div>
          <p className="smart-banner-text">{errorMsg}</p>
        </div>
      )}

      {/* Rich Class-Code Preview & Inline Edit Panel */}
      {reviewPlan && (
        <div className="smart-cal-review" id="smart-cal-review-panel">
          <div className="smart-review-head">
            <div className="smart-banner-head">
              <strong>Xem trước đối chiếu theo Mã lớp học phần</strong>
              {reviewMeta && (
                <span className="smart-engine-pill">
                  {reviewMeta.usedAi
                    ? reviewMeta.cacheHit
                      ? `Gemini AI · Cache (${reviewMeta.modelUsed ?? "flash-lite"})`
                      : `Gemini AI (${reviewMeta.modelUsed ?? "flash-lite"})`
                    : "Thuật toán nội bộ (0 AI quota)"}
                </span>
              )}
            </div>
            <span className="smart-review-meta">
              Đã quét {reviewPlan.totalScheduleRows} dòng lịch thi (File A) ·{" "}
              {reviewPlan.enrolledClasses.filter((c) => c.matched).length}/
              {reviewPlan.enrolledClasses.length} mã lớp khớp ·{" "}
              {reviewPlan.readyItems.length} lịch sẵn sàng lưu
            </span>
          </div>

          {/* 1. Enrolled Class Codes Read from File B (with inline edit) */}
          {reviewPlan.enrolledClasses.length > 0 && (
            <div className="smart-review-group" id="smart-review-enrolled-classes">
              <div className="smart-review-group-title">
                <span>Danh sách Mã lớp đọc được từ File B ({reviewPlan.enrolledClasses.length})</span>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm smart-chip-btn"
                  onClick={handleRematchEditedClasses}
                  disabled={processing}
                  id="btn-smart-cal-rematch"
                >
                  <RefreshCw size={12} />
                  Đối chiếu lại
                </button>
              </div>
              <div className="smart-enrolled-list">
                {reviewPlan.enrolledClasses.map((cls) => (
                  <div
                    key={cls.id}
                    className={`smart-enrolled-row ${cls.matched ? "is-matched" : "is-unmatched"}`}
                  >
                    <span className={`smart-match-pill ${cls.matched ? "is-ok" : "is-miss"}`}>
                      {cls.matched ? "Khớp" : "Chưa khớp"}
                    </span>
                    <input
                      type="text"
                      className="input font-mono smart-inline-class-input"
                      data-inline-class-edit="1"
                      value={editedClassCodes[cls.id] ?? ""}
                      placeholder="Nhập chính xác mã lớp..."
                      aria-label={`Sửa mã lớp ${cls.classCode || cls.courseCode || cls.id}`}
                      onChange={(e) =>
                        setEditedClassCodes((prev) => ({ ...prev, [cls.id]: e.target.value }))
                      }
                    />
                    {cls.courseCode && (
                      <span className="exam-code-badge font-mono">{cls.courseCode}</span>
                    )}
                    {cls.name && <span className="smart-enrolled-name">{cls.name}</span>}
                    {!cls.matched && cls.reason && (
                      <p className="smart-enrolled-reason">{cls.reason}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 2. Matched Schedule Preview from File A */}
          <div className="smart-review-group" id="smart-review-matched-list">
            <div className="smart-review-group-title">
              <span>Lịch thi khớp mã lớp & sự kiện sẽ lưu ({reviewPlan.readyItems.length})</span>
            </div>
            {reviewPlan.readyItems.length > 0 ? (
              <div className="smart-matched-preview-list">
                {reviewPlan.readyItems.map((item) => (
                  <div className="smart-matched-row" key={item.tempId}>
                    <SubjectBadgeIcon
                      courseCode={item.courseCode}
                      name={item.name}
                      kind={item.kind}
                      size={14}
                    />
                    {item.classCode && (
                      <span className="exam-meta-chip font-mono">Lớp {item.classCode}</span>
                    )}
                    {item.courseCode && (
                      <span className="exam-code-badge font-mono">{item.courseCode}</span>
                    )}
                    <strong className="smart-matched-name">{item.name}</strong>
                    <span className="font-mono smart-matched-meta">
                      {formatVnDateFull(item.date)}
                      {item.examTime ? ` · ${item.examTime}` : ""}
                      {item.room ? ` · Phòng ${item.room}` : ""}
                      {item.examFormat ? ` · ${item.examFormat}` : ""}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="smart-review-reason">
                Chưa có lịch thi nào khớp chính xác mã lớp. Hãy kiểm tra lại mã lớp ở mục trên, chỉnh sửa ký tự/hậu tố bị sai rồi bấm <strong>Đối chiếu lại</strong>.
              </p>
            )}
          </div>

          {/* 3. Ambiguous multi-room sessions for same exact classCode */}
          {reviewPlan.ambiguousGroups.map((grp) => (
            <div className="smart-review-group" key={grp.groupId}>
              <div className="smart-review-group-title">
                <SubjectBadgeIcon courseCode={grp.courseCode} name={grp.courseName} kind="exam" />
                <span className="exam-meta-chip font-mono">Lớp {grp.classCode}</span>
                {grp.courseCode && (
                  <span className="exam-code-badge font-mono">{grp.courseCode}</span>
                )}
                <span>{grp.courseName}</span>
                <small>(Chọn đúng phòng/ca thi)</small>
              </div>
              <div className="smart-review-options">
                {grp.options.map((opt) => (
                  <label className="smart-review-option" key={opt.tempId}>
                    <input
                      type="radio"
                      name={grp.groupId}
                      checked={selectedAmbiguous[grp.groupId] === opt.tempId}
                      onChange={() =>
                        setSelectedAmbiguous((prev) => ({ ...prev, [grp.groupId]: opt.tempId }))
                      }
                    />
                    <span className="font-mono">{formatVnDateFull(opt.date)}</span>
                    {opt.examTime && <span>· {opt.examTime}</span>}
                    {opt.room && <span className="exam-meta-chip">Phòng {opt.room}</span>}
                  </label>
                ))}
              </div>
            </div>
          ))}

          {/* 4. Rows missing classCode in File A requiring explicit confirmation */}
          {reviewPlan.needsConfirmation.map((item) => (
            <div className="smart-review-confirm-row" key={item.tempId}>
              <label className="smart-review-check">
                <input
                  type="checkbox"
                  checked={Boolean(confirmedMap[item.tempId])}
                  onChange={(e) =>
                    setConfirmedMap((prev) => ({ ...prev, [item.tempId]: e.target.checked }))
                  }
                />
                <span>
                  <strong>{item.name}</strong> ({formatVnDateFull(item.date)}
                  {item.room ? ` · Phòng ${item.room}` : ""})
                </span>
              </label>
              <p className="smart-review-reason">{item.confirmReason}</p>
              <input
                type="text"
                className="input smart-review-code-input font-mono"
                placeholder="Nhập mã lớp học phần nếu là kỳ thi (để trống = sự kiện)"
                value={confirmClassEdits[item.tempId] ?? ""}
                onChange={(e) =>
                  setConfirmClassEdits((prev) => ({ ...prev, [item.tempId]: e.target.value }))
                }
              />
            </div>
          ))}

          <div className="smart-banner-actions">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => void handleCommitReview()}
              disabled={processing || totalCommitCandidateCount === 0}
              id="btn-smart-cal-commit-review"
            >
              <CheckCircle2 size={14} />
              Xác nhận & Lưu {totalCommitCandidateCount} lịch vào Học Lịch
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setReviewPlan(null)}
            >
              Đóng
            </button>
          </div>
        </div>
      )}

      {/* Result Banner — NEVER shows green success when createdCount===0 && updatedCount===0 */}
      {summary && summaryKind === "committed" && (
        <div className="smart-cal-banner is-success" role="status" id="smart-cal-summary">
          <div className="smart-banner-head">
            <CheckCircle2 size={16} />
            <strong>Đã đồng bộ Thiên Đạo Học Lịch vào cơ sở dữ liệu</strong>
            <span className="smart-engine-pill">
              {summary.usedAi
                ? summary.cacheHit
                  ? `Gemini AI · Cache (${summary.modelUsed ?? "flash-lite"})`
                  : `Gemini AI (${summary.modelUsed ?? "flash-lite"})`
                : "Thuật toán nội bộ (0 AI quota)"}
            </span>
          </div>
          <div className="smart-summary-stats">
            <span>Mới thêm: <strong>{summary.createdCount}</strong></span>
            <span>Cập nhật: <strong>{summary.updatedCount}</strong></span>
            <span>Trùng lặp: <strong>{summary.duplicateCount}</strong></span>
            <span>Lớp khớp: <strong>{summary.matchedClassCount}</strong></span>
            <span>Lớp chưa khớp: <strong>{summary.unmatchedClassCount}</strong></span>
            <span>Dòng khác lớp (bỏ qua): <strong>{summary.unmatchedScheduleCount}</strong></span>
            <span>Dòng lỗi: <strong>{summary.invalidCount}</strong></span>
          </div>
          {invalidPreview.length > 0 && (
            <details className="smart-invalid-details">
              <summary>Xem chi tiết {invalidPreview.length} dòng bị bỏ qua / lỗi định dạng</summary>
              <ul>
                {invalidPreview.map((r, idx) => (
                  <li key={idx}>
                    {r.sheetName ? `[${r.sheetName}] ` : ""}Dòng {r.rowNumber}: {r.reason}
                    {r.rawText ? ` (${r.rawText})` : ""}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}

      {summary && summaryKind === "no_changes" && (
        <div className="smart-cal-banner is-warning" role="status" id="smart-cal-no-changes">
          <div className="smart-banner-head">
            <Info size={16} />
            <strong>Không có lịch mới nào được thêm hoặc cập nhật</strong>
            <span className="smart-engine-pill">
              {summary.usedAi
                ? `Gemini AI (${summary.modelUsed ?? "flash-lite"})`
                : "Thuật toán nội bộ (0 AI quota)"}
            </span>
          </div>
          <p className="smart-banner-text">
            {summary.duplicateCount > 0
              ? `Tất cả ${summary.duplicateCount} lịch khớp mã lớp đã tồn tại trong Thiên Đạo Học Lịch với thông tin giống hệt.`
              : "Không tìm thấy lịch thi mới nào khớp mã lớp để đồng bộ."}
          </p>
          <div className="smart-summary-stats">
            <span>Mới thêm: <strong>0</strong></span>
            <span>Cập nhật: <strong>0</strong></span>
            <span>Trùng lặp: <strong>{summary.duplicateCount}</strong></span>
            <span>Lớp khớp: <strong>{summary.matchedClassCount}</strong></span>
            <span>Lớp chưa khớp: <strong>{summary.unmatchedClassCount}</strong></span>
          </div>
        </div>
      )}
    </div>
  );
});
