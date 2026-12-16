"use client";

import React, { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { computeFullGpaReport, type OptimizerCourseProposal, type UitCourseRecord } from "@/lib/uitGpaEngine";
import type { StudyMode, StudySessionSlot } from "@/lib/studyPlannerEngine";
import {
  Bot,
  CalendarClock,
  Check,
  Copy,
  ImagePlus,
  Loader2,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  X,
} from "lucide-react";

export type AdvisorRoutingMode = "auto" | "economy" | "advanced" | "manual";

interface AdvisorModelInfo {
  id: string;
  label: string;
  shortLabel: string;
  tier: "lite" | "advanced";
  isPrimary: boolean;
  isFallback: boolean;
  available: boolean;
  cooldownRemainingMs: number;
  unavailableReason?: string;
}

interface AdvisorCheckpoint {
  taskId: string;
  requestId: string;
  conversationId: string;
  pendingPrompt?: string;
  status: string;
  retryAfterMs?: number;
}

export interface VerifiedAiPlan {
  title: string;
  verifiedGpa4: number | null;
  verifiedGpa10: number | null;
  proposals: OptimizerCourseProposal[];
  rejectedNotes?: string[];
}

export interface VerifiedAiStudyPlan {
  title: string;
  mode: StudyMode;
  freeHoursPerDay: number;
  sessions: StudySessionSlot[];
}

export interface AdvisorMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  imagePreview?: string;
  verifiedPlan?: VerifiedAiPlan;
  verifiedStudyPlan?: VerifiedAiStudyPlan;
  usedAi?: boolean;
  modelUsed?: string;
  switched?: boolean;
  switchReason?: string;
  recovered?: boolean;
  createdAt: string;
}

interface AiAdvisorChatProps {
  userId: string;
  courses: UitCourseRecord[];
  targetGpa4: number;
  scope: "cumulative" | string;
  onApplyPlan: (proposals: OptimizerCourseProposal[], planTitle: string) => void;
  onApplyStudyPlan?: (
    sessions: StudySessionSlot[],
    mode: StudyMode,
    freeHoursPerDay: number,
    title: string
  ) => void;
  initialHistory?: AdvisorMessage[];
  onSaveHistory?: (messages: AdvisorMessage[]) => void;
  compact?: boolean;
}

const QUICK_PROMPTS = [
  "Phân tích tình trạng GPA hiện tại (Chính thức vs Dự kiến) và chỉ ra môn cần ưu tiên nhất",
  "Để đạt mục tiêu GPA hiện tại, mỗi môn còn lại cần tối thiểu bao nhiêu điểm?",
  "Giả sử tất cả môn còn lại đạt B+ (7.5) hoặc A (8.5) thì GPA thay đổi thế nào?",
  "Môn nào đang sát ngưỡng nâng bậc điểm chữ và cuối kỳ cần bao nhiêu điểm?",
  "Tôi có 3 tiếng tự học mỗi ngày, hãy lập lịch ôn thi & Pomodoro theo độ ưu tiên",
];

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((tok, i) => {
    if (tok.startsWith("**") && tok.endsWith("**")) {
      return <strong key={i}>{tok.slice(2, -2)}</strong>;
    }
    if (tok.startsWith("`") && tok.endsWith("`")) {
      return (
        <code key={i} className="advisor-inline-code font-mono">
          {tok.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={i}>{tok}</React.Fragment>;
  });
}

const SimpleMarkdownView = React.memo(function SimpleMarkdownView({ content }: { content: string }) {
  const lines = content.split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) {
      i++;
      continue;
    }

    // Markdown Table
    if (line.startsWith("|") && i + 1 < lines.length && lines[i + 1].trim().startsWith("|")) {
      const tableLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        tableLines.push(lines[i].trim());
        i++;
      }
      const parseCells = (row: string) =>
        row
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map((c) => c.trim());
      const header = parseCells(tableLines[0]);
      const bodyRows = tableLines
        .slice(1)
        .filter((r) => !/^\|[\s:-]+\|$/.test(r.replace(/\|/g, "|")))
        .filter((r) => !r.replace(/[|\s:-]/g, "").length === false)
        .map(parseCells);
      blocks.push(
        <div className="advisor-table-wrap" key={`tbl_${i}`}>
          <table className="advisor-md-table">
            <thead>
              <tr>
                {header.map((h, hi) => (
                  <th key={hi}>{renderInlineMarkdown(h)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {bodyRows.map((row, ri) => (
                <tr key={ri}>
                  {row.map((cell, ci) => (
                    <td key={ci}>{renderInlineMarkdown(cell)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Headings
    if (line.startsWith("### ")) {
      blocks.push(
        <h4 className="advisor-md-h4" key={`h4_${i}`}>
          {renderInlineMarkdown(line.slice(4))}
        </h4>
      );
      i++;
      continue;
    }
    if (line.startsWith("## ")) {
      blocks.push(
        <h3 className="advisor-md-h3" key={`h3_${i}`}>
          {renderInlineMarkdown(line.slice(3))}
        </h3>
      );
      i++;
      continue;
    }

    // Blockquote
    if (line.startsWith("> ")) {
      blocks.push(
        <blockquote className="advisor-md-quote" key={`q_${i}`}>
          {renderInlineMarkdown(line.slice(2))}
        </blockquote>
      );
      i++;
      continue;
    }

    // Bullet list
    if (/^[-*•]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ""));
        i++;
      }
      blocks.push(
        <ul className="advisor-md-list" key={`ul_${i}`}>
          {items.map((it, idx) => (
            <li key={idx}>{renderInlineMarkdown(it)}</li>
          ))}
        </ul>
      );
      continue;
    }

    blocks.push(
      <p className="advisor-md-p" key={`p_${i}`}>
        {renderInlineMarkdown(line)}
      </p>
    );
    i++;
  }

  return <div className="advisor-md">{blocks}</div>;
});

export const AiAdvisorChat = React.memo(function AiAdvisorChat({
  userId,
  courses,
  targetGpa4,
  scope,
  onApplyPlan,
  onApplyStudyPlan,
  initialHistory,
  onSaveHistory,
  compact = false,
}: AiAdvisorChatProps) {
  const storageKey = `tutien.advisor.chat.${userId}`;
  const [messages, setMessages] = useState<AdvisorMessage[]>(() => {
    if (Array.isArray(initialHistory) && initialHistory.length > 0) {
      return initialHistory.slice(-16);
    }
    if (typeof window === "undefined") return [];
    try {
      const raw = localStorage.getItem(storageKey);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.slice(-24) : [];
    } catch {
      return [];
    }
  });

  const convKey = `tutien.advisor.conv.${userId}`;
  const [conversationId, setConversationId] = useState<string>(() => {
    if (typeof window === "undefined") return `conv_${Date.now().toString(36)}`;
    try {
      const existing = localStorage.getItem(convKey);
      if (existing && existing.trim()) return existing;
      const fresh = `conv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
      localStorage.setItem(convKey, fresh);
      return fresh;
    } catch {
      return `conv_${Date.now().toString(36)}`;
    }
  });
  const [contextVersion, setContextVersion] = useState<number>(1);
  const [routingMode, setRoutingMode] = useState<AdvisorRoutingMode>("auto");
  const [manualModelId, setManualModelId] = useState<string>("gemini-3.5-flash-lite");
  const [availableModels, setAvailableModels] = useState<AdvisorModelInfo[]>([]);
  const [activeModel, setActiveModel] = useState<string>("gemini-3.5-flash-lite");
  const [lastSwitchReason, setLastSwitchReason] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [pendingCheckpoint, setPendingCheckpoint] = useState<AdvisorCheckpoint | null>(null);

  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [pastedImage, setPastedImage] = useState<{
    base64: string;
    mimeType: string;
    previewUrl: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const sendingRef = useRef(false);
  const listEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const didMountRef = useRef(false);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
      sendingRef.current = false;
    };
  }, []);

  // Fetch verified free model list & live cooldown status (non-blocking)
  useEffect(() => {
    let active = true;
    fetch("/api/ai-advisor/models")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data?.ok) return;
        if (Array.isArray(data.models) && data.models.length > 0) {
          setAvailableModels(data.models);
        }
        if (data.config?.primaryModel) {
          setActiveModel(data.config.primaryModel);
        }
        if (data.savedState) {
          if (data.savedState.checkpoint) setPendingCheckpoint(data.savedState.checkpoint);
          if (data.savedState.messages?.length) {
            setMessages(current => current.length ? current : data.savedState.messages);
          }
          if (data.savedState.conversationId) {
            setConversationId(data.savedState.conversationId);
            try {
              localStorage.setItem(convKey, data.savedState.conversationId);
            } catch {
              // ignore
            }
          }
          if (typeof data.savedState.contextVersion === "number") {
            setContextVersion(data.savedState.contextVersion);
          }
          if (data.savedState.routingMode) {
            setRoutingMode(data.savedState.routingMode);
          }
          if (data.savedState.manualModelId) {
            setManualModelId(data.savedState.manualModelId);
          }
        }
      })
      .catch(() => {
        // Keep defaults silently
      });
    return () => {
      active = false;
    };
  }, [convKey]);

  const saveHistory = useEffectEvent((history: AdvisorMessage[]) => onSaveHistory?.(history));
  useEffect(() => {
    const toStore = messages.slice(-16).map((m) => ({
      id: m.id,
      role: m.role,
      content: m.content,
      usedAi: m.usedAi,
      modelUsed: m.modelUsed,
      switched: m.switched,
      switchReason: m.switchReason,
      recovered: m.recovered,
      createdAt: m.createdAt,
    }));
    try {
      localStorage.setItem(storageKey, JSON.stringify(toStore));
    } catch {
      // ignore quota errors
    }
    if (didMountRef.current) {
      saveHistory(toStore);
    }
    didMountRef.current = true;
  }, [messages, storageKey]);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages.length, sending]);

  function attachImageFile(file: File | null | undefined) {
    if (!file) return;
    if (!["image/png", "image/webp", "image/jpeg"].includes(file.type)) {
      setErrorMsg("Chỉ hỗ trợ dán / đính kèm tệp ảnh (.png, .jpg, .webp) trong khung chat.");
      return;
    }
    if (file.size > 2.5 * 1024 * 1024) {
      setErrorMsg("Ảnh vượt quá giới hạn 2.5 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result ?? "");
      const base64 = dataUrl.includes(",") ? dataUrl.split(",")[1] : "";
      if (base64) {
        setPastedImage({ base64, mimeType: file.type, previewUrl: dataUrl });
        setErrorMsg(null);
      }
    };
    reader.readAsDataURL(file);
  }

  function handlePaste(e: React.ClipboardEvent) {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith("image/")) {
        const file = items[i].getAsFile();
        if (file) {
          e.preventDefault();
          attachImageFile(file);
          return;
        }
      }
    }
  }

  function handleStop() {
    abortRef.current?.abort();
    abortRef.current = null;
    sendingRef.current = false;
    setSending(false);
    setStatusNotice(null);
  }

  function handleNewChat() {
    handleStop();
    const freshConv = `conv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    setConversationId(freshConv);
    setContextVersion(1);
    setMessages([]);
    setErrorMsg(null);
    setStatusNotice(null);
    setLastSwitchReason(null);
    setPendingCheckpoint(null);
    setPastedImage(null);
    try {
      localStorage.removeItem(storageKey);
      localStorage.setItem(convKey, freshConv);
    } catch {
      // ignore
    }
  }

  async function sendMessage(overrideText?: string, resumeCheckpointId?: string) {
    const text = (overrideText ?? draft).trim();
    if ((!text && !pastedImage && !resumeCheckpointId) || sendingRef.current || sending) return;
    sendingRef.current = true;

    const requestId = (resumeCheckpointId && pendingCheckpoint?.requestId) || `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

    if (!resumeCheckpointId) {
      const userTurn: AdvisorMessage = {
        id: `u_${requestId}`,
        role: "user",
        content: text || "Phân tích ảnh bảng điểm đính kèm.",
        imagePreview: pastedImage?.previewUrl,
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, userTurn]);
      setDraft("");
    }

    const historyForApi = messages.slice(-8).map((m) => ({ role: m.role, content: m.content }));
    const imgToSend = pastedImage;

    setErrorMsg(null);
    setStatusNotice(
      resumeCheckpointId
        ? "Thiên Cơ Luân Chuyển — Đang chuyển sang model dự phòng, tiếp tục xử lý..."
        : null
    );
    setSending(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch("/api/ai-advisor/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          history: historyForApi,
          courses,
          targetGpa4,
          scope,
          imageBase64: imgToSend?.base64,
          imageMimeType: imgToSend?.mimeType,
          conversationId,
          requestId,
          routingMode,
          manualModelId: routingMode === "manual" ? manualModelId : undefined,
          resumeCheckpointId,
        }),
        signal: controller.signal,
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDraft(text);
        setErrorMsg(data.error || `Không thể nhận phản hồi (HTTP ${res.status}).`);
        return;
      }

      if (typeof data.conversationId === "string" && data.conversationId) {
        setConversationId(data.conversationId);
      }
      if (typeof data.contextVersion === "number") {
        setContextVersion(data.contextVersion);
      }
      if (data.usedAi && typeof data.modelUsed === "string" && data.modelUsed) {
        setActiveModel(data.modelUsed);
      }
      if (!data.switched) setLastSwitchReason(null);
      if (data.switched && data.switchReason) {
        setLastSwitchReason(String(data.switchReason));
      }
      if (data.recovered) {
        setStatusNotice("Đã khôi phục tác vụ. Ngữ cảnh được bảo toàn.");
      } else {
        setStatusNotice(null);
      }

      if (data.checkpoint) {
        setPendingCheckpoint(data.checkpoint);
      } else if (data.usedAi) {
        setPastedImage(null);
        if (resumeCheckpointId) setPendingCheckpoint(null);
      } else if (imgToSend) {
        setDraft(text);
      }

      const aiTurn: AdvisorMessage = {
        id: `a_${requestId}`,
        role: "assistant",
        content: String(data.reply ?? "Không có nội dung phản hồi."),
        verifiedPlan: data.verifiedPlan,
        verifiedStudyPlan: data.verifiedStudyPlan,
        usedAi: Boolean(data.usedAi),
        modelUsed: typeof data.modelUsed === "string" ? data.modelUsed : undefined,
        switched: Boolean(data.switched),
        switchReason: typeof data.switchReason === "string" ? data.switchReason : undefined,
        recovered: Boolean(data.recovered),
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev.filter(m => m.id !== aiTurn.id), aiTurn]);
    } catch (err) {
      if (abortRef.current !== controller) return;
      setDraft(text);
      if (err instanceof Error && err.name === "AbortError") {
        setErrorMsg("Đã dừng phản hồi. Ngữ cảnh hội thoại vẫn được giữ nguyên.");
      } else {
        setErrorMsg("Lỗi kết nối đến Thiên Đạo Quân Sư.");
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        sendingRef.current = false;
        setSending(false);
      }
    }
  }

  function handleCopy(id: string, text: string) {
    navigator.clipboard?.writeText(text).then(() => {
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1600);
    });
  }

  const activeModelSpec = availableModels.find((m) => m.id === activeModel);
  const fallbackList = availableModels.filter((m) => m.available && m.id !== activeModel);

  const advisorContext = useMemo(() => {
    const rep = computeFullGpaReport(courses);
    let missingCount = 0;
    let unconfiguredWeights = 0;
    for (const c of courses) {
      if (c.excludedFromGpa || c.specialGrade) continue;
      const ev = rep.evaluatedById[c.id];
      if (!ev || ev.score10 === null) missingCount += 1;
      if (ev && !ev.hasValidWeights) unconfiguredWeights += 1;
    }
    const off4 = rep.officialDtbc.gpa4;
    const proj4 = rep.projectedDtbc.gpa4;
    return {
      total: courses.length,
      off4: off4 !== null && Number.isFinite(off4) ? off4.toFixed(2) : "—",
      proj4: proj4 !== null && Number.isFinite(proj4) ? proj4.toFixed(2) : "—",
      missingCount,
      unconfiguredWeights,
    };
  }, [courses]);

  return (
    <div
      className={`advisor-chat ${compact ? "is-compact" : ""}`}
      id={compact ? "advisor-chat-floating" : "advisor-chat-main"}
      onPaste={handlePaste}
    >
      <div className="advisor-chat-header">
        <div className="advisor-chat-title">
          <Bot size={16} aria-hidden="true" />
          <div>
            <strong>Thiên Đạo Quân Sư — Cố vấn học vụ AI</strong>
            <span className="advisor-chat-sub">
              Phân tích dựa trên lõi tính toán UIT thực tế. Khi gửi, Gemini nhận ngữ cảnh điểm, lịch thi và tin nhắn (hãy che thông tin cá nhân).
            </span>
          </div>
        </div>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={handleNewChat}
          title="Tạo cuộc trò chuyện mới"
          id={compact ? "btn-advisor-new-float" : "btn-advisor-new"}
        >
          <Plus size={13} />
          Mới
        </button>
      </div>

      {/* Live Structured Academic Context Strip (Source of Truth) */}
      {!compact && (
        <div className="advisor-context-strip" aria-label="Ngữ cảnh học vụ đang gửi cho Quân Sư AI">
          <div className="advisor-context-pills">
            <span className="advisor-ctx-pill">
              <ShieldCheck size={12} aria-hidden="true" />
              <span>Lõi UIT ({advisorContext.total} môn)</span>
            </span>
            <span className="advisor-ctx-pill font-mono">
              Chính thức: <strong>{advisorContext.off4}</strong>
            </span>
            <span className="advisor-ctx-pill font-mono">
              Dự kiến: <strong>{advisorContext.proj4}</strong>
            </span>
            <span className="advisor-ctx-pill font-mono">
              Mục tiêu: <strong>{targetGpa4.toFixed(2)}</strong>
            </span>
            {advisorContext.missingCount > 0 && (
              <span className="advisor-ctx-pill font-mono">
                Thiếu điểm: <strong>{advisorContext.missingCount}</strong>
              </span>
            )}
            {advisorContext.unconfiguredWeights > 0 && (
              <span className="advisor-ctx-pill font-mono">
                Chưa đủ %: <strong>{advisorContext.unconfiguredWeights}</strong>
              </span>
            )}
          </div>
          <span className="academy-muted">Không tự ý sửa điểm chính thức</span>
        </div>
      )}

      {/* Thiên Cơ Luân Chuyển — Model Selector & Shared Context Status Bar */}
      <div
        className="advisor-router-bar"
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: "6px",
          padding: "6px 10px",
          fontSize: "0.75rem",
          borderBottom: "1px solid var(--border-subtle, rgba(128,128,128,0.2))",
          background: "var(--bg-subtle, rgba(128,128,128,0.06))",
        }}
      >
        <label style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
          <span style={{ opacity: 0.8 }}>Chế độ:</span>
          <select
            aria-label="Chế độ định tuyến model AI"
            value={routingMode}
            onChange={(e) => setRoutingMode(e.target.value as AdvisorRoutingMode)}
            style={{
              fontSize: "0.75rem",
              padding: "2px 6px",
              borderRadius: "6px",
              border: "1px solid var(--border-subtle, rgba(128,128,128,0.3))",
              background: "var(--bg-card, transparent)",
              color: "inherit",
            }}
          >
            <option value="auto">Tự động (mặc định)</option>
            <option value="economy">Tiết kiệm</option>
            <option value="advanced">Nâng cao</option>
            <option value="manual">Thủ công</option>
          </select>
        </label>

        {routingMode === "manual" && (
          <select
            aria-label="Chọn model thủ công"
            value={manualModelId}
            onChange={(e) => {
              setManualModelId(e.target.value);
              setActiveModel(e.target.value);
            }}
            style={{
              fontSize: "0.75rem",
              padding: "2px 6px",
              borderRadius: "6px",
              border: "1px solid var(--border-subtle, rgba(128,128,128,0.3))",
              background: "var(--bg-card, transparent)",
              color: "inherit",
            }}
          >
            {availableModels.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label} {m.available ? "" : "(Tạm nghỉ)"}
              </option>
            ))}
          </select>
        )}

        <span
          title={`Model dự phòng: ${fallbackList.map((f) => f.shortLabel).join(" → ")}`}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "4px",
            padding: "2px 6px",
            borderRadius: "999px",
            border: "1px solid var(--border-subtle, rgba(128,128,128,0.25))",
          }}
        >
          <span
            style={{
              width: "6px",
              height: "6px",
              borderRadius: "50%",
              background: !activeModelSpec?.available ? "#f59e0b" : "#10b981",
            }}
          />
          <span>{activeModelSpec?.shortLabel ?? activeModel} · {activeModelSpec?.available ? "ListModels ✓" : activeModelSpec?.unavailableReason ?? "Chưa xác minh"}</span>
        </span>

        <span
          title={`Conversation ID: ${conversationId}`}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "3px",
            opacity: 0.8,
          }}
        >
          <ShieldCheck size={12} aria-hidden="true" />
          <span>Ngữ cảnh bảo toàn · v{contextVersion}</span>
        </span>

        {lastSwitchReason && (
          <span style={{ opacity: 0.85, fontStyle: "italic" }}>
            · Đã chuyển ({lastSwitchReason})
          </span>
        )}
      </div>

      {statusNotice && (
        <div
          role="status"
          style={{
            padding: "6px 10px",
            fontSize: "0.78rem",
            background: "var(--accent-soft, rgba(16,185,129,0.12))",
            borderBottom: "1px solid var(--border-subtle, rgba(128,128,128,0.2))",
          }}
        >
          {statusNotice}
        </div>
      )}

      {pendingCheckpoint && (
        <div
          role="status"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "8px",
            padding: "6px 10px",
            fontSize: "0.78rem",
            background: "rgba(245,158,11,0.12)",
            borderBottom: "1px solid rgba(245,158,11,0.3)",
          }}
        >
          <span>Đã lưu tác vụ tạm dừng. Nếu tải lại trang, hãy đính kèm lại ảnh gốc khi cần.</span>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={sending}
            onClick={() => void sendMessage(pendingCheckpoint.pendingPrompt, pendingCheckpoint.taskId)}
          >
            <RefreshCw size={12} />
            Tiếp tục từ checkpoint
          </button>
        </div>
      )}

      <div className="advisor-chat-messages" role="log" aria-live="polite">
        {messages.length === 0 ? (
          <div className="advisor-welcome">
            <p className="advisor-welcome-copy">
              Hỏi bất cứ điều gì về mục tiêu GPA <strong>{targetGpa4.toFixed(2)}</strong>, điểm cuối kỳ cần đạt, môn nên ưu tiên, hoặc dán ảnh bảng điểm bằng <kbd>Ctrl</kbd>+<kbd>V</kbd>.
            </p>
            <div className="advisor-quick-prompts">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  className="advisor-prompt-chip"
                  onClick={() => void sendMessage(q)}
                  disabled={sending}
                >
                  <Sparkles size={12} aria-hidden="true" />
                  <span>{q}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div key={msg.id} className={`advisor-msg is-${msg.role}`}>
              <div className="advisor-msg-meta">
                <strong>{msg.role === "user" ? "Đạo hữu" : "Thiên Đạo Quân Sư"}</strong>
                {msg.role === "assistant" && (
                  <span className="advisor-engine-tag">
                    {msg.usedAi
                      ? `Gemini (${msg.modelUsed ?? "flash-lite"})`
                      : "Thuật toán UIT nội bộ"}
                  </span>
                )}
                {msg.role === "assistant" && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm advisor-copy-btn"
                    onClick={() => handleCopy(msg.id, msg.content)}
                    title="Sao chép câu trả lời"
                  >
                    {copiedId === msg.id ? <Check size={12} /> : <Copy size={12} />}
                    {copiedId === msg.id ? "Đã chép" : "Chép"}
                  </button>
                )}
              </div>

              {msg.imagePreview && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={msg.imagePreview}
                  alt="Ảnh bảng điểm đính kèm"
                  className="advisor-msg-img"
                />
              )}

              <SimpleMarkdownView content={msg.content} />

              {msg.verifiedPlan && msg.verifiedPlan.proposals.length > 0 && (
                <div className="advisor-plan-card">
                  <div className="advisor-plan-head">
                    <strong>{msg.verifiedPlan.title}</strong>
                    <span className="font-mono advisor-plan-gpa">
                      GPA xác minh:{" "}
                      {msg.verifiedPlan.verifiedGpa4 !== null ? msg.verifiedPlan.verifiedGpa4.toFixed(2) : "—"} / 4.0 (
                      {msg.verifiedPlan.verifiedGpa10 !== null ? msg.verifiedPlan.verifiedGpa10.toFixed(2) : "—"} / 10)
                    </span>
                  </div>
                  <div className="advisor-plan-rows">
                    {msg.verifiedPlan.proposals.map((p) => (
                      <div className="advisor-plan-row" key={p.courseId}>
                        <span className="exam-code-badge font-mono">{p.courseCode}</span>
                        <span className="advisor-plan-name">{p.name}</span>
                        <span className="font-mono">
                          → <strong>{p.targetScore10.toFixed(1)}</strong> ({p.targetLetter})
                          {p.requiredFinalScore !== null
                            ? ` · CK ≥ ${p.requiredFinalScore.toFixed(1)}`
                            : ""}
                        </span>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      onApplyPlan(msg.verifiedPlan!.proposals, msg.verifiedPlan!.title);

                    }}
                    id={`btn-apply-ai-plan-${msg.id}`}
                  >
                    <Check size={14} />
                    Xem lại và áp dụng mục tiêu
                  </button>
                </div>
              )}

              {msg.verifiedStudyPlan && msg.verifiedStudyPlan.sessions.length > 0 && onApplyStudyPlan && (
                <div className="advisor-plan-card">
                  <div className="advisor-plan-head">
                    <strong>{msg.verifiedStudyPlan.title}</strong>
                    <span className="font-mono advisor-plan-gpa">
                      {msg.verifiedStudyPlan.sessions.length} buổi học · Không trùng lịch
                    </span>
                  </div>
                  <div className="advisor-plan-rows">
                    {msg.verifiedStudyPlan.sessions.slice(0, 6).map((s) => (
                      <div className="advisor-plan-row" key={s.id}>
                        <span className="exam-code-badge font-mono">{s.courseCode}</span>
                        <span className="advisor-plan-name">
                          Thứ {s.dayOfWeek === 7 ? "CN" : s.dayOfWeek + 1} · {s.startTime}–{s.endTime}
                        </span>
                        <span className="font-mono">
                          {s.pomodoroCount} Pomodoro ({s.durationMinutes}p)
                        </span>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      onApplyStudyPlan(
                        msg.verifiedStudyPlan!.sessions,
                        msg.verifiedStudyPlan!.mode,
                        msg.verifiedStudyPlan!.freeHoursPerDay,
                        msg.verifiedStudyPlan!.title
                      );

                    }}
                    id={`btn-apply-ai-study-${msg.id}`}
                  >
                    <CalendarClock size={14} />
                    Xem lại và áp dụng lịch
                  </button>
                </div>
              )}
            </div>
          ))
        )}

        {sending && (
          <div className="advisor-msg is-assistant is-loading">
            <Loader2 size={14} className="spin" />
            <span>Thiên Đạo Quân Sư đang phân tích dữ liệu UIT...</span>
          </div>
        )}
        <div ref={listEndRef} />
      </div>

      {errorMsg && (
        <div className="advisor-error" role="alert">
          {errorMsg}
        </div>
      )}

      {pastedImage && (
        <div className="advisor-pasted-preview">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={pastedImage.previewUrl} alt="Ảnh đã dán" />
          <span>Ảnh đính kèm sẵn sàng gửi</span>
          <button
            type="button"
            className="btn btn-ghost btn-sm icon-only-btn"
            onClick={() => setPastedImage(null)}
            aria-label="Xóa ảnh đính kèm"
          >
            <X size={13} />
          </button>
        </div>
      )}

      <form
        className="advisor-input-bar"
        onSubmit={(e) => {
          e.preventDefault();
          void sendMessage();
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.stopPropagation();
        }}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="sr-only"
          onChange={(e) => {
            attachImageFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <button
          type="button"
          className="btn btn-ghost btn-sm icon-only-btn"
          onClick={() => fileInputRef.current?.click()}
          title="Đính kèm ảnh bảng điểm (hoặc nhấn Ctrl+V)"
          aria-label="Đính kèm ảnh bảng điểm"
        >
          <ImagePlus size={15} />
        </button>

        <input
          type="text"
          className="input advisor-text-input"
          placeholder="Hỏi Quân Sư về GPA, điểm cuối kỳ, ôn thi... (Ctrl+V dán ảnh)"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          disabled={sending}
          id={compact ? "advisor-input-float" : "advisor-input-main"}
        />

        {sending ? (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={handleStop}
            title="Dừng phản hồi"
          >
            <Square size={13} />
            Dừng
          </button>
        ) : (
          <button
            type="submit"
            className="btn btn-primary btn-sm"
            disabled={!draft.trim() && !pastedImage}
            id={compact ? "btn-advisor-send-float" : "btn-advisor-send"}
          >
            <Send size={13} />
            Gửi
          </button>
        )}
      </form>
    </div>
  );
});
