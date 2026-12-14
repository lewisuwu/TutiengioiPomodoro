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
  FileSpreadsheet,
  FileText,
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
  preview: boolean;
  notice: string;
  filesNeedingAi: Array<{ name: string; reason: string }>;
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

function ImagePreview({ file }: { file: File }) {
  const [url, setUrl] = useState("");
  React.useEffect(() => {
    if (!file.type.startsWith("image/")) return;
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);
  return url && file.type.startsWith("image/") ? (
    <a href={url} target="_blank" rel="noopener noreferrer" aria-label="Xem ảnh">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt="Xem" width={48} height={40} style={{ objectFit: "contain" }} />
      Xem
    </a>
  ) : null;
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
  const [selectedAmbiguous, setSelectedAmbiguous] = useState<Record<string, string>>({});
  const [confirmedMap, setConfirmedMap] = useState<Record<string, boolean>>({});
  const [confirmCodeEdits, setConfirmCodeEdits] = useState<Record<string, string>>({});

  const [summary, setSummary] = useState<MergeSummary | null>(null);
  const [invalidPreview, setInvalidPreview] = useState<
    Array<{ rowNumber: number; sheetName?: string; reason: string; rawText?: string }>
  >([]);

  const scheduleInputRef = useRef<HTMLInputElement | null>(null);
  const coursesInputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [comparison, setComparison] = useState<{ matchedCodes: string[]; unmatchedCodes: string[] } | null>(null);

  function resetResult() {
    setSummary(null);
    setComparison(null);
    setReviewPlan(null);
    setAiConsent(null);
    setErrorMsg(null);
  }

  function paste(e: React.ClipboardEvent<HTMLDivElement>, zone: "schedule" | "courses") {
    if (processing || (e.target as HTMLElement).closest("input,textarea,[contenteditable]")) return;
    const text = e.clipboardData.getData("text/plain");
    const image = Array.from(e.clipboardData.items).find(i => i.type.startsWith("image/"))?.getAsFile()
      ?? Array.from(e.clipboardData.files).find(f => f.type.startsWith("image/"));
    if (!image && !text.trim()) return;
    e.preventDefault();
    e.currentTarget.focus();
    // Excel may supply a bitmap as well as TSV. Prefer the lossless table.
    if (image && !text.includes("\t")) pickFile(zone, image);
    else if (zone === "courses" && text.length <= 12000) {
      resetResult();
      setCoursesFile(null);
      setManualCoursesText(text);
    } else {
      pickFile(zone, new File([text], zone + ".csv", { type: "text/csv" }));
    }
  }

  function pickFile(target: "schedule" | "courses", file: File | null | undefined) {
    if (!file || processing) return;
    resetResult();

    if (file.size === 0) {
      setErrorMsg(`Tệp "${file.name}" đang trống (0 byte).`);
      return;
    }
    if (file.size > MAX_CLIENT_BYTES) {
      setErrorMsg(`Tệp "${file.name}" vượt quá giới hạn 4 MB.`);
      return;
    }

    if (target === "schedule") setScheduleFile(file);
    else {
      setCoursesFile(file);
      setManualCoursesText("");
    }
  }

  function handleCancelRequest() {
    abortRef.current?.abort();
    abortRef.current = null;
    setProcessing(false);
    setStatusMessage(null);
  }

  async function runImport(allowAi: boolean, preview = false) {
    if (!scheduleFile || processing) return;

    setProcessing(true);
    setErrorMsg(null);
    setSummary(null);
    setComparison(null);
    setInvalidPreview([]);
    setAiConsent(null);
    setReviewPlan(null);
    setStatusMessage(
      allowAi
        ? "Đang trích xuất bằng Gemini AI & đối chiếu mã lớp..."
        : "Đang đọc tài liệu & đối chiếu mã lớp..."
    );

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const fd = new FormData();
      fd.append("scheduleFile", scheduleFile);
      if (coursesFile) fd.append("coursesFile", coursesFile);
      fd.append("manualCoursesText", manualCoursesText);
      fd.append("allowAi", allowAi ? "true" : "false");
      fd.append("autoCommit", preview ? "false" : "true");

      const res = await fetch("/api/smart-calendar/import", {
        method: "POST",
        body: fd,
        signal: controller.signal,
      });

      const data = await res.json().catch(() => ({}));
      if (controller.signal.aborted) return;

      if (!res.ok) {
        setErrorMsg(data.error || `Lỗi xử lý tài liệu (HTTP ${res.status}).`);
        if (Array.isArray(data.invalidRows)) {
          setInvalidPreview(data.invalidRows);
        }
        return;
      }

      if (data.status === "ai_consent_required") {
        setAiConsent({
          preview,
          notice: data.notice,
          filesNeedingAi: Array.isArray(data.filesNeedingAi) ? data.filesNeedingAi : [],
        });
        return;
      }

      const recognized = (data.classCodes as string[] | undefined)?.join("\n") || "";
      if (data.classCodes) {
        setComparison({ matchedCodes: data.matchedCodes || [], unmatchedCodes: data.unmatchedCodes || [] });
        if (recognized) setManualCoursesText(recognized);
      }
      if (data.status === "no_match") {
        setSummary(data.summary);
        setInvalidPreview(data.plan?.invalidRows ?? []);
        return;
      }
      if (data.status === "committed") {
        if (Array.isArray(data.deadlines)) {
          onSavedDeadlines(data.deadlines, recognized || undefined);
        }
        setSummary(data.summary ?? null);
        setInvalidPreview(Array.isArray(data.invalidRows) ? data.invalidRows : []);
        return;
      }

      if (data.status === "needs_review" && data.plan) {
        const plan = data.plan as MatchPlanResult;
        setReviewPlan(plan);
        setReviewMeta(data.summary ?? null);
        setSelectedAmbiguous({});
        const initCfm: Record<string, boolean> = {};
        const initCodes: Record<string, string> = {};
        for (const item of plan.needsConfirmation) {
          initCfm[item.tempId] = false;
          initCodes[item.tempId] = item.classCode ?? "";
        }
        setConfirmedMap(initCfm);
        setConfirmCodeEdits(initCodes);
        setInvalidPreview(plan.invalidRows ?? []);
      }
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        return;
      } else {
        setErrorMsg("Không thể kết nối đến máy chủ. Vui lòng thử lại.");
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setProcessing(false);
        setStatusMessage(null);
      }
    }
  }

  async function handleCommitReview() {
    if (!reviewPlan || processing) return;

    const chosen: PlannedCalendarItem[] = [...reviewPlan.readyItems];
    for (const grp of reviewPlan.ambiguousGroups) {
      const pickedId = selectedAmbiguous[grp.groupId];
      const match = grp.options.find((o) => o.tempId === pickedId);
      if (!match) {
        setErrorMsg("Hãy chọn ca thi cho lớp " + grp.enrolledClassCode);
        return;
      }
      chosen.push(match);
    }
    for (const item of reviewPlan.needsConfirmation) {
      if (confirmedMap[item.tempId]) {
        const editedCode = (confirmCodeEdits[item.tempId] ?? "").trim().toUpperCase();
        chosen.push({
          ...item,
          classCode: editedCode || undefined,
          kind: editedCode ? "exam" : item.kind,
        });
      }
    }

    if (chosen.length === 0) {
      setErrorMsg("Hãy chọn ít nhất 1 mục lịch hợp lệ để lưu.");
      return;
    }

    setProcessing(true);
    setErrorMsg(null);
    setStatusMessage("Đang lưu lịch vào cơ sở dữ liệu...");

    try {
      const res = await fetch("/api/smart-calendar/commit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: chosen,
          enrolledCoursesText: manualCoursesText,
          unmatchedCount: reviewPlan.unmatchedCount,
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
      if (Array.isArray(data.deadlines)) {
        onSavedDeadlines(data.deadlines, manualCoursesText.trim() || undefined);
      }
      setSummary(data.summary ?? null);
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
    // Isolate Enter from Pomodoro or global shortcuts
    if (e.key === "Enter") {
      e.stopPropagation();
      if (e.nativeEvent.isComposing || e.repeat) return;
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
      if (scheduleFile && !processing && !aiConsent && !reviewPlan) {
        e.preventDefault();
        e.stopPropagation();
        void runImport(false);
      }
    }
  }

  return (
    <div
      className="smart-cal-import"
      id="smart-calendar-import-panel"
      onKeyDown={handleContainerKeyDown}
    >
      <div className="smart-cal-grid" inert={processing}>
        {/* Zone A: Lịch thi / Sự kiện */}
        <div
          tabIndex={0}
          onPaste={(e) => paste(e, "schedule")}
          onClick={e => {
            if (!(e.target as HTMLElement).closest("input,textarea,button,a")) e.currentTarget.focus();
          }}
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
              <strong className="smart-zone-title">Lịch thi / Sự kiện</strong>
              <p className="smart-zone-sub">Excel (.xlsx, .xls), CSV, PDF hoặc ảnh (.png, .jpg, .webp)</p>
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
            <div className="smart-file-chip" style={{ flexWrap: "wrap" }}>
              <ImagePreview file={scheduleFile} />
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
                  resetResult();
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
              <span>Kéo thả, chọn tệp hoặc Ctrl + V để dán ảnh</span>
            </button>
          )}
        </div>

        {/* Zone B: Mã lớp học phần đang học */}
        <div
          tabIndex={0}
          onPaste={(e) => paste(e, "courses")}
          onClick={e => {
            if (!(e.target as HTMLElement).closest("input,textarea,button,a")) e.currentTarget.focus();
          }}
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
              <strong className="smart-zone-title">Mã lớp học phần đang học</strong>
              <p className="smart-zone-sub">Tải tệp môn học (Excel/CSV/PDF/ảnh) hoặc dán mã lớp bên dưới</p>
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
            <div className="smart-file-chip" style={{ flexWrap: "wrap" }}>
              <ImagePreview file={coursesFile} />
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
                onClick={() => {
                  resetResult();
                  setCoursesFile(null);
                  setManualCoursesText("");
                }}
                title="Xóa tệp môn học"
                aria-label="Xóa tệp danh sách môn"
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
              <span>Kéo thả, chọn tệp hoặc Ctrl + V để dán ảnh</span>
            </button>
          )}

          <textarea
            className="input smart-courses-textarea"
            rows={2}
            placeholder="Hoặc dán mã lớp (vd: IT001.R11, MA003.R12)... Nhấn Enter để tự động dò"
            value={manualCoursesText}
            disabled={processing}
            maxLength={12000}
            onChange={(e) => {
              resetResult();
              setCoursesFile(null);
              setManualCoursesText(e.target.value);
            }}
            aria-label="Nhập hoặc dán danh sách mã lớp đang học"
            id="smart-cal-manual-courses"
          />
        </div>
      </div>

      {comparison && (
        <div className="smart-cal-hint" style={{ overflowWrap: "anywhere" }}>
          <div>Lớp khớp ngay · {comparison.matchedCodes.join(", ") || "Không có"}</div>
          {comparison.unmatchedCodes.length > 0 && (
            <details><summary>Mã lớp không khớp (tối đa 30)</summary>{comparison.unmatchedCodes.join(", ")}</details>
          )}
          <div>Sửa mã lớp ở B rồi dò lại nếu cần.</div>
        </div>
      )}
      {/* Primary action bar */}
      <div className="smart-cal-actions">
        <button
          type="button"
          className="btn btn-primary btn-sm smart-cal-run-btn"
          disabled={!scheduleFile || processing}
          onClick={() => void runImport(false)}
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

        <button type="button" className="btn btn-ghost btn-sm" id="btn-smart-cal-preview"
          disabled={!scheduleFile || processing} onClick={() => void runImport(false, true)}>
          Xem trước
        </button>
        {processing && abortRef.current && (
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
          {statusMessage || "Ưu tiên đọc Excel/CSV nội bộ (0 quota) · Ảnh/PDF cần xác nhận trước khi gửi AI."}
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
              onClick={() => void runImport(true, aiConsent.preview)}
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

      {/* Review & Disambiguation Panel */}
      {reviewPlan && (
        <div className="smart-cal-review" id="smart-cal-review-panel">
          <div className="smart-review-head">
            <strong>Cần đạo hữu xác nhận trước khi lưu</strong>
            <span className="smart-review-meta">
              {reviewPlan.readyItems.length} lịch khớp rõ ràng · {reviewPlan.ambiguousGroups.length} môn nhiều ca · {reviewPlan.needsConfirmation.length} dòng cần xác nhận
            </span>
          </div>

          {reviewPlan.readyItems.length > 0 && (
            <div style={{ maxHeight: 180, overflowY: "auto" }}>
              {reviewPlan.readyItems.map(item => (
                <p key={item.tempId}>
                  <strong>{item.classCode || "Sự kiện"}</strong> · {item.name} · {formatVnDateFull(item.date)}
                  {item.examTime && " · " + item.examTime}{item.room && " · " + item.room}
                </p>
              ))}
            </div>
          )}
          <small>Bỏ qua {reviewPlan.unmatchedCount} dòng không khớp và {reviewPlan.invalidRows.length} dòng lỗi.</small>
          {reviewPlan.ambiguousGroups.map((grp) => (
            <div className="smart-review-group" key={grp.groupId}>
              <div className="smart-review-group-title">
                <SubjectBadgeIcon courseCode={grp.courseCode} name={grp.courseName} kind="exam" />
                <span className="exam-code-badge font-mono">{grp.courseCode}</span>
                <span>{grp.courseName}</span>
                <small>(Chọn đúng ca thi của bạn)</small>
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
                    {opt.classCode && <span className="exam-meta-chip">Lớp {opt.classCode}</span>}
                    {opt.room && <span className="exam-meta-chip">Phòng {opt.room}</span>}
                  </label>
                ))}
              </div>
            </div>
          ))}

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
                  {item.room ? ` · ${item.room}` : ""})
                </span>
              </label>
              <p className="smart-review-reason">{item.confirmReason}</p>
              <input
                type="text"
                className="input smart-review-code-input"
                placeholder="Mã lớp phải trùng với B nếu là lịch thi"
                value={confirmCodeEdits[item.tempId] ?? ""}
                onChange={(e) =>
                  setConfirmCodeEdits((prev) => ({ ...prev, [item.tempId]: e.target.value }))
                }
              />
            </div>
          ))}

          <div className="smart-banner-actions">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => void handleCommitReview()}
              disabled={processing}
              id="btn-smart-cal-commit-review"
            >
              <CheckCircle2 size={14} />
              Xác nhận & Lưu vào Học Lịch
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

      {/* Committed Summary Banner */}
      {summary && (
        <div className={`smart-cal-banner ${summary.createdCount || summary.updatedCount ? "is-success" : "is-warning"}`} role="status" id="smart-cal-summary">
          <div className="smart-banner-head">
            {summary.createdCount || summary.updatedCount ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
            <strong>{summary.createdCount ? "Đã thêm lịch" : summary.updatedCount ? "Đã cập nhật lịch" :
              summary.duplicateCount ? "Lịch đã tồn tại" : summary.unmatchedCount ?
                "Không khớp mã lớp. Kiểm tra B, chưa lưu lịch nào." : "Không có lịch hợp lệ để lưu."}</strong>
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
            <span>Không khớp lớp: <strong>{summary.unmatchedCount}</strong></span>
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
    </div>
  );
});
