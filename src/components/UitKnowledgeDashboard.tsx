"use client";

import React, { useCallback, useMemo, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Clock,
  ExternalLink,
  History,
  Layers,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { INITIAL_VERIFIED_CHECK_DATE } from "@/lib/uit/source-registry";
import { isSyncCacheExpired } from "@/lib/uit/sync-state";
import type { UitCourseRecord } from "@/lib/uitGpaEngine";
import {
  UIT_PROGRAM_LABELS,
  type StudentAcademicProfile,
  type UitProgramType,
} from "@/lib/uit/academic-rules";
import {
  buildKnowledgeStatusSummary,
  classifyCourseList,
  createInitialAcademicKnowledgeState,
  type PersistedAcademicKnowledgeState,
} from "@/lib/uit/knowledge-provider";

interface UitKnowledgeDashboardProps {
  courses: UitCourseRecord[];
  initialKnowledge?: PersistedAcademicKnowledgeState;
  onSaveKnowledge: (next: PersistedAcademicKnowledgeState) => Promise<void>;
  onNotify: (msg: string) => void;
  onOpenWeightsTab?: () => void;
}

type DrawerMode = "none" | "regulations" | "courses" | "history" | "profile";

export const UitKnowledgeDashboard = React.memo(function UitKnowledgeDashboard({
  courses,
  initialKnowledge,
  onSaveKnowledge,
  onNotify,
  onOpenWeightsTab,
}: UitKnowledgeDashboardProps) {
  const [knowledge, setKnowledge] = useState<PersistedAcademicKnowledgeState>(
    () => initialKnowledge ?? createInitialAcademicKnowledgeState()
  );
  const [drawer, setDrawer] = useState<DrawerMode>("none");
  const [checking, setChecking] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  // Editable student profile state
  const [draftYear,setDraftYear] = useState(knowledge.profile.academicYear);
  const [draftVersion,setDraftVersion] = useState(knowledge.profile.curriculumVersion);
  const [intervalDays,setIntervalDays] = useState(knowledge.syncState.syncIntervalDays);
  React.useEffect(()=>{
    if (!isSyncCacheExpired(knowledge.syncState)) return;
    const controller = new AbortController();
    const timer = setTimeout(()=>{
      fetch("/api/uit-knowledge?lazy=1",{signal:controller.signal})
        .then(r=>r.ok?r.json():null)
        .then(data=>{
          if(data?.knowledge && !controller.signal.aborted) setKnowledge(prev=>({...prev,syncState:data.knowledge.syncState}));
        }).catch(()=>{if(!controller.signal.aborted) onNotify("Không kiểm tra được nguồn UIT. Giữ nguyên quy chế đã lưu.");});
    },800);
    return ()=>{clearTimeout(timer);controller.abort()};
  },[knowledge.syncState,onNotify]);
  const [draftMajor, setDraftMajor] = useState(knowledge.profile.major);
  const [draftProgram, setDraftProgram] = useState<UitProgramType>(knowledge.profile.program);
  const [draftCohort, setDraftCohort] = useState(knowledge.profile.admissionCohort);
  const [draftSemester, setDraftSemester] = useState(knowledge.profile.semester);
  const [draftClassCode, setDraftClassCode] = useState(knowledge.profile.classCode ?? "");

  const summary = useMemo(
    () =>
      buildKnowledgeStatusSummary({
        profile: knowledge.profile,
        syncState: knowledge.syncState,
        courses,
      }),
    [knowledge, courses]
  );

  const courseClassifications = useMemo(
    () => classifyCourseList(courses, knowledge.profile),
    [courses, knowledge.profile]
  );

  const handleCheckUpdates = useCallback(async () => {
    setChecking(true);
    try {
      const res = await fetch("/api/uit-knowledge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "check_updates", syncIntervalDays:intervalDays }),
      });
      const data = await res.json();
      if (!res.ok) {
        onNotify(data.error || "Không thể kiểm tra cập nhật nguồn UIT lúc này.");
        return;
      }
      if(data.knowledge) setKnowledge(prev=>({...prev,syncState:data.knowledge.syncState}));
      const changed = data.checkResult?.changedUrls?.length ?? 0;
      const unreachable = data.checkResult?.unreachableUrls?.length ?? 0;
      if (changed > 0) {
        onNotify(`Phát hiện ${changed} nguồn UIT có thay đổi — đã đưa vào Pending Review.`);
      } else if (unreachable > 0) {
        onNotify(`Đã kiểm tra nguồn UIT (${unreachable} nguồn tạm không truy cập được, giữ nguyên snapshot xác minh).`);
      } else {
        onNotify("Đã kiểm tra nguồn chính thức UIT — chưa phát hiện thay đổi mới.");
      }
    } catch {
      onNotify("Không thể kết nối máy chủ để kiểm tra cập nhật quy chế UIT.");
    } finally {
      setChecking(false);
    }
  }, [intervalDays, onNotify]);

  const handleSaveProfile = useCallback(async () => {
    setSavingProfile(true);
    const nextProfile: StudentAcademicProfile = {
      ...knowledge.profile,
      academicYear:draftYear.trim(), curriculumVersion:draftVersion.trim(),
      major: draftMajor.trim() || "Khoa học Máy tính",
      program: draftProgram,
      admissionCohort: Math.max(2015, Math.min(2035, Number(draftCohort) || 2026)),
      semester: draftSemester.trim() || "HK1 2026-2027",
      classCode: draftClassCode.trim() || undefined,
      userConfirmed: true,
      updatedAt: new Date().toISOString(),
    };
    const nextKnowledge: PersistedAcademicKnowledgeState = {
      ...knowledge,
      profile: nextProfile,
    };
    try {
      await onSaveKnowledge(nextKnowledge);
      setKnowledge(nextKnowledge);
      onNotify("Đã lưu & xác nhận hồ sơ học vụ UIT (tự động đồng bộ với Thiên Đạo Quân Sư).");
      setDrawer("none");
    } catch {onNotify("Không thể lưu hồ sơ. Hãy kiểm tra kết nối và thử lại.");} finally {
      setSavingProfile(false);
    }
  }, [draftYear,draftVersion,draftMajor, draftProgram, draftCohort, draftSemester, draftClassCode, knowledge, onSaveKnowledge, onNotify]);

  const handleRollback = useCallback(async () => {
    try {
      const res = await fetch("/api/uit-knowledge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "rollback" }),
      });
      const data = await res.json();
      onNotify(data.reason || (data.ok ? "Đã hoàn tác phiên bản quy chế." : "Chưa có phiên bản trước để hoàn tác."));
    } catch {
      onNotify("Không thể thực hiện hoàn tác lúc này.");
    }
  }, [onNotify]);

  const syncStatusLabel = (() => {
    switch (summary.lastSyncStatus) {
      case "never_checked":
        return "Chưa kiểm tra trực tuyến (dùng snapshot đã xác minh)";
      case "up_to_date":
        return "Chưa thấy thay đổi qua tiêu đề HTTP";
      case "updates_detected":
        return "Phát hiện nguồn thay đổi (chờ duyệt)";
      case "pending_review":
        return "Có văn bản chờ xác minh";
      case "partial_error":
        return "Một số nguồn tạm không truy cập được";
      default:
        return "Chưa xác định";
    }
  })();

  return (
    <section
      className="academy-card"
      style={{ marginTop: "0.75rem", marginBottom: "0.75rem", padding: "0.85rem 1rem" }}
      aria-label="Thiên Cơ Đạo Tàng — Kiến thức học vụ UIT"
    >
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "0.65rem",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
          <ShieldCheck size={16} />
          <strong style={{ fontSize: "0.92rem" }}>Thiên Cơ Đạo Tàng — Kiến thức học vụ UIT</strong>
          <span className="academy-badge font-mono">{summary.rulesVersion}</span>
          <span className="academy-badge">
            Khóa {summary.profile.admissionCohort} · {summary.profile.major}
          </span>
          <span className="academy-badge">
            {UIT_PROGRAM_LABELS[summary.profile.program]}
            {summary.profile.userConfirmed && summary.profile.program!=="chua_xac_nhan" ? " ✓" : " (cần xác nhận)"}
          </span>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem" }}>
          <button
            type="button"
            className="btn btn-sm"
            onClick={handleCheckUpdates}
            disabled={checking}
            title="Kiểm tra thay đổi bằng ETag / Last-Modified trên nguồn chính thức UIT (0 gọi Gemini AI)"
          >
            <RefreshCw size={13} className={checking ? "spin" : ""} />
            {checking ? "Đang kiểm tra..." : "Kiểm tra cập nhật"}
          </button>
          <button
            type="button"
            className={`btn btn-sm ${drawer === "regulations" ? "btn-primary" : ""}`}
            onClick={() => setDrawer(drawer === "regulations" ? "none" : "regulations")}
          >
            <BookOpen size={13} />
            Xem quy chế ({summary.applicableRegulationsCount})
          </button>
          <button
            type="button"
            className={`btn btn-sm ${drawer === "courses" ? "btn-primary" : ""}`}
            onClick={() => setDrawer(drawer === "courses" ? "none" : "courses")}
          >
            <Layers size={13} />
            Nguồn học phần ({courses.length})
          </button>
          <button
            type="button"
            className={`btn btn-sm ${drawer === "history" ? "btn-primary" : ""}`}
            onClick={() => setDrawer(drawer === "history" ? "none" : "history")}
          >
            <History size={13} />
            Lịch sử
          </button>
          <button
            type="button"
            className={`btn btn-sm ${drawer === "profile" ? "btn-primary" : ""}`}
            onClick={() => setDrawer(drawer === "profile" ? "none" : "profile")}
          >
            <UserCheck size={13} />
            Xác nhận hồ sơ
          </button>
        </div>
      </div>

      {/* Compact live status row */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "0.9rem",
          marginTop: "0.55rem",
          fontSize: "0.78rem",
          opacity: 0.9,
        }}
      >
        <span style={{ display: "inline-flex", alignItems: "center", gap: "0.3rem" }}>
          <Clock size={12} />
          Đối chiếu tài liệu {INITIAL_VERIFIED_CHECK_DATE} · Kiểm tra mạng:{" "}
          <strong>
            {summary.lastCheckedAt
              ? new Date(summary.lastCheckedAt).toLocaleString("vi-VN")
              : "Chưa kiểm tra trực tuyến"}
          </strong>
        </span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: "0.3rem" }}>
          <CheckCircle2 size={12} />
          Tỷ trọng có nguồn hoặc đã xác nhận: <strong>{summary.verifiedCourseWeightsCount}</strong> · Cần xác minh:{" "}
          <strong>{summary.unverifiedCourseWeightsCount}</strong>
        </span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: "0.3rem" }}>
          <AlertTriangle size={12} />
          Chờ kiểm tra / Pending Review: <strong>{summary.newlyDetectedDocumentsCount}</strong>
        </span>
        <span>
          <label>Chu kỳ kiểm tra (ngày) <input type="number" min={1} max={30} style={{width:58}} value={intervalDays} onChange={e=>setIntervalDays(Math.min(30,Math.max(1,Number(e.target.value))))}/></label> · Nhấn kiểm tra để lưu chu kỳ. <br/>
          Trạng thái: <strong>{syncStatusLabel}</strong>
        </span>
      </div>

      {/* Drawer: Regulations */}
      {drawer === "regulations" && (
        <div style={{ marginTop: "0.8rem", borderTop: "1px solid var(--border-subtle, rgba(255,255,255,0.12))", paddingTop: "0.75rem" }}>
          <div style={{ fontSize: "0.82rem", marginBottom: "0.5rem", opacity: 0.85 }}>
            Tài liệu đối chiếu cho <strong>Khóa {summary.profile.admissionCohort}</strong> ({UIT_PROGRAM_LABELS[summary.profile.program]}) — chỉ sử dụng nguồn chính thức UIT / ĐHQG-HCM:
          </div>
          <div style={{ display: "grid", gap: "0.45rem" }}>
            {summary.applicableRegulations.map((reg) => (
              <div
                key={reg.ruleId}
                style={{
                  padding: "0.55rem 0.7rem",
                  borderRadius: "8px",
                  background: "rgba(255,255,255,0.03)",
                  border: "1px solid rgba(255,255,255,0.08)",
                  fontSize: "0.8rem",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem", flexWrap: "wrap" }}>
                  <strong>
                    {reg.documentNumber} — {reg.name}
                  </strong>
                  <span className="academy-badge font-mono">{reg.verificationStatus}</span>
                </div>
                <div style={{ marginTop: "0.25rem", opacity: 0.85 }}>{reg.summary}</div>
                <div style={{ marginTop: "0.25rem", fontSize: "0.74rem", opacity: 0.75, display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
                  <span>Hiệu lực: {reg.effectiveDate}</span>
                  <span>Phạm vi: {reg.admissionCohorts.label}</span>
                  {(reg.sourceUrl || reg.documentPage) && (
                    <a
                      href={reg.sourceUrl ?? reg.documentPage ?? "#"}
                      target="_blank"
                      rel="noreferrer"
                      style={{ display: "inline-flex", alignItems: "center", gap: "0.2rem", textDecoration: "underline" }}
                    >
                      Nguồn chính thức <ExternalLink size={11} />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Drawer: Auto-classified courses & weight sources */}
      {drawer === "courses" && (
        <div style={{ marginTop: "0.8rem", borderTop: "1px solid var(--border-subtle, rgba(255,255,255,0.12))", paddingTop: "0.75rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.5rem", gap: "0.5rem", flexWrap: "wrap" }}>
            <span style={{ fontSize: "0.82rem", opacity: 0.85 }}>
              Phân loại tự động 3 chiều độc lập (Khối kiến thức · Giảng dạy · Thành phần đánh giá) — không tự bịa tỷ trọng:
            </span>
            {onOpenWeightsTab && (
              <button type="button" className="btn btn-sm" onClick={onOpenWeightsTab}>
                Mở tab Tỷ trọng & Đề cương
              </button>
            )}
          </div>
          {courses.length === 0 ? (
            <div style={{ fontSize: "0.8rem", opacity: 0.75 }}>Chưa có học phần nào trong bảng điểm.</div>
          ) : (
            <div style={{ display: "grid", gap: "0.45rem" }}>
              {courses.map((c) => {
                const cls = courseClassifications[c.id];
                return (
                  <div
                    key={c.id}
                    style={{
                      padding: "0.5rem 0.65rem",
                      borderRadius: "8px",
                      background: "rgba(255,255,255,0.03)",
                      border: "1px solid rgba(255,255,255,0.08)",
                      fontSize: "0.79rem",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem", flexWrap: "wrap" }}>
                      <strong>
                        {c.courseCode}
                        {c.classCode ? ` (${c.classCode})` : ""} — {c.name} ({c.credits} TC)
                      </strong>
                      <span className="academy-badge font-mono">{cls.weightVerificationStatus}</span>
                    </div>
                    <div style={{ marginTop: "0.2rem", opacity: 0.85 }}>
                      Nhóm: <strong>{cls.academicCategoryLabel}</strong> · Giảng dạy:{" "}
                      <strong>{cls.teachingStructureLabel}</strong> · Đánh giá cuối kỳ:{" "}
                      <strong>{cls.examType}</strong>
                    </div>
                    {cls.exemptionRuleNote && (
                      <div style={{ marginTop: "0.2rem", fontSize: "0.75rem", opacity: 0.85 }}>
                        ⚠️ {cls.exemptionRuleNote}
                      </div>
                    )}
                    {cls.syllabusSourceUrl && (
                      <div style={{ marginTop: "0.2rem", fontSize: "0.74rem" }}>
                        <a href={cls.syllabusSourceUrl} target="_blank" rel="noreferrer" style={{ textDecoration: "underline" }}>
                          {cls.syllabusSourceTitle || "Xem nguồn UIT"} <ExternalLink size={10} />
                        </a>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Drawer: History & Pending Review */}
      {drawer === "history" && (
        <div style={{ marginTop: "0.8rem", borderTop: "1px solid var(--border-subtle, rgba(255,255,255,0.12))", paddingTop: "0.75rem", fontSize: "0.8rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.5rem", flexWrap: "wrap", gap: "0.5rem" }}>
            <span style={{ opacity: 0.85 }}>{summary.schedulerNote}</span>
            <button type="button" className="btn btn-sm" onClick={handleRollback}>
              <RotateCcw size={12} />
              Hoàn tác phiên bản (Rollback)
            </button>
          </div>
          {summary.pendingReview.length > 0 && (
            <div style={{ marginBottom: "0.6rem" }}>
              <strong>Văn bản đang chờ kiểm tra (Pending Review):</strong>
              {summary.pendingReview.map((item) => (
                <div key={item.id} style={{ marginTop: "0.3rem", padding: "0.45rem 0.6rem", borderRadius: "6px", background: "rgba(255,193,7,0.08)" }}>
                  <strong>{item.documentNumber}</strong> — {item.title} ({item.status})
                  <div style={{ fontSize: "0.75rem", opacity: 0.85 }}>{item.reason}</div>
                </div>
              ))}
            </div>
          )}
          <div>
            <strong>Lịch sử đồng bộ & phiên bản:</strong>
            <ul style={{ margin: "0.35rem 0 0 1.1rem", padding: 0 }}>
              {summary.history.slice(0, 8).map((h, i) => (
                <li key={`${h.timestamp}_${i}`} style={{ marginBottom: "0.25rem" }}>
                  <span className="font-mono" style={{ fontSize: "0.74rem", opacity: 0.75 }}>
                    {new Date(h.timestamp).toLocaleString("vi-VN")}
                  </span>{" "}
                  [{h.toVersion}] {h.summary}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Drawer: Student Academic Profile confirmation */}
      {drawer === "profile" && (
        <div style={{ marginTop: "0.8rem", borderTop: "1px solid var(--border-subtle, rgba(255,255,255,0.12))", paddingTop: "0.75rem" }}>
          <div style={{ fontSize: "0.8rem", marginBottom: "0.55rem", opacity: 0.85 }}>
            Xác nhận hồ sơ học vụ UIT để hệ thống áp dụng đúng phiên bản quy chế (hệ thống không tự suy luận chương trình đào tạo chỉ từ hậu tố mã lớp):
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: "0.5rem" }}>
            <label style={{ fontSize: "0.76rem" }}>
              Năm học
              <input className="input" value={draftYear} onChange={e=>setDraftYear(e.target.value)}/>
            </label>
            <label>Phiên bản chương trình
              <input className="input" value={draftVersion} onChange={e=>setDraftVersion(e.target.value)}/>
            </label>
            <label>
              Ngành học
              <input className="input" value={draftMajor} onChange={(e) => setDraftMajor(e.target.value)} />
            </label>
            <label style={{ fontSize: "0.76rem" }}>
              Chương trình đào tạo
              <select
                className="input"
                value={draftProgram}
                onChange={(e) => setDraftProgram(e.target.value as UitProgramType)}
              >
                {(Object.keys(UIT_PROGRAM_LABELS) as UitProgramType[]).map((k) => (
                  <option key={k} value={k}>
                    {UIT_PROGRAM_LABELS[k]}
                  </option>
                ))}
              </select>
            </label>
            <label style={{ fontSize: "0.76rem" }}>
              Khóa tuyển sinh
              <input
                type="number"
                className="input font-mono"
                min={2015}
                max={2035}
                value={draftCohort}
                onChange={(e) => setDraftCohort(Number(e.target.value))}
              />
            </label>
            <label style={{ fontSize: "0.76rem" }}>
              Học kỳ hiện tại
              <input className="input" value={draftSemester} onChange={(e) => setDraftSemester(e.target.value)} />
            </label>
            <label style={{ fontSize: "0.76rem" }}>
              Mã lớp sinh viên (tuỳ chọn)
              <input
                className="input"
                placeholder="VD: KHMT2026.1"
                value={draftClassCode}
                onChange={(e) => setDraftClassCode(e.target.value)}
              />
            </label>
          </div>
          <div style={{ marginTop: "0.6rem", display: "flex", gap: "0.5rem" }}>
            <button type="button" className="btn btn-sm btn-primary" onClick={handleSaveProfile} disabled={savingProfile}>
              {savingProfile ? "Đang lưu..." : "Xác nhận & Lưu hồ sơ"}
            </button>
            <button type="button" className="btn btn-sm" onClick={() => setDrawer("none")}>
              Đóng
            </button>
          </div>
        </div>
      )}
    </section>
  );
});
