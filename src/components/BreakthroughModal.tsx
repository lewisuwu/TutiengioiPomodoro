"use client";

import React, { useEffect, useState } from "react";
import { audioEngine } from "@/lib/audio";
import {
  BREAKTHROUGH_BOOST_STEP_PCT,
  getBreakthroughStoneCostPer5Pct,
  getBreakthroughSuccessRate,
} from "@/lib/realms";
import type { UserProfile } from "@/lib/types";
import {
  AlertTriangle,
  Gem,
  Minus,
  Plus,
  RotateCcw,
  Sparkles,
  Swords,
  X,
  Zap,
} from "lucide-react";
import {
  BreakthroughVfxCanvas,
  type BreakthroughVfxPhase,
} from "./BreakthroughVfxCanvas";

interface BreakthroughModalProps {
  user: UserProfile;
  previewOutcome?: "success" | "fail" | null;
  onClose: () => void;
  onCompleted: () => Promise<void>;
  onNotify: (msg: string) => void;
}

type ModalPhase = BreakthroughVfxPhase;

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
  const [boostSteps, setBoostSteps] = useState(0);
  const [vfxRunKey, setVfxRunKey] = useState(1);
  const [cardRevealed, setCardRevealed] = useState(!previewOutcome);

  // Brief unobstructed cinematic window when sword slashes / shatters the screen
  useEffect(() => {
    if (phase === "confirm" || phase === "lightning") {
      setCardRevealed(true);
      return;
    }
    setCardRevealed(false);
    const delayMs = phase === "fail" ? 960 : 880;
    const t = setTimeout(() => setCardRevealed(true), delayMs);
    return () => clearTimeout(t);
  }, [phase, vfxRunKey]);

  useEffect(() => {
    if (!previewOutcome) return;
    setPhase("lightning");
    setVfxRunKey((k) => k + 1);
    if (user.preferences.soundEnabled) {
      audioEngine.playThunder(false);
    }
    const t = setTimeout(() => {
      if (previewOutcome === "success") {
        setPhase("success");
        setVfxRunKey((k) => k + 1);
        setResultText(
          `[Test Thiên Đạo] Kiếm Phá Bình Cảnh — ${user.nextRealm?.fullName || "Chân Tiên"}!`
        );
        setSubText(
          "Tiên kiếm xé toạc bình cảnh, Kim Liên nở rộ, vạn cánh hoa đào chúc mừng! (Chế độ xem thử Thiên Đạo)"
        );
        if (user.preferences.soundEnabled) {
          audioEngine.playSwordAscension();
        }
      } else {
        setPhase("fail");
        setVfxRunKey((k) => k + 1);
        setResultText("[Test Thiên Đạo] Độ Kiếp Thất Bại — Tru Tiên Kiếm Phá Màn Hình!");
        setSubText(
          "Huyết Lôi Tru Tiên Kiếm giáng xuống làm vỡ nát không gian, phản phệ hạ 1 bậc cảnh giới! (Chế độ xem thử Thiên Đạo)"
        );
        if (user.preferences.soundEnabled) {
          audioEngine.playSwordShatterFail();
        }
      }
    }, 1650);
    return () => clearTimeout(t);
  }, [previewOutcome, user.nextRealm?.fullName, user.preferences.soundEnabled]);

  const nextRealm = user.nextRealm;
  const baseRate = nextRealm
    ? Math.round(getBreakthroughSuccessRate(nextRealm.level))
    : 0;
  const costPerStep = nextRealm
    ? getBreakthroughStoneCostPer5Pct(nextRealm.level)
    : 15;
  const maxUsefulSteps = Math.ceil(
    Math.max(0, 100 - baseRate) / BREAKTHROUGH_BOOST_STEP_PCT
  );
  const maxAffordableSteps = Math.floor(user.spiritStones / costPerStep);
  const maxAllowedSteps = Math.min(maxUsefulSteps, maxAffordableSteps);
  const safeBoostSteps = Math.min(boostSteps, maxAllowedSteps);
  const stonesToSpend = safeBoostSteps * costPerStep;
  const boostPct = safeBoostSteps * BREAKTHROUGH_BOOST_STEP_PCT;
  const successRate = Math.min(100, baseRate + boostPct);
  const isMortal = user.realmLevel <= 0;
  const canAttempt = !isMortal && user.canBreakthrough && Boolean(nextRealm);

  function replayClimaxVfx() {
    if (phase !== "success" && phase !== "fail") return;
    setVfxRunKey((k) => k + 1);
    if (user.preferences.soundEnabled) {
      if (phase === "success") audioEngine.playSwordAscension();
      else audioEngine.playSwordShatterFail();
    }
  }

  async function handleConfirmBreakthrough() {
    if (!canAttempt || !nextRealm) return;

    // Phase 1: Heavenly Lightning Tribulation strikes!
    setPhase("lightning");
    setVfxRunKey((k) => k + 1);
    if (user.preferences.soundEnabled) {
      audioEngine.playThunder(false);
    }

    const startTime = Date.now();
    try {
      const res = await fetch("/api/cultivation/breakthrough", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ boostSteps: safeBoostSteps }),
      });
      const data = await res.json();

      // Ensure lightning animation plays at least 1.65s for dramatic buildup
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
        setVfxRunKey((k) => k + 1);
        setResultText(`Kiếm Phá Bình Cảnh — ${data.newRealm.fullName}!`);
        setSubText(
          `Tiên kiếm trảm phá thiên môn, Kim Liên nở rộ! Đạo hữu nhận thưởng +${data.bonusStones} Linh Thạch và +${data.bonusContribution} Cống Hiến Tông Môn.`
        );
        if (user.preferences.soundEnabled) {
          audioEngine.playSwordAscension();
        }
        onNotify(`Đột phá thành công lên ${data.newRealm.fullName}!`);
      } else {
        setPhase("fail");
        setVfxRunKey((k) => k + 1);
        setResultText(`Độ Kiếp Thất Bại — Tru Tiên Kiếm Phản Phệ!`);
        setSubText(
          `Thiên lôi quá mãnh liệt (tỉ lệ ${Math.round(data.successRate)}%), Huyết Lôi Kiếm đánh vỡ đạo tâm khiến đạo hữu hạ 1 bậc xuống ${data.droppedRealm.fullName}. Hãy tĩnh tâm củng cố căn cơ rồi xung kích lại!`
        );
        if (user.preferences.soundEnabled) {
          audioEngine.playSwordShatterFail();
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
      {/* Full-Screen 60fps Sword Cleave, Glass Shatter, Branched Lightning & Golden Lotus VFX */}
      <BreakthroughVfxCanvas phase={phase} runKey={vfxRunKey} />

      <div
        className={`tribulation-card phase-${phase} ${
          cardRevealed ? "is-revealed" : "is-hidden-for-vfx"
        }`}
      >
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
              <>
                <div className="row-wrap" style={{ gap: 10 }}>
                  <span className="tag">
                    Tu Vi: {user.currentExp.toLocaleString("vi-VN")} /{" "}
                    {nextRealm.requiredExp.toLocaleString("vi-VN")} Linh Khí
                  </span>
                  <span className="tag">
                    Tỉ lệ thành công:{" "}
                    <strong style={{ color: "var(--accent-primary)" }}>
                      {successRate}%
                    </strong>
                    {boostPct > 0 && (
                      <span style={{ opacity: 0.78 }}>
                        {" "}
                        (gốc {baseRate}% + {boostPct}%)
                      </span>
                    )}
                  </span>
                  <span className="tag">
                    Linh Thạch: <strong>{user.spiritStones.toLocaleString("vi-VN")}</strong>
                  </span>
                  <span className="tag">
                    Số lần hủy hiện tại: {user.preferences.cancelCount || 0} / 15
                  </span>
                </div>

                {baseRate < 100 && (
                  <div
                    className="alert-box stack-sm"
                    style={{
                      fontSize: "0.85rem",
                      borderColor: "var(--accent-gold)",
                    }}
                  >
                    <div
                      className="row-wrap"
                      style={{ justifyContent: "space-between", gap: 8 }}
                    >
                      <strong
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6,
                        }}
                      >
                        <Gem size={14} color="var(--accent-gold)" />
                        Dùng Linh Thạch Tăng Cơ Hội Đột Phá
                      </strong>
                      <span className="list-item-sub" style={{ fontSize: "0.78rem" }}>
                        {costPerStep.toLocaleString("vi-VN")} Linh Thạch / +{BREAKTHROUGH_BOOST_STEP_PCT}%
                      </span>
                    </div>

                    <div
                      className="row-wrap"
                      style={{ justifyContent: "space-between", gap: 8 }}
                    >
                      <div className="row-wrap" style={{ gap: 6 }}>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          disabled={safeBoostSteps <= 0}
                          onClick={() => setBoostSteps((s) => Math.max(0, s - 1))}
                          title="Giảm 5%"
                        >
                          <Minus size={13} />
                          5%
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={safeBoostSteps >= maxAllowedSteps}
                          onClick={() =>
                            setBoostSteps((s) => Math.min(maxAllowedSteps, s + 1))
                          }
                          title="Tăng 5%"
                        >
                          <Plus size={13} />
                          5%
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          disabled={maxAllowedSteps <= 0 || safeBoostSteps === maxAllowedSteps}
                          onClick={() => setBoostSteps(maxAllowedSteps)}
                        >
                          Tối đa
                        </button>
                        {safeBoostSteps > 0 && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => setBoostSteps(0)}
                          >
                            Đặt lại
                          </button>
                        )}
                      </div>

                      <span className="font-mono" style={{ fontSize: "0.82rem" }}>
                        Tiêu hao:{" "}
                        <strong style={{ color: "var(--accent-gold)" }}>
                          {stonesToSpend.toLocaleString("vi-VN")} LT
                        </strong>
                      </span>
                    </div>
                  </div>
                )}
              </>
            )}

            <div className="alert-box stack-sm" style={{ fontSize: "0.84rem" }}>
              <strong style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <AlertTriangle size={14} color="var(--accent-gold)" />
                Luật Thiên Đạo Khi Đột Phá & Tu Luyện:
              </strong>
              <ul style={{ paddingLeft: 18, display: "flex", flexDirection: "column", gap: 5 }}>
                <li>
                  <strong>Tỉ lệ độ kiếp:</strong> Cảnh giới càng cao, tỉ lệ đột phá thành công càng thấp. Có thể dùng <strong>Linh Thạch</strong> để gia tăng cơ hội thành công (cảnh giới càng cao tốn càng nhiều Linh Thạch). Nếu <strong>thất bại</strong>, sẽ bị Thiên Lôi đánh tơi tả, <strong>hạ 1 bậc cảnh giới</strong> và hao tổn 20% Linh Khí.
                </li>
                <li>
                  <strong>Án phạt hủy giữa chừng (&gt; 15 lần):</strong> Bỏ dở phiên bế quan quá 15 lần sẽ tẩu hỏa nhập ma, <strong>hạ 2 bậc cảnh giới</strong>. Nếu không đủ bậc để hạ, sẽ đọa xuống làm <strong>Phàm Nhân</strong> và phải hoàn thành đủ <strong>30 phút Pomodoro</strong> mới được trở lại Luyện Khí Tầng 1.
                </li>
                <li>
                  <strong>Thiên địa dị tượng:</strong> Khi đột phá, Thiên Lôi Đại Trận sẽ giáng xuống — <em>Thành công Tiên Kiếm chém vỡ bình cảnh, Kim Liên nở rộ</em>; <em>Thất bại Tru Tiên Kiếm đâm vỡ nát màn hình</em>!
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
          <div className="stack-md" style={{ alignItems: "center", textAlign: "center", padding: "10px 4px" }}>
            <div className="tribulation-lightning-badge">
              <Zap size={32} color="#ffe799" />
            </div>
            <h2
              className="font-serif"
              style={{
                color: "#fff6da",
                fontSize: "1.45rem",
                letterSpacing: "0.03em",
                textShadow: "0 0 18px rgba(255, 212, 118, 0.55)",
              }}
            >
              Thiên Lôi Độ Kiếp — Đang Tụ Kiếm Phá Cảnh...
            </h2>
            <p style={{ color: "rgba(255, 244, 214, 0.84)", fontSize: "0.9rem", maxWidth: 420 }}>
              Bát Quái Lôi Trận đã khởi! Đạo hữu hãy giữ vững đạo tâm, hội tụ linh khí nghênh đón Thiên Kiếm!
            </p>
          </div>
        )}

        {phase === "success" && (
          <div className="stack-md" style={{ alignItems: "center", textAlign: "center", padding: "10px 0" }}>
            <div className="lotus-bloom-icon">❀</div>
            <h2
              className="font-serif"
              style={{
                color: "#ffe49e",
                fontSize: "1.48rem",
                textShadow: "0 0 22px rgba(255, 208, 108, 0.5)",
              }}
            >
              {resultText}
            </h2>
            <p style={{ color: "rgba(255, 245, 224, 0.88)", fontSize: "0.94rem", lineHeight: 1.6 }}>
              {subText}
            </p>
            <div className="row-wrap" style={{ justifyContent: "center", gap: 10, marginTop: 4 }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={replayClimaxVfx}
                id="btn-breakthrough-replay-ok"
              >
                <RotateCcw size={15} />
                Xem Lại Kiếm Hiệu Ứng
              </button>
              <button
                type="button"
                className="btn btn-gold"
                onClick={onClose}
                id="btn-breakthrough-done-ok"
              >
                <Sparkles size={16} />
                Tiếp Tục Hành Trình Tu Tiên
              </button>
            </div>
          </div>
        )}

        {phase === "fail" && (
          <div className="stack-md" style={{ alignItems: "center", textAlign: "center", padding: "10px 0" }}>
            <div className="fail-sword-icon">
              <Swords size={34} />
            </div>
            <h2
              className="font-serif"
              style={{
                color: "#ff9d8d",
                fontSize: "1.42rem",
                textShadow: "0 0 20px rgba(255, 72, 54, 0.55)",
              }}
            >
              {resultText}
            </h2>
            <p style={{ color: "rgba(255, 232, 226, 0.88)", fontSize: "0.92rem", lineHeight: 1.6 }}>
              {subText}
            </p>
            <div className="row-wrap" style={{ justifyContent: "center", gap: 10, marginTop: 4 }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={replayClimaxVfx}
                id="btn-breakthrough-replay-fail"
              >
                <RotateCcw size={15} />
                Xem Lại Kiếm Vỡ Màn Hình
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={onClose}
                id="btn-breakthrough-done-fail"
              >
                Trở Về Củng Cố Căn Cơ
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
