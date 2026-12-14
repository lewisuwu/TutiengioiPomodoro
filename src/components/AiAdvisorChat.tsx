"use client";

import React, { useEffect, useRef, useState } from "react";
import type { OptimizerCourseProposal, UitCourseRecord } from "@/lib/uitGpaEngine";
import type { StudyMode, StudySessionSlot } from "@/lib/studyPlannerEngine";
import {
  Bot,
  CalendarClock,
  Check,
  Copy,
  ImagePlus,
  Loader2,
  Plus,
  Send,
  Sparkles,
  Square,
  X,
} from "lucide-react";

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
  "Tôi muốn đạt mục tiêu GPA hiện tại thì mỗi môn cần bao nhiêu điểm?",
  "Nếu một môn chỉ đạt 7.5 thì ảnh hưởng gì đến GPA?",
  "Môn nào cần ưu tiên nhất và cuối kỳ cần tối thiểu bao nhiêu?",
  "Tôi chỉ có 3 tiếng mỗi ngày, hãy lập lịch ôn thi & Pomodoro",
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

function SimpleMarkdownView({ content }: { content: string }) {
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
}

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

  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [appliedMsgId, setAppliedMsgId] = useState<string | null>(null);
  const [appliedStudyId, setAppliedStudyId] = useState<string | null>(null);
  const [pastedImage, setPastedImage] = useState<{
    base64: string;
    mimeType: string;
    previewUrl: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const listEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const didMountRef = useRef(false);

  useEffect(() => {
    const toStore = messages.slice(-16).map((m) => ({
      id: m.id,
      role: m.role,
      content: m.content,
      usedAi: m.usedAi,
      modelUsed: m.modelUsed,
      createdAt: m.createdAt,
    }));
    try {
      localStorage.setItem(storageKey, JSON.stringify(toStore));
    } catch {
      // ignore quota errors
    }
    if (didMountRef.current && onSaveHistory) {
      onSaveHistory(toStore);
    }
    didMountRef.current = true;
  }, [messages, storageKey, onSaveHistory]);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages.length, sending]);

  function attachImageFile(file: File | null | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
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
    setSending(false);
  }

  function handleNewChat() {
    handleStop();
    setMessages([]);
    setErrorMsg(null);
    setPastedImage(null);
    try {
      localStorage.removeItem(storageKey);
    } catch {
      // ignore
    }
  }

  async function sendMessage(overrideText?: string) {
    const text = (overrideText ?? draft).trim();
    if ((!text && !pastedImage) || sending) return;

    const userTurn: AdvisorMessage = {
      id: `u_${Date.now()}`,
      role: "user",
      content: text || "Phân tích ảnh bảng điểm đính kèm.",
      imagePreview: pastedImage?.previewUrl,
      createdAt: new Date().toISOString(),
    };

    const historyForApi = messages.slice(-8).map((m) => ({ role: m.role, content: m.content }));
    const imgToSend = pastedImage;

    setMessages((prev) => [...prev, userTurn]);
    setDraft("");
    setPastedImage(null);
    setErrorMsg(null);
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
        }),
        signal: controller.signal,
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.error || `Không thể nhận phản hồi (HTTP ${res.status}).`);
        return;
      }

      const aiTurn: AdvisorMessage = {
        id: `a_${Date.now()}`,
        role: "assistant",
        content: String(data.reply ?? "Không có nội dung phản hồi."),
        verifiedPlan: data.verifiedPlan,
        verifiedStudyPlan: data.verifiedStudyPlan,
        usedAi: Boolean(data.usedAi),
        modelUsed: typeof data.modelUsed === "string" ? data.modelUsed : undefined,
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, aiTurn]);
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        setErrorMsg("Đã dừng phản hồi.");
      } else {
        setErrorMsg("Lỗi kết nối đến Thiên Đạo Quân Sư.");
      }
    } finally {
      abortRef.current = null;
      setSending(false);
    }
  }

  function handleCopy(id: string, text: string) {
    navigator.clipboard?.writeText(text).then(() => {
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1600);
    });
  }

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
            <strong>Thiên Đạo Quân Sư</strong>
            <span className="advisor-chat-sub">
              Đồng bộ bảng điểm UIT, lịch thi & Pomodoro · Không tự sửa dữ liệu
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
                      setAppliedMsgId(msg.id);
                    }}
                    id={`btn-apply-ai-plan-${msg.id}`}
                  >
                    <Check size={14} />
                    {appliedMsgId === msg.id
                      ? "Đã áp dụng vào bảng điểm dự kiến"
                      : "Áp dụng phương án vào bảng điểm dự kiến"}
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
                      setAppliedStudyId(msg.id);
                    }}
                    id={`btn-apply-ai-study-${msg.id}`}
                  >
                    <CalendarClock size={14} />
                    {appliedStudyId === msg.id
                      ? "Đã áp dụng vào Thời khóa biểu tự học"
                      : "Áp dụng thời khóa biểu tự học"}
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
