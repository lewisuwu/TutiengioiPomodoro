"use client";

import {isOfficialUitUrl} from "@/lib/uit/source-registry";
import { canonicalComponentKey, detectUitSectionKind, parseSyllabusWeightsText } from "@/lib/syllabusParser";
import React, { useMemo, useRef, useState } from "react";
import {
  getEffectiveComponents,
  type EvaluationComponentItem,
  type UitCourseRecord,
  type WeightSourceMeta,
} from "@/lib/uitGpaEngine";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ExternalLink,
  FileUp,
  Plus,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
} from "lucide-react";

interface CourseWeightsTabProps {
  initialProgram?:string;
  courses: UitCourseRecord[];
  onUpdateCourse: (id: string, updater: (prev: UitCourseRecord) => UitCourseRecord) => void;
  onNotify: (msg: string) => void;
}

interface LookupPreview {
  courseId: string;
  found: boolean;
  cached?: boolean;
  components: Array<{ name: string; weight: number; isFinal?: boolean }>;
  totalWeight: number;
  sourceTitle?: string;
  sourceUrl?: string;
  syllabusVersion?: string;
  verificationStatus: "grounded_verified" | "syllabus_ai" | "unverified";
  note?: string;
}

function toEditableList(course: UitCourseRecord): EvaluationComponentItem[] {
  if (Array.isArray(course.customComponents) && course.customComponents.length > 0) {
    return course.customComponents;
  }
  const { items } = getEffectiveComponents(course);
  const nonZero = items.filter(i=>i.weightPct>0 || i.val!=null || i.isFinal || i.id==="qt");
  if (nonZero.length > 0) {
    return nonZero.map((i) => ({
      id: i.id,
      name: i.label,
      weight: i.weightPct,
      score: i.val,
      isFinal: i.isFinal,
    }));
  }
  return [
    { id: "qt", name: "Quá trình", weight: 0, score: course.scores.qt, isFinal: false },
    { id: "ck", name: "Cuối kỳ", weight: 0, score: course.scores.ck, isFinal: true },
  ];
}

export const CourseWeightsTab = React.memo(function CourseWeightsTab({
  initialProgram,
  courses,
  onUpdateCourse,
  onNotify,
}: CourseWeightsTabProps) {
  const [selectedId, setSelectedId] = useState<string>(() => courses[0]?.id ?? "");
  const [program, setProgram] = useState(initialProgram ?? "");
  const [allowSearchGrounding, setAllowSearchGrounding] = useState(false);
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupPreview, setLookupPreview] = useState<LookupPreview | null>(null);
  const [consentFile, setConsentFile] = useState<File | null>(null);
  const [consentNotice, setConsentNotice] = useState<string | null>(null);
  const [syllabusText, setSyllabusText] = useState("");
  const [dragActive, setDragActive] = useState(false);
  const [autoApplyAi, setAutoApplyAi] = useState(true);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const selectedCourse = useMemo(
    () => courses.find((c) => c.id === selectedId) ?? courses[0] ?? null,
    [courses, selectedId]
  );

  const activeComponents = useMemo(
    () => (selectedCourse ? toEditableList(selectedCourse) : []),
    [selectedCourse]
  );
  const totalWeight = useMemo(
    () => activeComponents.reduce((s, c) => s + (Number(c.weight) || 0), 0),
    [activeComponents]
  );

  function saveComponents(course: UitCourseRecord, next: EvaluationComponentItem[], meta?: Partial<WeightSourceMeta>) {
    if(course.locked) return onNotify("Mở khóa học phần trước khi sửa tỷ trọng.");
    if(activeComponents.some(item=>(item.score!=null || item.subItems?.length) && !next.some(c=>c.id===item.id))) {
      return onNotify("Thành phần đã có điểm hoặc điểm con. Hãy giữ lại và đối chiếu trước khi thay cấu hình.");
    }
    onUpdateCourse(course.id, (prev) => ({
      ...prev,
      customComponents: next,
      weightMeta: {
        status: meta?.status ?? "manual",
        sourceTitle: meta?.sourceTitle ?? prev.weightMeta?.sourceTitle,
        sourceUrl: meta?.sourceUrl ?? prev.weightMeta?.sourceUrl,
        syllabusVersion: meta?.syllabusVersion ?? prev.weightMeta?.syllabusVersion,
        verifiedAt: meta?.verifiedAt ?? new Date().toISOString(),
        userConfirmed: meta?.userConfirmed ?? false,
      },
    }));
  }

  function tryAutoApplyComponents(
    course: UitCourseRecord,
    rawComponents: Array<{ name: string; weight: number; isFinal?: boolean }>,
    meta: Partial<WeightSourceMeta>
  ): boolean {
    if (course.locked) {
      onNotify("Môn học đang khóa: đã hiển thị kết quả trích xuất để bạn đối chiếu.");
      return false;
    }
    const sum = rawComponents.reduce((s, c) => s + (Number(c.weight) || 0), 0);
    if (Math.abs(sum - 100) > 0.5 || rawComponents.length === 0) return false;
    const currentList = toEditableList(course);
    const byName = new Map(currentList.map((c) => [c.name.trim().toLowerCase(), c]));
    const byCanonical = new Map<string, EvaluationComponentItem>();
    for (const c of currentList) {
      const k = canonicalComponentKey(c.name);
      if (k && !byCanonical.has(k)) byCanonical.set(k, c);
    }
    const matchExisting = (rawName: string) =>
      byName.get(rawName.trim().toLowerCase()) ?? byCanonical.get(canonicalComponentKey(rawName));

    const matchedIds = new Set(
      rawComponents.map((item) => matchExisting(item.name)?.id).filter((id): id is string => Boolean(id))
    );
    const hasScoreConflict = currentList.some(
      (c) => (c.score != null || c.subItems?.length) && !matchedIds.has(c.id)
    );
    if (hasScoreConflict) {
      onNotify("Đã trích xuất tỷ trọng nhưng môn đã có điểm thành phần cũ — vui lòng kiểm tra trước khi áp dụng.");
      return false;
    }
    const next: EvaluationComponentItem[] = rawComponents.map((c, idx) => {
      const existing = matchExisting(c.name);
      return {
        ...existing,
        id: existing?.id ?? `cmp_${idx}_${Date.now()}`,
        name: existing ? existing.name : c.name,
        weight: c.weight,
        score: existing?.score ?? null,
        isFinal: existing ? existing.isFinal : Boolean(c.isFinal),
      };
    });
    saveComponents(course, next, meta);
    setLookupPreview(null);
    return true;
  }

  function handleAnalyzeSyllabusText(raw: string) {
    if (!selectedCourse) return;
    const trimmed = raw.trim();
    if (!trimmed) return;
    const parsed = parseSyllabusWeightsText(trimmed);
    if (parsed.found) {
      const applied = tryAutoApplyComponents(selectedCourse, parsed.components, {
        status: "user_confirmed",
        sourceTitle: "Đề cương dán/thả trực tiếp",
        verifiedAt: new Date().toISOString(),
        userConfirmed: true,
      });
      if (applied) {
        onNotify(`Đã tự động nhận diện & áp dụng ${parsed.components.length} thành phần (100%) cho ${selectedCourse.courseCode}!`);
        return;
      }
    }
    setLookupPreview({
      courseId: selectedCourse.id,
      found: parsed.components.length > 0,
      components: parsed.components,
      totalWeight: parsed.totalWeight,
      sourceTitle: "Đề cương dán/thả trực tiếp",
      verificationStatus: "unverified",
      note: parsed.note,
    });
  }

  async function handleLookupUit() {
    if (!selectedCourse) return;
    setLookingUp(true);
    setLookupPreview(null);
    try {
      const res = await fetch("/api/gpa/weights-lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseCode: selectedCourse.courseCode,
          classCode: selectedCourse.classCode,
          courseName: selectedCourse.name,
          semester: selectedCourse.semester,
          program,
          allowSearchGrounding,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onNotify(data.error || "Không thể tra cứu tỷ trọng UIT lúc này.");
        return;
      }
      setLookupPreview({
        courseId: selectedCourse.id,
        found: Boolean(data.found),
        cached: Boolean(data.cached),
        components: Array.isArray(data.components) ? data.components : [],
        totalWeight: Number(data.totalWeight) || 0,
        sourceTitle: data.sourceTitle,
        sourceUrl: data.sourceUrl,
        syllabusVersion: data.syllabusVersion,
        verificationStatus: data.verificationStatus ?? "unverified",
        note: data.note,
      });
    } catch {
      onNotify("Lỗi kết nối khi tra cứu đề cương UIT.");
    } finally {
      setLookingUp(false);
    }
  }

  async function handleSyllabusUpload(file: File, allowAi: boolean) {
    if (!selectedCourse) return;
    // Fast 0ms local path for plain text syllabus files
    if (file.type.startsWith("text/") || /\.(txt|md|csv)$/i.test(file.name)) {
      const text = await file.text();
      setSyllabusText(text);
      handleAnalyzeSyllabusText(text);
      return;
    }
    setLookingUp(true);
    setConsentFile(null);
    setConsentNotice(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("allowAi", allowAi ? "true" : "false");
      const res = await fetch("/api/gpa/weights-lookup", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onNotify(data.error || "Không thể đọc tệp đề cương.");
        return;
      }
      if (data.status === "ai_consent_required") {
        setConsentFile(file);
        setConsentNotice(data.notice);
        return;
      }
      const comps = Array.isArray(data.components) ? data.components : [];
      if (autoApplyAi && data.found && comps.length > 0) {
        const applied = tryAutoApplyComponents(selectedCourse, comps, {
          status: "syllabus_ai",
          sourceTitle: data.sourceTitle || file.name,
          syllabusVersion: data.syllabusVersion,
          verifiedAt: new Date().toISOString(),
          userConfirmed: false,
        });
        if (applied) {
          const switchNote = data.switched && data.modelUsed ? ` (tự chuyển sang ${data.modelUsed})` : "";
          onNotify(`Đã tự động trích xuất & áp dụng tỷ trọng từ đề cương cho ${selectedCourse.courseCode}${switchNote}!`);
          return;
        }
      }
      setLookupPreview({
        courseId: selectedCourse.id,
        found: Boolean(data.found),
        components: comps,
        totalWeight: Number(data.totalWeight) || 0,
        sourceTitle: data.sourceTitle,
        syllabusVersion: data.syllabusVersion,
        verificationStatus: "syllabus_ai",
      });
    } catch {
      onNotify("Lỗi kết nối khi trích xuất đề cương.");
    } finally {
      setLookingUp(false);
    }
  }

  function handleApplyPreview() {
    if (!lookupPreview || !selectedCourse || lookupPreview.courseId !== selectedCourse.id) return;
    if (selectedCourse.locked) return onNotify("Mở khóa học phần trước khi sửa tỷ trọng.");
    if (selectedCourse.weightMeta?.userConfirmed) {
      const ok = window.confirm(
        `Môn ${selectedCourse.courseCode} đã được bạn xác nhận cấu hình thủ công. Bạn có chắc muốn ghi đè bằng tỷ trọng mới?`
      );
      if (!ok) return;
    }
    const byName = new Map(activeComponents.map(c=>[c.name.trim().toLowerCase(),c]));
    const byCanonical = new Map<string, EvaluationComponentItem>();
    for (const c of activeComponents) {
      const k = canonicalComponentKey(c.name);
      if (k && !byCanonical.has(k)) byCanonical.set(k, c);
    }
    const matchExisting = (rawName: string) =>
      byName.get(rawName.trim().toLowerCase()) ?? byCanonical.get(canonicalComponentKey(rawName));

    const matchedIds = new Set(
      lookupPreview.components.map((item) => matchExisting(item.name)?.id).filter((id): id is string => Boolean(id))
    );
    if (activeComponents.some(c=>(c.score!=null || c.subItems?.length) && !matchedIds.has(c.id)))
      return onNotify("Có điểm chưa khớp tên thành phần. Hãy đối chiếu và sửa tỷ trọng thủ công.");
    const next: EvaluationComponentItem[] = lookupPreview.components.map((c, idx) => {
      const existing = matchExisting(c.name);
      return {
        ...existing,
        id: existing?.id ?? `cmp_${idx}_${Date.now()}`,
        name: existing ? existing.name : c.name,
        weight: c.weight,
        score: existing?.score ?? null,
        isFinal: existing ? existing.isFinal : Boolean(c.isFinal),
      };
    });
    saveComponents(selectedCourse, next, {
      status: "user_confirmed",
      sourceTitle: lookupPreview.sourceTitle,
      sourceUrl: lookupPreview.sourceUrl,
      syllabusVersion: lookupPreview.syllabusVersion,
      verifiedAt: new Date().toISOString(),
      userConfirmed: true,
    });
    setLookupPreview(null);
    onNotify(`Đã áp dụng tỷ trọng học phần cho ${selectedCourse.courseCode}.`);
  }

  function handlePasteSyllabus(e: React.ClipboardEvent) {
    const items = e.clipboardData?.items;
    if (!items || !selectedCourse) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith("image/")) {
        const file = items[i].getAsFile();
        if (file) {
          e.preventDefault();
          void handleSyllabusUpload(file, autoApplyAi);
          return;
        }
      }
    }
  }

  if (courses.length === 0) {
    return (
      <div className="academy-empty">
        <p>Hãy thêm ít nhất 1 môn học ở tab <strong>Bảng điểm & GPA</strong> để cấu hình tỷ trọng riêng cho từng môn UIT.</p>
      </div>
    );
  }

  const selectedSectionKind = selectedCourse ? detectUitSectionKind(selectedCourse, courses) : null;
  const siblingSections = selectedCourse
    ? courses.filter(
        (c) => c.id !== selectedCourse.id && c.courseCode.trim().toUpperCase() === selectedCourse.courseCode.trim().toUpperCase()
      )
    : [];

  const WEIGHT_PRESETS: Array<{
    label: string;
    components: Array<{ name: string; weight: number; isFinal: boolean }>;
  }> = [
    {
      label: "20 / 20 / 60",
      components: [
        { name: "Quá trình", weight: 20, isFinal: false },
        { name: "Giữa kỳ", weight: 20, isFinal: false },
        { name: "Cuối kỳ", weight: 60, isFinal: true },
      ],
    },
    {
      label: "20 / 20 / 20 / 40 (có TH)",
      components: [
        { name: "Quá trình", weight: 20, isFinal: false },
        { name: "Thực hành", weight: 20, isFinal: false },
        { name: "Giữa kỳ", weight: 20, isFinal: false },
        { name: "Cuối kỳ", weight: 40, isFinal: true },
      ],
    },
    {
      label: "30 / 20 / 50",
      components: [
        { name: "Quá trình", weight: 30, isFinal: false },
        { name: "Giữa kỳ", weight: 20, isFinal: false },
        { name: "Cuối kỳ", weight: 50, isFinal: true },
      ],
    },
    {
      label: "50 / 50",
      components: [
        { name: "Quá trình", weight: 50, isFinal: false },
        { name: "Cuối kỳ", weight: 50, isFinal: true },
      ],
    },
  ];

  return (
    <div className="weights-tab-wrap" id="academy-weights-pane" onPaste={handlePasteSyllabus}>
      <div className="weights-course-sidebar">
        {courses.map((c) => {
          const eff = getEffectiveComponents(c);
          const status = c.weightMeta?.status ?? (eff.hasValidWeights ? "manual" : "unconfigured");
          const secKind = detectUitSectionKind(c, courses);
          return (
            <button
              key={c.id}
              type="button"
              className={`weights-course-item ${selectedCourse?.id === c.id ? "is-active" : ""}`}
              onClick={() => {
                setSelectedId(c.id);
                setLookupPreview(null);
              }}
            >
              <div className="weights-course-top">
                <span style={{ display: "inline-flex", alignItems: "center", gap: "4px", flexWrap: "wrap" }}>
                  <span className="exam-code-badge font-mono">{c.courseCode}</span>
                  {secKind && (
                    <span className={`uit-sec-badge ${secKind === "TH" ? "is-th" : "is-lt"} font-mono`}>
                      {secKind}
                    </span>
                  )}
                </span>
                <span className={`weights-sum-pill font-mono ${eff.hasValidWeights ? "is-ok" : "is-warn"}`}>
                  {eff.totalWeight}%
                </span>
              </div>
              <div className="weights-course-name">
                {c.name}
                {c.classCode ? <span className="academy-muted font-mono" style={{ fontSize: "0.72rem", marginLeft: 5 }}>({c.classCode} · {c.credits}TC)</span> : null}
              </div>
              <small className="academy-muted">
                {status === "grounded_verified"
                  ? "Nguồn cần đối chiếu"
                  : status === "syllabus_ai"
                    ? "✓ Đề cương AI"
                    : status === "manual" || status === "user_confirmed"
                      ? c.weightMeta?.userConfirmed
                        ? "✓ Thủ công (đã khóa)"
                        : "Thủ công"
                      : "⚠ Chưa cấu hình"}
              </small>
            </button>
          );
        })}
      </div>

      {selectedCourse && (
        <div className="weights-editor-panel">
          <div className="weights-editor-head">
            <div>
              <h4 style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                <span>[{selectedCourse.courseCode}] {selectedCourse.name}</span>
                {selectedSectionKind && (
                  <span className={`uit-sec-badge ${selectedSectionKind === "TH" ? "is-th" : "is-lt"} font-mono`}>
                    {selectedSectionKind === "TH" ? "TH · Thực hành" : "LT · Lý thuyết"}
                  </span>
                )}
                {selectedCourse.classCode && (
                  <span className="exam-meta-chip font-mono" style={{ fontSize: "0.72rem" }}>
                    {selectedCourse.classCode} · {selectedCourse.credits} TC
                  </span>
                )}
              </h4>
              <p className="academy-muted">
                Mỗi môn UIT có tỷ trọng riêng. Tổng tỷ trọng các thành phần phải bằng <strong>100%</strong>.
              </p>
              {siblingSections.length > 0 && (
                <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap", marginTop: "6px" }}>
                  <span className="academy-muted" style={{ fontSize: "0.74rem" }}>
                    Môn này có cả LT &amp; TH — kiểm tra nhanh:
                  </span>
                  {siblingSections.map((sib) => {
                    const sibKind = detectUitSectionKind(sib, courses);
                    const sibEff = getEffectiveComponents(sib);
                    return (
                      <button
                        key={sib.id}
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => {
                          setSelectedId(sib.id);
                          setLookupPreview(null);
                        }}
                      >
                        Mở lớp {sibKind ?? "khác"} ({sib.classCode || `${sib.credits} TC`} · {sibEff.totalWeight}%)
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
            <span
              className={`weights-sum-pill font-mono ${
                Math.abs(totalWeight - 100) < 1e-6 && activeComponents.some((c) => c.isFinal && c.weight > 0)
                  ? "is-ok"
                  : "is-warn"
              }`}
            >
              Tổng: {totalWeight}%
            </span>
          </div>

          {/* Visual Weight Progress Bar & Automatic Score Preview */}
          {(() => {
            const pctClamped = Math.max(0, Math.min(100, totalWeight));
            const isExact = Math.abs(totalWeight - 100) < 1e-6 && activeComponents.some((c) => c.isFinal && c.weight > 0);
            const scoredItems = activeComponents.filter((c) => c.score != null && c.weight > 0);
            const knownSum = scoredItems.reduce((s, c) => s + (Number(c.score) * c.weight) / 100, 0);
            const knownWeight = scoredItems.reduce((s, c) => s + c.weight, 0);
            return (
              <div style={{ display: "flex", flexDirection: "column", gap: "4px", marginBottom: "8px" }}>
                <div className="analytics-bar-track" style={{ height: 6 }} aria-label={`Tiến độ tổng tỷ trọng ${totalWeight}%`}>
                  <div
                    className={`analytics-bar-fill ${totalWeight > 100.01 ? "is-fail" : isExact ? "is-official" : "is-exempt"}`}
                    style={{ width: `${pctClamped}%` }}
                  />
                </div>
                {scoredItems.length > 0 && (
                  <small className="academy-muted font-mono" style={{ fontSize: "0.73rem" }}>
                    Xem trước điểm theo tỷ trọng: đã tích lũy <strong>{knownSum.toFixed(2)}</strong> / 10 (từ {knownWeight}% đã có điểm
                    {knownWeight === 100 && isExact ? ` · Tổng kết ≈ ${(Math.round(knownSum * 10) / 10).toFixed(1)}` : ""})
                  </small>
                )}
              </div>
            );
          })()}

          {selectedCourse.weightMeta?.sourceTitle && (
            <div className="weights-source-bar">
              <span>
                Nguồn: <strong>{selectedCourse.weightMeta.sourceTitle}</strong>
                {selectedCourse.weightMeta.syllabusVersion ? ` (${selectedCourse.weightMeta.syllabusVersion})` : ""}
              </span>
              {isOfficialUitUrl(selectedCourse.weightMeta.sourceUrl) && (
                <a href={selectedCourse.weightMeta.sourceUrl} target="_blank" rel="noreferrer">
                  Xem đề cương <ExternalLink size={12} />
                </a>
              )}
            </div>
          )}

          {/* Auto Syllabus Dropzone & Text Paste */}
          <div
            className={`weights-dropzone ${dragActive ? "is-drag" : ""}`}
            onDragOver={(e) => {
              e.preventDefault();
              if (!dragActive) setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              const f = e.dataTransfer.files?.[0];
              if (f) {
                void handleSyllabusUpload(f, autoApplyAi);
                return;
              }
              const droppedText = e.dataTransfer.getData("text/plain");
              if (droppedText) {
                setSyllabusText(droppedText);
                handleAnalyzeSyllabusText(droppedText);
              }
            }}
          >
            <div className="weights-dropzone-head">
              <strong>Ném / dán phần đề cương môn học vào đây — tự động trích xuất %</strong>
              <label className="academy-check-inline">
                <input
                  type="checkbox"
                  checked={autoApplyAi}
                  onChange={(e) => setAutoApplyAi(e.target.checked)}
                />
                <span>Tự áp dụng % ngay khi ném ảnh/PDF (gửi Gemini AI)</span>
              </label>
            </div>
            <textarea
              className="input weights-syllabus-textarea"
              rows={2}
              placeholder="Dán đoạn đánh giá từ đề cương (vd: Quá trình: 20%, Thực hành: 20%, Giữa kỳ: 20%, Cuối kỳ: 40%) hoặc kéo thả tệp .pdf / ảnh / .txt / bấm Ctrl+V..."
              value={syllabusText}
              onChange={(e) => {
                const v = e.target.value;
                setSyllabusText(v);
              }}
              onPaste={(e) => {
                const text = e.clipboardData?.getData("text/plain");
                if (text && text.trim()) {
                  e.preventDefault();
                  setSyllabusText(text);
                  handleAnalyzeSyllabusText(text);
                }
              }}
              id="textarea-syllabus-drop"
            />
            <div className="weights-dropzone-actions">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={!syllabusText.trim() || lookingUp}
                onClick={() => handleAnalyzeSyllabusText(syllabusText)}
                id="btn-auto-parse-syllabus"
              >
                <Sparkles size={13} />
                Phân tích & Tự điền %
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => fileRef.current?.click()}
                disabled={lookingUp}
              >
                <FileUp size={14} />
                Chọn / Kéo thả ảnh, PDF, TXT
              </button>
              {syllabusText && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setSyllabusText("")}
                >
                  Xóa nháp
                </button>
              )}
            </div>
          </div>

          {/* Smart Weight Lookup Controls */}
          <div className="weights-lookup-bar">
            <input
              type="text"
              className="input"
              placeholder="Chương trình (vd: Chuẩn UIT / CLC / Tài năng)"
              value={program}
              onChange={(e) => setProgram(e.target.value)}
            />
            <label className="academy-check-inline">
              <input
                type="checkbox"
                checked={allowSearchGrounding}
                onChange={(e) => setAllowSearchGrounding(e.target.checked)}
              />
              <span>Google Search Grounding (không có ở gói miễn phí)</span>
            </label>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => void handleLookupUit()}
              disabled={lookingUp}
              id="btn-lookup-uit-weights"
            >
              <Search size={14} />
              {lookingUp ? "Đang tra cứu..." : "Quân Sư tra cứu tỷ trọng UIT"}
            </button>

            <input
              ref={fileRef}
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.md,.csv"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleSyllabusUpload(f, autoApplyAi);
                e.target.value = "";
              }}
            />
          </div>

          {consentFile && consentNotice && (
            <div className="smart-cal-banner is-warning" role="alert">
              <div className="smart-banner-head">
                <ShieldAlert size={15} />
                <strong>Xác nhận gửi đề cương đến Gemini AI</strong>
              </div>
              <p className="smart-banner-text">{consentNotice}</p>
              <div className="smart-banner-actions">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => void handleSyllabusUpload(consentFile, true)}
                >
                  <Sparkles size={13} /> Đồng ý trích xuất
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setConsentFile(null);
                    setConsentNotice(null);
                  }}
                >
                  Hủy
                </button>
              </div>
            </div>
          )}

          {lookupPreview && lookupPreview.courseId === selectedCourse.id && (
            <div className="academy-import-preview">
              <div className="smart-review-head">
                <strong>
                  {lookupPreview.found
                    ? `Kết quả tra cứu (${lookupPreview.cached ? "Đã lưu cache" : lookupPreview.verificationStatus === "grounded_verified" ? "Nguồn UIT cần đối chiếu" : "Trích xuất đề cương"})`
                    : "Chưa tìm thấy đề cương UIT xác minh"}
                </strong>
                {lookupPreview.note && <span className="smart-review-meta">{lookupPreview.note}</span>}
              </div>
              {isOfficialUitUrl(lookupPreview.sourceUrl) && (
                <div className="weights-source-bar">
                  <span>{lookupPreview.sourceTitle || lookupPreview.sourceUrl}</span>
                  <a href={lookupPreview.sourceUrl} target="_blank" rel="noreferrer">
                    Mở nguồn <ExternalLink size={12} />
                  </a>
                </div>
              )}
              {lookupPreview.found && (
                <>
                  <div className="weights-preview-chips">
                    {lookupPreview.components.map((c, idx) => (
                      <span key={idx} className="exam-meta-chip font-mono">
                        {c.name}: <strong>{c.weight}%</strong>
                      </span>
                    ))}
                  </div>
                  <div className="smart-banner-actions">
                    <button type="button" className="btn btn-primary btn-sm" onClick={handleApplyPreview}>
                      <CheckCircle2 size={14} /> Áp dụng tỷ trọng này
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setLookupPreview(null)}>
                      Đóng
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {/* Quick 1-click UIT weight presets */}
          <div className="weights-presets-bar">
            <span className="academy-muted" style={{ fontSize: "0.75rem" }}>Chọn nhanh tỷ trọng phổ biến:</span>
            {WEIGHT_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                className="academy-preset-chip font-mono"
                onClick={() => {
                  const applied = tryAutoApplyComponents(selectedCourse, preset.components, {
                    status: "user_confirmed",
                    sourceTitle: `Mẫu nhanh (${preset.label})`,
                    verifiedAt: new Date().toISOString(),
                    userConfirmed: true,
                  });
                  if (applied) {
                    onNotify(`Đã áp dụng mẫu ${preset.label} cho ${selectedCourse.courseCode}.`);
                  }
                }}
              >
                {preset.label}
              </button>
            ))}
          </div>

          {/* Custom Component Rows Editor */}
          <div className="weights-rows-list">
            {activeComponents.map((comp, idx) => (
              <div key={comp.id} className="weights-comp-row">
                <input
                  type="text"
                  className="input"
                  value={comp.name}
                  placeholder="Tên thành phần (vd: Quá trình, Đồ án, Lab...)"
                  onChange={(e) => {
                    const next = activeComponents.map((item, i) =>
                      i === idx ? { ...item, name: e.target.value } : item
                    );
                    saveComponents(selectedCourse, next, { status: "manual" });
                  }}
                />
                <div className="weights-pct-wrap">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={5}
                    className="input font-mono"
                    value={comp.weight}
                    onChange={(e) => {
                      const w = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                      const next = activeComponents.map((item, i) =>
                        i === idx ? { ...item, weight: w } : item
                      );
                      saveComponents(selectedCourse, next, { status: "manual" });
                    }}
                  />
                  <span>%</span>
                </div>
                <label className="academy-check-inline">
                  <input
                    type="checkbox"
                    checked={Boolean(comp.isFinal)}
                    onChange={(e) => {
                      const next = activeComponents.map((item, i) =>
                        i === idx ? { ...item, isFinal: e.target.checked } : item
                      );
                      saveComponents(selectedCourse, next, { status: "manual" });
                    }}
                  />
                  <span>Cuối kỳ</span>
                </label>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm icon-only-btn"
                  disabled={activeComponents.length <= 1 || comp.score!=null || !!comp.subItems?.length}
                  onClick={() => {
                    const next = activeComponents.filter((_, i) => i !== idx);
                    saveComponents(selectedCourse, next, { status: "manual" });
                  }}
                  title="Xóa thành phần"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
          </div>

          {(Math.abs(totalWeight - 100) >= 1e-6 || !activeComponents.some((c) => c.isFinal && c.weight > 0)) && (
            <div className="smart-cal-banner is-warning">
              <div className="smart-banner-head">
                <AlertTriangle size={14} />
                <span>
                  {Math.abs(totalWeight - 100) >= 1e-6
                    ? `Tổng tỷ trọng hiện là ${totalWeight}% (bắt buộc đúng 100% để tính điểm thành phần chính xác).`
                    : "Bắt buộc có ít nhất 1 thành phần Cuối kỳ (CK > 0%)."}
                </span>
              </div>
            </div>
          )}

          <div className="weights-editor-actions">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                const next: EvaluationComponentItem[] = [
                  ...activeComponents,
                  { id: `cmp_${Date.now()}`, name: "Thành phần mới", weight: Math.max(0, 100 - totalWeight), score: null, isFinal: false },
                ];
                saveComponents(selectedCourse, next, { status: "manual" });
              }}
            >
              <Plus size={14} /> Thêm thành phần đánh giá
            </button>

            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={selectedCourse.locked || Math.abs(totalWeight - 100) >= 1e-6 || !activeComponents.some((c) => c.isFinal && c.weight > 0)}
              onClick={() => {
                saveComponents(selectedCourse, activeComponents, {
                  status: selectedCourse.weightMeta?.status === "grounded_verified" ? "grounded_verified" : "manual",
                  userConfirmed: true,
                });
                onNotify(`Đã xác nhận tỷ trọng 100% cho môn ${selectedCourse.courseCode}.`);
              }}
            >
              <Check size={14} /> Xác nhận cấu hình (ưu tiên giữ nguyên)
            </button>
          </div>
        </div>
      )}
    </div>
  );
});
