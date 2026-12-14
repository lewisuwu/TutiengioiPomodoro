"use client";

import React, { useEffect, useState } from "react";
import {sessionMeta} from "@/lib/study16";
import {accessible} from "./gallery";
import {CompanionSprite} from "./CompanionSprite";
import { tone16, volume16 } from "@/lib/sound16";
import {
  BREAKTHROUGH_BOOST_STEP_PCT,
  getBreakthroughStoneCostPer5Pct,
  getBreakthroughSuccessRate,
} from "@/lib/realms";
import {
  getRealmBreakthroughTheme,
  REALM_BREAKTHROUGH_THEME_LIST,
} from "@/lib/realmBreakthroughThemes";
import type { UserProfile } from "@/lib/types";
import {
  AlertTriangle,
  Eye,
  EyeOff,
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
import { preloadRealmCinemaAssets } from "./mythicCreaturesRenderer";

interface BreakthroughModalProps {
  user: UserProfile;
  previewOutcome?: "success" | "fail" | null;
  previewRealmMajor?: number | null;
  onClose: () => void;
  onCompleted: () => Promise<void>;
  onNotify: (msg: string) => void;
}

type ModalPhase = BreakthroughVfxPhase;

function visualLightningMs(skipped: boolean) {
  const d = document.documentElement.dataset;
  return skipped || document.hidden || d.motion === "off" || d.flash === "off" || d.v15Quality === "low" ? 0 : 5600;
}

export function BreakthroughModal({
  user,
  previewOutcome = null,
  previewRealmMajor = null,
  onClose,
  onCompleted,
  onNotify,
}: BreakthroughModalProps) {
  const [buddy]=useState(()=>sessionMeta(user.id).companionCode)
  const initialMajor =
    previewRealmMajor ?? user.nextRealm?.majorIndex ?? (previewOutcome ? 3 : user.realm.majorIndex ?? 10);
  const initialTheme = getRealmBreakthroughTheme(initialMajor);
  const initialLevel = previewOutcome ? initialTheme.sampleLevel : user.nextRealm?.level ?? user.realmLevel ?? 46;

  const [phase, setPhase] = useState<ModalPhase>(
    previewOutcome ? "lightning" : "confirm"
  );
  const [skip, setSkip] = useState(()=>matchMedia("(prefers-reduced-motion:reduce)").matches||document.documentElement.dataset.motion==="off");
  const sending=React.useRef(false),box=React.useRef<HTMLDialogElement>(null)
  // V14 presentation timing only; the server still determines the outcome.
  const skipRef = React.useRef(skip);
  const finishLightning = React.useRef<(() => void) | null>(null);
  useEffect(() => {
    skipRef.current = skip;
    if (skip) finishLightning.current?.();
  }, [skip]);
  function skipVisuals() {
    skipRef.current = true;
    setSkip(true);
    finishLightning.current?.();
  }

  useEffect(()=>{const el=box.current;el?.showModal();return()=>el?.close()},[])
  useEffect(()=>{
   window.dispatchEvent(new CustomEvent("spirit16",{detail:phase}))
   const hide=()=>{if(document.hidden&&phase!=="confirm")setSkip(true)}
   document.addEventListener("visibilitychange",hide)
   return ()=>document.removeEventListener("visibilitychange",hide)
  },[phase])

  const [resultText, setResultText] = useState("");
  const [subText, setSubText] = useState("");
  const [boostSteps, setBoostSteps] = useState(0);
  const [vfxRunKey, setVfxRunKey] = useState(1);
  // A fresh animation run starts with its own reveal timer.
  const [revealedRun, setRevealedRun] = useState(0);
  const [minimizedRun, setMinimizedRun] = useState(0);
  const cardRevealed = skip || phase === "confirm" || phase === "lightning" || revealedRun === vfxRunKey;
  const cardMinimized = minimizedRun === vfxRunKey;
  const [activeMajorIndex, setActiveMajorIndex] = useState<number>(
    Math.max(1, Math.min(10, initialMajor || 1))
  );
  const [activeRealmLevel, setActiveRealmLevel] = useState<number>(
    Math.max(1, initialLevel || 1)
  );
  const [achievedRealmName, setAchievedRealmName] = useState<string>(
    previewOutcome ? initialTheme.sampleFullName : user.nextRealm?.fullName || initialTheme.sampleFullName
  );

  const realmTheme = getRealmBreakthroughTheme(activeMajorIndex);
  const film = phase === "success" && activeMajorIndex >= 6;
  const duration = phase === "fail" ? 1100 : film ? 4000 : realmTheme.cinemaDurationMs;
  const filmRef = React.useRef<HTMLVideoElement>(null);
  const [failedRun, failFilm] = useState(-1);
  const playingFilm = film && document.documentElement.dataset.flash!=="off" && document.documentElement.dataset.v15Quality!=="low" && !skip && failedRun !== vfxRunKey && (!cardRevealed || cardMinimized);
  useEffect(() => {
    const video = filmRef.current;
    if (!video || !playingFilm) return;
    let live = true;
    video.volume = volume16("cinema");
    video.muted = !user.preferences.soundEnabled || video.volume === 0;
    void video.play().catch(async () => {
      if (!live) return;
      video.muted = true;
      try { await video.play(); } catch { if (live) failFilm(vfxRunKey); }
    });
    return () => {live = false; video.pause();};
  }, [playingFilm, vfxRunKey, user.preferences.soundEnabled]);

  // Keep the V16 audio mixer and cancel sounds when the visual is skipped.
  useEffect(() => {
    if (film || skip || !user.preferences.soundEnabled || phase === "confirm" || document.hidden) return;
    const stop = tone16("cinema", phase === "lightning" ? 110 : phase === "fail" ? 77 : 440, 0.65, phase === "success" ? 2 : 0.4);
    return () => { stop?.(); };
  }, [phase, skip, vfxRunKey, user.preferences.soundEnabled, film]);

  // Preload high-res realm paintings & mythic bird/dragon sprites immediately during confirm/lightning!
  useEffect(() => {
    preloadRealmCinemaAssets(activeMajorIndex,false);
  }, [activeMajorIndex, previewOutcome]);

  useEffect(() => {
    if (phase !== "success" || !previewOutcome) return;
    const active = document.querySelector<HTMLElement>(".realm-preview-pill.is-active");
    if (active && active.parentElement) {
      active.parentElement.scrollLeft = active.offsetLeft - (active.parentElement.clientWidth - active.offsetWidth) / 2;
    }
  }, [activeMajorIndex, phase, previewOutcome]);

  // Full 3.6-4.0s unobstructed cinema showcase when entering a new Realm Ascension Stage
  useEffect(() => {
    if (phase === "confirm" || phase === "lightning") return;
    if(skip)return;
    const delayMs=duration;
    if (film && (document.documentElement.dataset.flash==="off" || document.documentElement.dataset.v15Quality==="low")) {
      const quick = setTimeout(() => setRevealedRun(vfxRunKey),0);
      return () => clearTimeout(quick);
    }
    const t = setTimeout(() => setRevealedRun(vfxRunKey), delayMs);
    return () => clearTimeout(t);
  }, [phase,vfxRunKey,duration,skip,film]);

  useEffect(() => {
    if (!previewOutcome) return;
    const targetMajor = Math.max(
      1,
      Math.min(10, previewRealmMajor ?? user.nextRealm?.majorIndex ?? 3)
    );
    const theme = getRealmBreakthroughTheme(targetMajor);

    const reveal = () => {
      setActiveMajorIndex(targetMajor);
      setActiveRealmLevel(theme.sampleLevel);
      setAchievedRealmName(theme.sampleFullName);
      if (previewOutcome === "success") {
        setPhase("success");
        setVfxRunKey((k) => k + 1);
        setResultText(`[${theme.majorName}] ${theme.effectTitle}`);
        setSubText(`${theme.poemLine} (Chế độ xem thử Thiên Đạo — chọn 10 cảnh giới bên dưới)`);

      } else {
        setPhase("fail");
        setVfxRunKey((k) => k + 1);
        setResultText("[Test Thiên Đạo] Độ Kiếp Thất Bại — Tru Tiên Kiếm Phá Màn Hình!");
        setSubText(
          "Huyết Lôi Tru Tiên Kiếm giáng xuống làm vỡ nát không gian, phản phệ hạ 1 bậc cảnh giới! (Chế độ xem thử Thiên Đạo)"
        );

      }
    };
    const t = window.setTimeout(() => {
      finishLightning.current = null;
      reveal();
    }, previewOutcome === "success" && targetMajor >= 6 ? 0 : visualLightningMs(skipRef.current));
    finishLightning.current = () => {
      window.clearTimeout(t);
      finishLightning.current = null;
      reveal();
    };
    return () => {
      window.clearTimeout(t);
      finishLightning.current = null;
    };
  }, [
    previewOutcome,
    previewRealmMajor,
    user.nextRealm?.majorIndex,
    user.preferences.soundEnabled,
  ]);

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
    setSkip(matchMedia("(prefers-reduced-motion:reduce)").matches||document.documentElement.dataset.motion==="off");
    setVfxRunKey((k) => k + 1);

  }

  function switchPreviewRealm(majorIdx: number) {
    setSkip(matchMedia("(prefers-reduced-motion:reduce)").matches||document.documentElement.dataset.motion==="off");
    const theme = getRealmBreakthroughTheme(majorIdx);
    setActiveMajorIndex(majorIdx);
    setActiveRealmLevel(theme.sampleLevel);
    setAchievedRealmName(theme.sampleFullName);
    setResultText(`[${theme.majorName}] ${theme.effectTitle}`);
    setSubText(`${theme.poemLine} (Chế độ xem thử Thiên Đạo)`);
    setVfxRunKey((k) => k + 1);

  }

  async function handleConfirmBreakthrough() {
    if (!canAttempt || !nextRealm || sending.current) return;
    sending.current=true
    const lightningStart = performance.now();
    const lightningMs = visualLightningMs(skipRef.current);


    // Phase 1: Heavenly Lightning Tribulation strikes!
    setActiveMajorIndex(nextRealm.majorIndex);
    setActiveRealmLevel(nextRealm.level);
    setAchievedRealmName(nextRealm.fullName);
    setPhase("lightning");
    setVfxRunKey((k) => k + 1);



    try {
      const res = await fetch("/api/cultivation/breakthrough", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal:AbortSignal.timeout(15000),body: JSON.stringify({ boostSteps: safeBoostSteps }),
      });
      const data = await res.json();

      if (!res.ok) {
        sending.current=false;setPhase("confirm");
        onNotify(data.error || "Chưa thể đột phá lúc này.");
        return;
      }

      // Only the presentation waits. The request was sent immediately above.
      const remaining = data.success && nextRealm.majorIndex >= 6 ? 0 : Math.max(0, lightningMs - (performance.now() - lightningStart));
      if (remaining && !skipRef.current && !document.hidden) {
        await new Promise<void>((resolve) => {
          const finish = () => {
            window.clearTimeout(timer);
            finishLightning.current = null;
            resolve();
          };
          const timer = window.setTimeout(finish, remaining);
          finishLightning.current = finish;
        });
      }

      if (data.success) {
        const newMajor = data.newRealm?.majorIndex ?? nextRealm.majorIndex;
        const newLvl = data.newRealm?.level ?? nextRealm.level;
        const newFull = data.newRealm?.fullName ?? nextRealm.fullName;
        const theme = getRealmBreakthroughTheme(newMajor);
        setActiveMajorIndex(newMajor);
        setActiveRealmLevel(newLvl);
        setAchievedRealmName(newFull);
        setPhase("success");
        setVfxRunKey((k) => k + 1);
        setResultText(`[${theme.majorName}] ${theme.effectTitle}`);
        setSubText(
          `Đột phá thành công · ${user.realm.fullName} → ${newFull} · EXP ${data.currentExp} · Linh Thạch −${data.stonesSpent} +${data.bonusStones} · Cống hiến +${data.bonusContribution}. ${theme.poemLine}`
        );

        onNotify(`Đột phá thành công lên ${newFull}!`);
      } else {
        setPhase("fail");
        setVfxRunKey((k) => k + 1);
        setResultText(`Độ Kiếp Thất Bại — Tru Tiên Kiếm Phản Phệ!`);
        setSubText(
          `Đột phá thành công · ${user.realm.fullName} → ${data.droppedRealm.fullName} · EXP ${user.currentExp} → ${data.currentExp} · Linh Thạch −${data.stonesSpent}. Hãy tĩnh tâm củng cố căn cơ rồi xung kích lại!`
        );

        onNotify(`Đột phá thất bại! Hạ xuống ${data.droppedRealm.fullName}.`);
      }

      void onCompleted();
    } catch {
      void onCompleted(); onClose(); onNotify("Đang đồng bộ kết quả. Kiểm tra cảnh giới trước khi thử lại.");
    }
  }

  const stageStyleVars =
    phase === "success"
      ? ({
          "--realm-accent": realmTheme.accentHex,
          "--realm-secondary": realmTheme.secondaryHex,
          "--realm-card-bg": realmTheme.cardBg,
          "--realm-card-border": realmTheme.cardBorder,
          "--realm-card-glow": realmTheme.cardGlow,
          "--realm-title-color": realmTheme.titleColor,
          "--realm-badge-bg": realmTheme.badgeBg,
        } as React.CSSProperties)
      : undefined;

  return (
    <dialog ref={box} onCancel={e=>{e.preventDefault();if(!skip&&phase!=="confirm")skipVisuals();else if(phase!=="lightning")onClose()}}
      className={`tribulation-backdrop phase-${phase}${
        phase === "success" ? ` realm-stage realm-stage-${activeMajorIndex}` : ""
      }`}
      style={stageStyleVars}
      role="dialog"
      aria-modal="true"
      aria-label="Đột phá cảnh giới"
    >
      {buddy&&accessible(buddy,user.totalFocusMinutes,!!user.isThienDao)&&!skip&&<span aria-hidden className="oracle16"><CompanionSprite id={Number(buddy.slice(5))}/></span>}
      {playingFilm && <video key={vfxRunKey} ref={filmRef} className="ascension-film" playsInline
        aria-hidden="true" loop={cardMinimized} src={`/ascension/${activeMajorIndex}.mp4`}
        onError={()=>failFilm(vfxRunKey)} />}
      {!playingFilm && !skip && phase!=="confirm"&&(!cardRevealed||cardMinimized||phase==="lightning")&&document.documentElement.dataset.flash!=="off"&&document.documentElement.dataset.v15Quality!=="low"&& <BreakthroughVfxCanvas
        phase={phase}
        runKey={vfxRunKey}
        covered={phase !== "lightning" && cardRevealed && !cardMinimized}
        targetMajorIndex={activeMajorIndex}
        targetRealmLevel={activeRealmLevel}
      />}
      {!skip && phase !== "confirm" && <button type="button" className="btn btn-secondary v15-skip" onClick={()=>{skipVisuals();setMinimizedRun(0)}}>Bỏ qua hình ảnh</button>}

      {/* Full-Screen Cinematic Realm Title Banner on Success Scene Cut */}
      {phase === "success" && (
        <header
          key={`banner-${activeMajorIndex}-${vfxRunKey}`}
          className="realm-stage-banner"
        >
          <span className="realm-stage-kicker">
            ✦ ĐỘT PHÁ CẢNH GIỚI · {realmTheme.majorName.toUpperCase()} ✦
          </span>
          <h1 className="realm-stage-effect-title font-serif">
            {realmTheme.effectTitle}
          </h1>
          <p className="realm-stage-effect-sub">
            {achievedRealmName} — {realmTheme.effectSubtitle}
          </p>
        </header>
      )}

      {/* Subtle bottom-right action during the 3.6-4.0s unobstructed cinema cutscene or when minimized */}
      {phase === "success" && (!cardRevealed || cardMinimized) && (
        <button
          type="button"
          className="btn realm-restore-card-btn"
          onClick={() => {
            setRevealedRun(vfxRunKey);
            setMinimizedRun(0);
          }}
        >
          <Eye size={15} />
          {!cardRevealed ? "Hiện Kết Quả Ngay" : "Hiện Bảng Kết Quả"}
        </button>
      )}

      {/* Subtle golden/elemental cinema progress hairline while watching the 3.6-4s cutscene */}
      {phase === "success" && !cardRevealed && (
        <div
          key={`cinebar-${activeMajorIndex}-${vfxRunKey}`}
          className="realm-cinema-progress"
          style={
            {
              "--cinema-dur": `${duration}ms`,
            } as React.CSSProperties
          }
          aria-hidden="true"
        />
      )}

      {phase === "lightning" && (
        <div role="status" style={{position:"absolute",bottom:"8%",left:0,width:"100%",textAlign:"center",zIndex:5,color:"#ffe3a2",textShadow:"0 2px 8px #000"}}>
          <h2 className="font-serif" style={{letterSpacing:".1em"}}>{["Thanh Lôi Kiếp","Kim Lôi Kiếp","Hỏa Lôi Kiếp","Tâm Ma Kiếp","Tử Lôi Kiếp","Hư Không Kiếp","Vạn Kiếm Kiếp","Thần Long Kiếp","Cửu Thiên Lôi Kiếp","Phi Thăng Thiên Kiếp"][activeMajorIndex-1]}</h2>
          <div className="tribulation-v14-stage" style={{color:realmTheme.titleColor}}>{realmTheme.majorName} · {realmTheme.emblem}</div>
          <div className="tribulation-v14-progress" aria-hidden="true"><i /></div>
          <span>Đang chờ kết quả từ tiên giới…</span>
        </div>
      )}
      <div inert={!cardRevealed||cardMinimized} style={phase==="lightning"?{display:"none"}:undefined}
        className={`tribulation-card phase-${phase} ${
          cardRevealed && !cardMinimized ? "is-revealed" : "is-hidden-for-vfx"
        }${phase === "success" ? " is-realm-stage-card" : ""}`}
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

        {phase === "success" && (
          <div className="stack-md" style={{ alignItems: "center", textAlign: "center", padding: "6px 0" }}>
            <div className="lotus-bloom-icon is-realm-emblem">
              {realmTheme.emblem}
            </div>
            <h2
              className="font-serif"
              style={{
                color: realmTheme.titleColor,
                fontSize: "1.42rem",
                textShadow: `0 0 22px ${realmTheme.cardGlow}`,
              }}
            >
              {resultText}
            </h2>
            <p style={{ color: "rgba(246, 246, 255, 0.9)", fontSize: "0.92rem", lineHeight: 1.6 }}>
              {subText}
            </p>
            <div className="row-wrap" style={{ justifyContent: "center", gap: 8, marginTop: 4 }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setMinimizedRun(vfxRunKey)}
                id="btn-breakthrough-hide-card"
                title="Ẩn bảng để ngắm trọn hiệu ứng cảnh giới"
              >
                <EyeOff size={14} />
                Ngắm Hiệu Ứng
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={replayClimaxVfx}
                id="btn-breakthrough-replay-ok"
              >
                <RotateCcw size={14} />
                Xem Lại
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

      {/* Interactive 10-Realm Switcher Strip (available in Thiên Đạo Preview Mode) */}
      {phase === "success" && previewOutcome === "success" && (
        <nav className="realm-preview-switcher" aria-label="Chọn cảnh giới xem thử">
          <div className="realm-preview-switcher-track">
            {REALM_BREAKTHROUGH_THEME_LIST.map((item) => {
              const isActive = item.majorIndex === activeMajorIndex;
              return (
                <button
                  key={item.majorIndex}
                  type="button"
                  className={`realm-preview-pill${isActive ? " is-active" : ""}`}
                  style={
                    {
                      "--pill-accent": item.accentHex,
                    } as React.CSSProperties
                  }
                  onClick={() => switchPreviewRealm(item.majorIndex)}
                >
                  <span className="realm-preview-pill-dot" />
                  <span>
                    {item.majorIndex}. {item.shortLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </dialog>
  );
}
