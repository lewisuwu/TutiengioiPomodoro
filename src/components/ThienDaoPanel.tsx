"use client";

import React, { useEffect, useState } from "react";
import { getVietnamDateKey, MORTAL_REALM, REALMS } from "@/lib/realms";
import { REALM_BREAKTHROUGH_THEME_LIST } from "@/lib/realmBreakthroughThemes";
import type {
  DailyQuoteItem,
  TruyenAmConfig,
  TruyenAmStyle,
  UserProfile,
} from "@/lib/types";
import {
  Crown,
  DoorOpen,
  Eye,
  Flame,
  Music,
  Quote,
  ScrollText,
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
  onPreviewBreakthrough: (outcome: "success" | "fail", realmMajor?: number) => void;
  onOpenRealBreakthrough: () => void;
  onTestBroadcastPopup?: (message: string, isThienDao?: boolean) => void;
  onPreviewTruyenAm?: (message: string, config: TruyenAmConfig) => void;
}

const ALL_LEVEL_OPTIONS = [MORTAL_REALM, ...REALMS];

const QUOTE_SUGGESTIONS = [
  "Tâm tĩnh như thủy, đạo tự thành; một niệm chuyên nhất, vạn kiếp thông minh.",
  "Đừng sợ tiến chậm, chỉ sợ dừng chân; mỗi khắc bế quan đều đưa đạo hữu tiến gần Tiên Đạo.",
  "Gió lớn chẳng lay người vững tâm, tạp niệm chẳng loạn kẻ chuyên cần.",
];

const TRUYEN_AM_STYLES: Array<{
  id: TruyenAmStyle;
  name: string;
  desc: string;
  accent: string;
  bg: string;
}> = [
  {
    id: "ancient_scroll",
    name: "Cuộn Sách Cổ Phong",
    desc: "Giấy tuyên ấm, dễ đọc văn bản dài",
    accent: "#b53328",
    bg: "#f5e9d0",
  },
  {
    id: "imperial_gold",
    name: "Hoàng Kim Thánh Chỉ",
    desc: "Sơn mài đen-vàng đế vương uy nghiêm",
    accent: "#e6c16c",
    bg: "#1c160d",
  },
  {
    id: "jade_slip",
    name: "Ngọc Giản Thanh Bích",
    desc: "Ngọc bích dịu mắt, thanh tao",
    accent: "#5ed6b8",
    bg: "#0d211d",
  },
  {
    id: "violet_thunder",
    name: "Tử Tiêu Đạo Văn",
    desc: "Tím huyền ảo viền kim quang",
    accent: "#b799ff",
    bg: "#171129",
  },
  {
    id: "crimson_edict",
    name: "Huyết Dụ Tông Lệnh",
    desc: "Đỏ thẫm khẩn cấp, chấn động",
    accent: "#f06a5c",
    bg: "#260f12",
  },
];

const TRUYEN_AM_SEALS = ["勅", "道", "令", "天", "仙", "書"];
const TRUYEN_AM_DURATIONS: Array<{ value: number; label: string }> = [
  { value: 0, label: "Giữ tới khi đóng" },
  { value: 10, label: "10s" },
  { value: 15, label: "15s" },
  { value: 30, label: "30s" },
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
  onPreviewTruyenAm,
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
  const [taStyle, setTaStyle] = useState<TruyenAmStyle>("ancient_scroll");
  const [taTitle, setTaTitle] = useState("THIÊN ĐẠO TRUYỀN ÂM");
  const [taSeal, setTaSeal] = useState("勅");
  const [taDuration, setTaDuration] = useState(0);
  const [taAlign, setTaAlign] = useState<"left" | "center">("left");
  const [quoteInput, setQuoteInput] = useState(dailyQuote?.message || "");
  const [previewRealmMajor, setPreviewRealmMajor] = useState<number>(3);
  const [busy, setBusy] = useState(false);

  const todayKey = getVietnamDateKey();
  const activeQuote =
    dailyQuote && dailyQuote.dateKey === todayKey ? dailyQuote : null;

  useEffect(() => {
    setQuoteInput(activeQuote?.message || "");
  }, [activeQuote?.message]);

  useEffect(() => {
    setTargetLevel(user.realmLevel);
    setCancelInput(user.preferences.cancelCount || 0);
    setMortalMinsInput(user.preferences.mortalMinutesDone || 0);
    setStreakInput(user.streakDays);
  }, [
    user.realmLevel,
    user.preferences.cancelCount,
    user.preferences.mortalMinutesDone,
    user.streakDays,
  ]);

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
                Tự do điều chỉnh cảnh giới, Linh Khí, ban Thánh Ngôn hằng ngày và phát văn bản truyền âm tới toàn cõi.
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

      {/* Customizable Thiên Đạo Truyền Âm — Multi-line Document & Selectable Textbox */}
      <section className="surface stack-md">
        <div className="surface-header" style={{ marginBottom: 4 }}>
          <div>
            <h2>Thiên Đạo Truyền Âm — Soạn Văn Bản & Chọn Khung Textbox</h2>
            <p className="surface-subtitle">
              Soạn văn bản nhiều dòng (tối đa 2.000 ký tự, giữ nguyên xuống dòng/đoạn văn) và chọn kiểu hộp Textbox hiển thị cho mọi đạo hữu.
            </p>
          </div>
          <ScrollText size={18} color="var(--accent-gold)" />
        </div>

        <form
          className="stack-md"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!broadcastMsg.trim()) return;
            await callThienDao({
              action: "broadcast_log",
              eventType: "THIEN_DAO",
              message: broadcastMsg.trim(),
              style: taStyle,
              title: taTitle.trim() || "THIÊN ĐẠO TRUYỀN ÂM",
              seal: taSeal.trim() || "勅",
              durationSec: taDuration,
              align: taAlign,
            });
            setBroadcastMsg("");
          }}
        >
          {/* 5 Selectable Textbox Themes */}
          <div className="field-group">
            <span className="field-label">Chọn mẫu hộp Textbox hiển thị</span>
            <div className="td-ta-style-grid">
              {TRUYEN_AM_STYLES.map((st) => {
                const active = taStyle === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    className={`td-ta-style-pill ${active ? "active" : ""}`}
                    onClick={() => setTaStyle(st.id)}
                  >
                    <span
                      className="td-ta-style-dot"
                      style={{
                        background: st.bg,
                        borderColor: st.accent,
                      }}
                    />
                    <span className="td-ta-style-meta">
                      <strong>{st.name}</strong>
                      <small>{st.desc}</small>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="row-wrap" style={{ gap: 12, alignItems: "flex-end" }}>
            <div className="field-group" style={{ flex: 2, minWidth: 190 }}>
              <label className="field-label" htmlFor="td-ta-title">
                Tiêu đề Văn Bản
              </label>
              <input
                id="td-ta-title"
                className="input"
                maxLength={48}
                placeholder="VD: THIÊN ĐẠO TRUYỀN ÂM / THÁNH CHỈ / THÔNG BÁO..."
                value={taTitle}
                onChange={(e) => setTaTitle(e.target.value)}
              />
            </div>

            <div className="field-group" style={{ flex: 1, minWidth: 185 }}>
              <label className="field-label" htmlFor="td-ta-seal">
                Ấn Triện (1 chữ)
              </label>
              <div className="row-wrap" style={{ gap: 5 }}>
                {TRUYEN_AM_SEALS.map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    className={`preset-chip ${taSeal === ch ? "active" : ""}`}
                    style={{ padding: "5px 9px", fontFamily: "var(--font-serif), serif" }}
                    onClick={() => setTaSeal(ch)}
                  >
                    {ch}
                  </button>
                ))}
                <input
                  id="td-ta-seal"
                  className="input"
                  style={{ width: 42, padding: "5px 6px", textAlign: "center" }}
                  maxLength={2}
                  value={taSeal}
                  onChange={(e) => setTaSeal(e.target.value.slice(0, 2))}
                  title="Hoặc tự nhập 1 chữ ấn triện"
                />
              </div>
            </div>
          </div>

          <div className="row-wrap" style={{ gap: 16, alignItems: "flex-end" }}>
            <div className="field-group">
              <span className="field-label">Căn lề văn bản</span>
              <div className="row-wrap" style={{ gap: 6 }}>
                <button
                  type="button"
                  className={`preset-chip ${taAlign === "left" ? "active" : ""}`}
                  style={{ padding: "5px 12px" }}
                  onClick={() => setTaAlign("left")}
                >
                  Căn Trái (Văn bản)
                </button>
                <button
                  type="button"
                  className={`preset-chip ${taAlign === "center" ? "active" : ""}`}
                  style={{ padding: "5px 12px" }}
                  onClick={() => setTaAlign("center")}
                >
                  Căn Giữa (Thơ / Thánh Chỉ)
                </button>
              </div>
            </div>

            <div className="field-group">
              <span className="field-label">Chế độ đóng hộp</span>
              <div className="row-wrap" style={{ gap: 5 }}>
                {TRUYEN_AM_DURATIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`preset-chip ${taDuration === opt.value ? "active" : ""}`}
                    style={{ padding: "5px 10px" }}
                    onClick={() => setTaDuration(opt.value)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="td-ta-message">
              Nội dung Văn Bản Truyền Âm (hỗ trợ xuống dòng nhiều đoạn)
            </label>
            <textarea
              id="td-ta-message"
              className="input td-ta-doc-textarea"
              rows={5}
              maxLength={2000}
              placeholder={"Soạn thảo văn bản, thông báo, lời dặn dò hoặc thơ tu tiên...\nBấm Enter để xuống dòng thoải mái."}
              value={broadcastMsg}
              onChange={(e) => setBroadcastMsg(e.target.value)}
            />
          </div>

          <div className="row-wrap" style={{ justifyContent: "space-between", gap: 10 }}>
            <span style={{ fontSize: "0.76rem", color: "var(--text-muted)" }}>
              {broadcastMsg.trim().length}/2.000 ký tự • Mở thành hộp Văn Bản riêng biệt
            </span>
            <div className="row-wrap" style={{ gap: 8 }}>
              {onPreviewTruyenAm && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() =>
                    onPreviewTruyenAm(
                      broadcastMsg.trim() ||
                        "Chư vị đạo hữu chú ý:\n\nHôm nay thiên địa linh khí dồi dào, mong các đạo hữu giữ vững đạo tâm, chuyên tâm bế quan hoàn thành mục tiêu đã định.\n\n— Thiên Đạo Lewis kính bút.",
                      {
                        style: taStyle,
                        title: taTitle.trim() || "THIÊN ĐẠO TRUYỀN ÂM",
                        seal: Array.from(taSeal.trim())[0] || "勅",
                        durationSec: taDuration,
                        align: taAlign,
                      }
                    )
                  }
                  id="td-btn-preview-truyen-am"
                >
                  <Eye size={14} />
                  Xem Trước Textbox
                </button>
              )}
              <button
                type="submit"
                className="btn btn-primary btn-sm"
                disabled={busy || !broadcastMsg.trim()}
                id="td-btn-send-truyen-am"
              >
                <Send size={14} />
                Phát Văn Bản Toàn Cõi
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

          <div className="row-wrap" style={{ gap: 8, alignItems: "center" }}>
            <select
              className="select"
              value={previewRealmMajor}
              onChange={(e) => setPreviewRealmMajor(Number(e.target.value))}
              aria-label="Chọn cảnh giới xem thử hiệu ứng đột phá"
              style={{ maxWidth: 260 }}
            >
              {REALM_BREAKTHROUGH_THEME_LIST.map((item) => (
                <option key={item.majorIndex} value={item.majorIndex}>
                  {item.majorIndex}. {item.majorName} — {item.effectTitle}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="btn btn-gold"
              onClick={() => onPreviewBreakthrough("success", previewRealmMajor)}
              id="td-test-bt-success"
            >
              <Sparkles size={16} />
              Test Đột Phá Thành Công (10 Cảnh Giới)
            </button>
          </div>

          <button
            type="button"
            className="btn btn-danger"
            onClick={() => onPreviewBreakthrough("fail")}
            id="td-test-bt-fail"
          >
            <Zap size={16} />
            Test Đột Phá Thất Bại (Tru Tiên Kiếm Vỡ Màn Hình)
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
        </section>
      </div>
    </div>
  );
}
