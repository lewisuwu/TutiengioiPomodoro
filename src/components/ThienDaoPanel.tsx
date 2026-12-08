"use client";

import React, { useEffect, useState } from "react";
import { getVietnamDateKey, MORTAL_REALM, REALMS } from "@/lib/realms";
import type { DailyQuoteItem, UserProfile } from "@/lib/types";
import {
  Crown,
  DoorOpen,
  Flame,
  Music,
  Quote,
  Send,
  Sparkles,
  Trash2,
  Zap,
} from "lucide-react";

interface ThienDaoPanelProps {
  user: UserProfile;
  dailyQuote?: DailyQuoteItem | null;
  onDailyQuoteUpdated?: (quote: DailyQuoteItem | null) => void;
  onRefreshWorld?: () => Promise<void>;
  onRefreshAll: () => Promise<void>;
  onNotify: (msg: string) => void;
  onReplayGate: () => void;
  onReplayWelcomeAudio: () => void;
  onPreviewBreakthrough: (outcome: "success" | "fail") => void;
  onOpenRealBreakthrough: () => void;
  onTestBroadcastPopup?: (message: string, isThienDao?: boolean) => void;
}

const ALL_LEVEL_OPTIONS = [MORTAL_REALM, ...REALMS];

const QUOTE_SUGGESTIONS = [
  "Tâm tĩnh như thủy, đạo tự thành; một niệm chuyên nhất, vạn kiếp thông minh.",
  "Đừng sợ tiến chậm, chỉ sợ dừng chân; mỗi khắc bế quan đều đưa đạo hữu tiến gần Tiên Đạo.",
  "Gió lớn chẳng lay người vững tâm, tạp niệm chẳng loạn kẻ chuyên cần.",
];

export function ThienDaoPanel({
  user,
  dailyQuote,
  onDailyQuoteUpdated,
  onRefreshWorld,
  onRefreshAll,
  onNotify,
  onReplayGate,
  onReplayWelcomeAudio,
  onPreviewBreakthrough,
  onOpenRealBreakthrough,
  onTestBroadcastPopup,
}: ThienDaoPanelProps) {
  const [targetLevel, setTargetLevel] = useState<number>(user.realmLevel);
  const [cancelInput, setCancelInput] = useState<number>(
    user.preferences.cancelCount || 0
  );
  const [mortalMinsInput, setMortalMinsInput] = useState<number>(
    user.preferences.mortalMinutesDone || 0
  );
  const [streakInput, setStreakInput] = useState<number>(user.streakDays);
  const [broadcastMsg, setBroadcastMsg] = useState("");
  const [quoteInput, setQuoteInput] = useState(dailyQuote?.message || "");
  const [busy, setBusy] = useState(false);

  const todayKey = getVietnamDateKey();
  const activeQuote =
    dailyQuote && dailyQuote.dateKey === todayKey ? dailyQuote : null;

  useEffect(() => {
    setQuoteInput(activeQuote?.message || "");
  }, [activeQuote?.message]);

  async function callThienDao(payload: Record<string, unknown>) {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/thien-dao", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        onNotify(data.error || "Thao tác Thiên Đạo thất bại.");
        return null;
      }
      if ("dailyQuote" in data) {
        onDailyQuoteUpdated?.(data.dailyQuote ?? null);
      }
      if (data.message) onNotify(data.message);
      await Promise.all([onRefreshAll(), onRefreshWorld ? onRefreshWorld() : Promise.resolve()]);
      return data;
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack-lg">
      <section className="surface">
        <div className="row-wrap" style={{ justifyContent: "space-between" }}>
          <div className="row-wrap" style={{ gap: 10 }}>
            <Crown size={22} color="var(--accent-gold)" />
            <div>
              <h2 style={{ fontSize: "1.3rem" }}>
                Thiên Đạo Điện — Quyền Năng Tối Cao (Chỉ dành cho Lewis)
              </h2>
              <p className="surface-subtitle">
                Tự do điều chỉnh cảnh giới, Linh Khí, ban Thánh Ngôn hằng ngày và kích hoạt mọi hiệu ứng tức thì.
              </p>
            </div>
          </div>
          <span className="tag" style={{ color: "var(--accent-gold)" }}>
            Role: Thiên Đạo
          </span>
        </div>
      </section>

      {/* Daily Thiên Đạo Quote Decree (Persists until 00:00 Vietnam midnight) */}
      <section className="surface stack-md">
        <div className="surface-header" style={{ marginBottom: 4 }}>
          <div>
            <h2>Ban Thánh Ngôn Thiên Đạo Hôm Nay (Quote)</h2>
            <p className="surface-subtitle">
              Hiển thị nổi bật tại khung giữa Bế Quan cho toàn bộ đạo hữu và tự động giữ nguyên tới khi sang ngày mới (00:00 giờ VN).
            </p>
          </div>
          <Quote size={18} color="var(--accent-gold)" />
        </div>

        {activeQuote && (
          <div className="td-panel-quote-preview">
            <div className="row-wrap" style={{ justifyContent: "space-between", marginBottom: 6 }}>
              <span className="tag" style={{ color: "var(--accent-gold)" }}>
                ✦ Đang lưu giữ hôm nay ({activeQuote.dateKey})
              </span>
              <span style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                Tự động hết hạn lúc 00:00 ngày mới
              </span>
            </div>
            <p className="font-serif" style={{ fontSize: "1rem", fontStyle: "italic", color: "var(--text-primary)" }}>
              “{activeQuote.message}”
            </p>
          </div>
        )}

        <form
          className="stack-sm"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!quoteInput.trim()) return;
            await callThienDao({
              action: "set_daily_quote",
              message: quoteInput.trim(),
            });
          }}
        >
          <textarea
            id="td-daily-quote-input"
            className="input"
            rows={2}
            maxLength={260}
            style={{ width: "100%", resize: "vertical", minHeight: 68, lineHeight: 1.5 }}
            placeholder="Nhập câu nói (Thánh Ngôn / Quote) do Thiên Đạo ban xuống cho ngày hôm nay..."
            value={quoteInput}
            onChange={(e) => setQuoteInput(e.target.value)}
          />

          <div className="row-wrap" style={{ gap: 6 }}>
            <span style={{ fontSize: "0.76rem", color: "var(--text-muted)" }}>Gợi ý nhanh:</span>
            {QUOTE_SUGGESTIONS.map((s, idx) => (
              <button
                key={idx}
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ fontSize: "0.75rem", padding: "4px 10px" }}
                onClick={() => setQuoteInput(s)}
              >
                Mẫu {idx + 1}
              </button>
            ))}
          </div>

          <div className="row-wrap" style={{ justifyContent: "space-between", gap: 10 }}>
            <span style={{ fontSize: "0.76rem", color: "var(--text-muted)" }}>
              {quoteInput.trim().length}/260 ký tự
            </span>
            <div className="row-wrap" style={{ gap: 8 }}>
              {activeQuote && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={busy}
                  onClick={() => callThienDao({ action: "clear_daily_quote" })}
                  id="td-btn-clear-quote"
                >
                  <Trash2 size={14} />
                  Thu Hồi
                </button>
              )}
              <button
                type="submit"
                className="btn btn-gold btn-sm"
                disabled={busy || !quoteInput.trim()}
                id="td-btn-set-quote"
              >
                <Sparkles size={14} />
                {activeQuote ? "Cập Nhật Thánh Ngôn Hôm Nay" : "Ban Thánh Ngôn Hôm Nay"}
              </button>
            </div>
          </div>
        </form>
      </section>

      {/* 1-Click Visual & Audio Effect Testers */}
      <section className="surface stack-md">
        <div className="surface-header" style={{ marginBottom: 4 }}>
          <div>
            <h2>Test Hiệu Ứng & Âm Thanh (1-Click)</h2>
            <p className="surface-subtitle">
              Xem thử tức thì mọi hiệu ứng mà không cần chờ hay tiêu tốn Tu Vi
            </p>
          </div>
          <Sparkles size={18} color="var(--accent-gold)" />
        </div>

        <div className="row-wrap" style={{ gap: 10 }}>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onReplayGate}
            id="td-test-gate"
          >
            <DoorOpen size={16} />
            Test Cánh Cổng Mở 4s
          </button>

          <button
            type="button"
            className="btn btn-secondary"
            onClick={onReplayWelcomeAudio}
            id="td-test-audio-popup"
          >
            <Music size={16} />
            Test /daohuu.mp3 & Pop-up Dịch
          </button>

          <button
            type="button"
            className="btn btn-gold"
            onClick={() => onPreviewBreakthrough("success")}
            id="td-test-bt-success"
          >
            <Sparkles size={16} />
            Test Đột Phá Thành Công (Sét → Hoa Nở)
          </button>

          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onPreviewBreakthrough("fail")}
            id="td-test-bt-fail"
          >
            <Zap size={16} />
            Test Đột Phá Thất Bại (Sét Đánh Tơi Tả)
          </button>

          <button
            type="button"
            className="btn btn-jade"
            onClick={onOpenRealBreakthrough}
            id="td-open-real-bt"
          >
            <Flame size={16} />
            Mở Hộp Thoại Đột Phá Thật
          </button>

          <button
            type="button"
            className="btn btn-ghost"
            onClick={() =>
              (onTestBroadcastPopup || onNotify)(
                "Thiên Đạo Lewis vừa xuất trần!",
                true
              )
            }
            id="td-test-join-toast"
          >
            Test Pop-up Thiên Đạo Xuất Trần
          </button>
        </div>
      </section>

      <div className="grid-two-col">
        {/* Realm & EXP Manipulation */}
        <section className="surface stack-md">
          <div className="surface-header" style={{ marginBottom: 4 }}>
            <div>
              <h2>Điều Chỉnh Cảnh Giới & Tu Vi</h2>
              <p className="surface-subtitle">
                Nhảy thẳng tới bất kỳ bậc nào từ Phàm Nhân (0) đến Chân Tiên (46)
              </p>
            </div>
          </div>

          <div className="row-wrap">
            <select
              className="select"
              style={{ flex: 1, minWidth: 200 }}
              value={targetLevel}
              onChange={(e) => setTargetLevel(Number(e.target.value))}
              id="td-select-realm"
            >
              {ALL_LEVEL_OPTIONS.map((r) => (
                <option key={r.level} value={r.level}>
                  [{r.level}] {r.fullName} — {r.requiredExp.toLocaleString("vi-VN")} Linh Khí
                </option>
              ))}
            </select>
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy}
              onClick={() => callThienDao({ action: "set_realm", level: targetLevel })}
              id="td-btn-set-realm"
            >
              Đổi Cảnh Giới
            </button>
          </div>

          <div className="row-wrap" style={{ gap: 8 }}>
            <button
              type="button"
              className="btn btn-gold btn-sm"
              disabled={busy}
              onClick={() => callThienDao({ action: "fill_next_realm" })}
              id="td-btn-fill-exp"
            >
              Đổ Đầy Linh Khí Đột Phá Ngay
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={busy}
              onClick={() => callThienDao({ action: "add_exp", amount: 1000 })}
            >
              +1,000 Linh Khí
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={busy}
              onClick={() => callThienDao({ action: "add_exp", amount: 25000 })}
            >
              +25,000 Linh Khí
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={busy}
              onClick={() => callThienDao({ action: "add_stones", amount: 10000 })}
            >
              +10,000 Linh Thạch
            </button>
          </div>
        </section>

        {/* Penalty & Broadcast Controls */}
        <section className="surface stack-md">
          <div className="surface-header" style={{ marginBottom: 4 }}>
            <div>
              <h2>Chỉnh Án Phạt (15 Lần Hủy / Phàm Nhân) & Truyền Âm</h2>
              <p className="surface-subtitle">
                Đặt sẵn 15/15 lần hủy để thử hủy 1 phiên là thấy ngay hiệu ứng hạ 2 bậc / Phàm Nhân
              </p>
            </div>
          </div>

          <div className="row-wrap">
            <div className="field-group" style={{ flex: 1, minWidth: 95 }}>
              <label className="field-label" htmlFor="td-cancel-count">
                Số lần hủy (/15)
              </label>
              <input
                id="td-cancel-count"
                type="number"
                min={0}
                max={20}
                className="input font-mono"
                value={cancelInput}
                onChange={(e) => setCancelInput(Number(e.target.value) || 0)}
              />
            </div>
            <div className="field-group" style={{ flex: 1, minWidth: 95 }}>
              <label className="field-label" htmlFor="td-mortal-mins">
                Phàm Nhân (/30p)
              </label>
              <input
                id="td-mortal-mins"
                type="number"
                min={0}
                max={30}
                className="input font-mono"
                value={mortalMinsInput}
                onChange={(e) => setMortalMinsInput(Number(e.target.value) || 0)}
              />
            </div>
            <div className="field-group" style={{ flex: 1, minWidth: 95 }}>
              <label className="field-label" htmlFor="td-streak">
                Chuỗi ngày
              </label>
              <input
                id="td-streak"
                type="number"
                min={0}
                className="input font-mono"
                value={streakInput}
                onChange={(e) => setStreakInput(Number(e.target.value) || 0)}
              />
            </div>
          </div>

          <div className="row-wrap">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={busy}
              onClick={() => {
                setCancelInput(15);
                void callThienDao({
                  action: "set_stats",
                  cancelCount: 15,
                  mortalMinutesDone: mortalMinsInput,
                  streakDays: streakInput,
                });
              }}
            >
              Đặt nhanh 15/15 hủy
            </button>
            <button
              type="button"
              className="btn btn-jade btn-sm"
              disabled={busy}
              onClick={() =>
                callThienDao({
                  action: "set_stats",
                  cancelCount: cancelInput,
                  mortalMinutesDone: mortalMinsInput,
                  streakDays: streakInput,
                })
              }
            >
              Lưu Thông Số
            </button>
          </div>

          <form
            className="row-wrap"
            style={{ paddingTop: 10, borderTop: "1px solid var(--border-subtle)" }}
            onSubmit={async (e) => {
              e.preventDefault();
              if (!broadcastMsg.trim()) return;
              await callThienDao({
                action: "broadcast_log",
                eventType: "THIEN_DAO",
                message: broadcastMsg.trim(),
              });
              setBroadcastMsg("");
            }}
          >
            <input
              className="input"
              style={{ flex: 1, minWidth: 180 }}
              placeholder="Gửi truyền âm Thiên Đạo (chỉ hiện nội dung tin nhắn)..."
              value={broadcastMsg}
              onChange={(e) => setBroadcastMsg(e.target.value)}
            />
            <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
              <Send size={14} />
              Truyền Âm
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
