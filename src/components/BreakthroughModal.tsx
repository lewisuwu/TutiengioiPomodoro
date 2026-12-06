"use client";

import React, { useState } from "react";
import { audioEngine } from "@/lib/audio";
import { getBreakthroughSuccessRate } from "@/lib/realms";
import type { UserProfile } from "@/lib/types";
import { AlertTriangle, Sparkles, X, Zap } from "lucide-react";

interface BreakthroughModalProps {
  user: UserProfile;
  previewOutcome?: "success" | "fail" | null;
  onClose: () => void;
  onCompleted: () => Promise<void>;
  onNotify: (msg: string) => void;
}

type ModalPhase = "confirm" | "lightning" | "success" | "fail";

export function BreakthroughModal({
  user,
  previewOutcome = null,
  onClose,
  onCompleted,
  onNotify,
}: BreakthroughModalProps) {
  const [phase, setPhase] = useState<ModalPhase>(
    previewOutcome ? "lightning" : "confirm"
  );
  const [resultText, setResultText] = useState("");
  const [subText, setSubText] = useState("");

  React.useEffect(() => {
    if (!previewOutcome) return;
    setPhase("lightning");
    if (user.preferences.soundEnabled) {
      audioEngine.playThunder(false);
    }
    const t = setTimeout(() => {
      if (previewOutcome === "success") {
        setPhase("success");
        setResultText(
          `[Test Thiên Đạo] Đột Phá Thành Công — ${user.nextRealm?.fullName || "Chân Tiên"}!`
        );
        setSubText(
          "Hoa sen nở rộ, mưa cánh hoa đào phủ khắp Động Phủ! (Chế độ xem thử hiệu ứng Thiên Đạo)"
        );
        if (user.preferences.soundEnabled) {
          audioEngine.playBell("breakthrough");
        }
      } else {
        setPhase("fail");
        setResultText("[Test Thiên Đạo] Độ Kiếp Thất Bại — Lôi Kiếp Đánh Tơi Tả!");
        setSubText(
          "Thiên lôi đỏ rực giáng xuống làm rung chuyển Động Phủ, hạ 1 bậc cảnh giới! (Chế độ xem thử hiệu ứng Thiên Đạo)"
        );
        if (user.preferences.soundEnabled) {
          audioEngine.playThunder(true);
        }
      }
    }, 1700);
    return () => clearTimeout(t);
  }, [previewOutcome, user.nextRealm?.fullName, user.preferences.soundEnabled]);

  const nextRealm = user.nextRealm;
  const successRate = nextRealm
    ? Math.round(getBreakthroughSuccessRate(nextRealm.level))
    : 0;
  const isMortal = user.realmLevel <= 0;
  const canAttempt = !isMortal && user.canBreakthrough && Boolean(nextRealm);

  async function handleConfirmBreakthrough() {
    if (!canAttempt || !nextRealm) return;

    // Phase 1: Heavenly Lightning Tribulation strikes!
    setPhase("lightning");
    if (user.preferences.soundEnabled) {
      audioEngine.playThunder(false);
    }

    const startTime = Date.now();
    try {
      const res = await fetch("/api/cultivation/breakthrough", {
        method: "POST",
      });
      const data = await res.json();

      // Ensure lightning animation plays at least 1.6s for dramatic buildup
      const elapsed = Date.now() - startTime;
      const waitMs = Math.max(0, 1650 - elapsed);
      await new Promise((r) => setTimeout(r, waitMs));

      if (!res.ok) {
        setPhase("confirm");
        onNotify(data.error || "Chưa thể đột phá lúc này.");
        return;
      }

      if (data.success) {
        setPhase("success");
        setResultText(`Đột Phá Thành Công — ${data.newRealm.fullName}!`);
        setSubText(
          `Hoa sen nở rộ, thiên địa chúc mừng! Đạo hữu nhận thưởng +${data.bonusStones} Linh Thạch và +${data.bonusContribution} Cống Hiến Tông Môn.`
        );
        if (user.preferences.soundEnabled) {
          audioEngine.playBell("breakthrough");
        }
        onNotify(`Đột phá thành công lên ${data.newRealm.fullName}!`);
      } else {
        setPhase("fail");
        setResultText(`Độ Kiếp Thất Bại — Lôi Kiếp Đánh Tơi Tả!`);
        setSubText(
          `Thiên lôi quá mãnh liệt (tỉ lệ ${Math.round(data.successRate)}%), đạo hữu bị phản phệ hạ 1 bậc xuống ${data.droppedRealm.fullName}. Hãy tĩnh tâm củng cố căn cơ rồi xung kích lại!`
        );
        if (user.preferences.soundEnabled) {
          audioEngine.playThunder(true);
        }
        onNotify(`Đột phá thất bại! Hạ xuống ${data.droppedRealm.fullName}.`);
      }

      await onCompleted();
    } catch {
      setPhase("confirm");
      onNotify("Lỗi kết nối khi đột phá.");
    }
  }

  return (
    <div
      className={`tribulation-backdrop phase-${phase}`}
      role="dialog"
      aria-modal="true"
      aria-label="Đột phá cảnh giới"
    >
      {/* Lightning Bolts SVG Layer (Phase: lightning & fail) */}
      {(phase === "lightning" || phase === "fail") && (
        <div className="lightning-layer" aria-hidden="true">
          <svg className="bolt bolt-1" viewBox="0 0 120 320" fill="none">
            <path
              d="M72 0 L34 110 L66 118 L18 235 L58 242 L22 320"
              stroke={phase === "fail" ? "#ff6b57" : "#ffe9a6"}
              strokeWidth="4.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <svg className="bolt bolt-2" viewBox="0 0 120 320" fill="none">
            <path
              d="M44 0 L82 95 L50 108 L96 225 L56 238 L86 320"
              stroke={phase === "fail" ? "#ff4633" : "#fff7d6"}
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          {phase === "fail" && (
            <svg className="bolt bolt-3" viewBox="0 0 120 320" fill="none">
              <path
                d="M60 0 L28 125 L70 135 L15 265 L64 270 L32 320"
                stroke="#ff9680"
                strokeWidth="5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          )}
        </div>
      )}

      {/* Blooming Petals Layer (Phase: success) */}
      {phase === "success" && (
        <div className="petals-layer" aria-hidden="true">
          {Array.from({ length: 18 }).map((_, i) => (
            <span
              key={i}
              className="petal"
              style={{
                left: `${(i * 5.7) % 96}%`,
                animationDelay: `${(i % 6) * 0.28}s`,
                animationDuration: `${3.2 + (i % 4) * 0.6}s`,
              }}
            />
          ))}
        </div>
      )}

      <div className={`tribulation-card phase-${phase}`}>
        {phase === "confirm" && (
          <div className="stack-md">
            <div className="row-wrap" style={{ justifyContent: "space-between" }}>
              <div className="row-wrap" style={{ gap: 8 }}>
                <Zap size={20} color="var(--accent-gold)" />
                <h2 style={{ fontSize: "1.25rem" }}>Xung Kích Cảnh Giới</h2>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={onClose}
                style={{ padding: "4px 7px" }}
              >
                <X size={15} />
              </button>
            </div>

            {isMortal ? (
              <div className="alert-box alert-error">
                <strong>Đạo hữu hiện đang là Phàm Nhân!</strong> Bạn đã hủy bế
                quan quá 15 lần nên linh căn bị phong ấn. Hãy hoàn thành đủ{" "}
                <strong>
                  {user.preferences.mortalMinutesDone || 0}/30 phút Pomodoro
                </strong>{" "}
                tập trung để tái nhập Luyện Khí Tầng 1.
              </div>
            ) : nextRealm ? (
              <p style={{ fontSize: "0.98rem", lineHeight: 1.55 }}>
                Đạo hữu có chắc chắn đạo tâm đã vững vàng và muốn đột phá lên{" "}
                <strong style={{ color: "var(--accent-primary)" }}>
                  {nextRealm.fullName}
                </strong>{" "}
                ({nextRealm.tier}) không?
              </p>
            ) : (
              <p>Đạo hữu đã đạt đỉnh phong Tiên Giới!</p>
            )}

            {nextRealm && !isMortal && (
              <div className="row-wrap" style={{ gap: 10 }}>
                <span className="tag">
                  Tu Vi: {user.currentExp.toLocaleString("vi-VN")} /{" "}
                  {nextRealm.requiredExp.toLocaleString("vi-VN")} Linh Khí
                </span>
                <span className="tag">
                  Tỉ lệ thành công: <strong>{successRate}%</strong>
                </span>
                <span className="tag">
                  Số lần hủy hiện tại: {user.preferences.cancelCount || 0} / 15
                </span>
              </div>
            )}

            <div className="alert-box stack-sm" style={{ fontSize: "0.84rem" }}>
              <strong style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <AlertTriangle size={14} color="var(--accent-gold)" />
                Luật Thiên Đạo Khi Đột Phá & Tu Luyện:
              </strong>
              <ul style={{ paddingLeft: 18, display: "flex", flexDirection: "column", gap: 5 }}>
                <li>
                  <strong>Tỉ lệ độ kiếp:</strong> Cảnh giới càng cao, tỉ lệ đột phá thành công càng thấp. Nếu <strong>thất bại</strong>, sẽ bị Thiên Lôi đánh tơi tả, <strong>hạ 1 bậc cảnh giới</strong> và hao tổn 20% Linh Khí.
                </li>
                <li>
                  <strong>Án phạt hủy giữa chừng (&gt; 15 lần):</strong> Bỏ dở phiên bế quan quá 15 lần sẽ tẩu hỏa nhập ma, <strong>hạ 2 bậc cảnh giới</strong>. Nếu không đủ bậc để hạ, sẽ đọa xuống làm <strong>Phàm Nhân</strong> và phải hoàn thành đủ <strong>30 phút Pomodoro</strong> mới được trở lại Luyện Khí Tầng 1.
                </li>
                <li>
                  <strong>Thiên địa dị tượng:</strong> Khi đột phá, Thiên Lôi sẽ giáng xuống thử thách — <em>Thành công hoa sen nở rộ</em>, <em>Thất bại sét đánh tơi tả</em>!
                </li>
              </ul>
            </div>

            <div className="row-wrap" style={{ justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onClose}
                id="btn-breakthrough-cancel"
              >
                Tu Luyện Thêm
              </button>
              <button
                type="button"
                className="btn btn-gold"
                disabled={!canAttempt}
                onClick={handleConfirmBreakthrough}
                id="btn-breakthrough-confirm"
              >
                <Zap size={16} />
                {canAttempt
                  ? `Xác Nhận Đột Phá (${successRate}%)`
                  : "Chưa Đủ Linh Khí"}
              </button>
            </div>
          </div>
        )}

        {phase === "lightning" && (
          <div className="stack-md" style={{ alignItems: "center", textAlign: "center", padding: "18px 0" }}>
            <Zap size={44} color="#ffe38a" />
            <h2 style={{ color: "#fff5d6", fontSize: "1.45rem" }}>
              Thiên Lôi Giáng Thế — Đang Độ Kiếp...
            </h2>
            <p style={{ color: "rgba(255,245,214,0.82)", fontSize: "0.92rem" }}>
              Đạo hữu hãy giữ vững đạo tâm, dẫn linh khí chống đỡ lôi kiếp!
            </p>
          </div>
        )}

        {phase === "success" && (
          <div className="stack-md" style={{ alignItems: "center", textAlign: "center", padding: "10px 0" }}>
            <div className="lotus-bloom-icon">❀</div>
            <h2 style={{ color: "var(--accent-gold)", fontSize: "1.45rem" }}>
              {resultText}
            </h2>
            <p className="surface-subtitle" style={{ fontSize: "0.94rem" }}>
              {subText}
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={onClose}
              id="btn-breakthrough-done-ok"
            >
              <Sparkles size={16} />
              Tiếp Tục Hành Trình Tu Tiên
            </button>
          </div>
        )}

        {phase === "fail" && (
          <div className="stack-md" style={{ alignItems: "center", textAlign: "center", padding: "10px 0" }}>
            <Zap size={44} color="#ff6b57" />
            <h2 style={{ color: "#ff9b8a", fontSize: "1.4rem" }}>
              {resultText}
            </h2>
            <p style={{ color: "rgba(255,232,226,0.86)", fontSize: "0.92rem" }}>
              {subText}
            </p>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
              id="btn-breakthrough-done-fail"
            >
              Trở Về Củng Cố Căn Cơ
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
