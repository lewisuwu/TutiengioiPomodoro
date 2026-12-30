"use client";

import React, { useEffect, useState } from "react";
import { sessionMeta } from "@/lib/study16";
import { accessible } from "./gallery";
import { CompanionSprite } from "./CompanionSprite";
import { isSpiritBeastArt, isSpiritBeastUnlocked } from "@/lib/spiritBeasts";
import { SpiritBeastMotion } from "./SpiritBeastMotion";
import { breakthroughSound, volume16 } from "@/lib/sound16";
import {
  BREAKTHROUGH_BOOST_STEP_PCT,
  getBreakthroughStoneCostPer5Pct,
  getBreakthroughSuccessRate,
  REALMS,
} from "@/lib/realms";
import {
  getRealmBreakthroughTheme,
  REALM_BREAKTHROUGH_THEME_LIST,
} from "@/lib/realmBreakthroughThemes";
import { computeRealmSubStage } from "./realmSuccessRenderers";
import type { UserProfile } from "@/lib/types";
import {
  AlertTriangle,
  Eye,
  EyeOff,
  Film,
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

interface RewardSummary {
  fromRealm: string;
  toRealm: string;
  exp: number;
  stonesSpent: number;
  bonusStones: number;
  bonusContribution: number;
  poem: string;
}

function visualLightningMs(skipped: boolean) {
  const d = document.documentElement.dataset;
  return skipped || document.hidden || d.motion === "off" || d.flash === "off"
    ? 0
    : 5400;
}

const SUB_STAGE_LABELS = ["Sơ Kỳ", "Trung Kỳ", "Hậu Kỳ", "Đại Viên Mãn"] as const;

export function BreakthroughModal({
  user,
  previewOutcome = null,
  previewRealmMajor = null,
  onClose,
  onCompleted,
  onNotify,
}: BreakthroughModalProps) {
  const [buddy] = useState(
    () => user.preferences.selectedCompanion || sessionMeta(user.id).companionCode
  );
  const initialMajor =
    previewRealmMajor ??
    user.nextRealm?.majorIndex ??
    (previewOutcome ? 3 : user.realm.majorIndex ?? 10);
  const initialTheme = getRealmBreakthroughTheme(initialMajor);
  const initialLevel = previewOutcome
    ? initialTheme.sampleLevel
    : user.nextRealm?.level ?? user.realmLevel ?? 46;

  const [phase, setPhase] = useState<ModalPhase>(
    previewOutcome ? "lightning" : "confirm"
  );
  const [skip, setSkip] = useState(
    () =>
      matchMedia("(prefers-reduced-motion:reduce)").matches ||
      document.documentElement.dataset.motion === "off"
  );
  const sending = React.useRef(false);
  const box = React.useRef<HTMLDialogElement>(null);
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

  useEffect(() => {
    const el = box.current;
    el?.showModal();
    return () => el?.close();
  }, []);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent("spirit16", { detail: phase }));
    const hide = () => {
      if (document.hidden && phase !== "confirm") setSkip(true);
    };
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  }, [phase]);

  const [resultText, setResultText] = useState("");
  const [subText, setSubText] = useState("");
  const [rewardSummary, setRewardSummary] = useState<RewardSummary | null>(null);
  const [boostSteps, setBoostSteps] = useState(0);
  const [vfxRunKey, setVfxRunKey] = useState(1);
  const [revealedRun, setRevealedRun] = useState(0);
  const [minimizedRun, setMinimizedRun] = useState(0);
  const [useFilmMode, setUseFilmMode] = useState(false);

  const cardRevealed =
    skip || phase === "confirm" || phase === "lightning" || revealedRun === vfxRunKey;
  const cardMinimized = minimizedRun === vfxRunKey;

  const [activeMajorIndex, setActiveMajorIndex] = useState<number>(
    Math.max(1, Math.min(10, initialMajor || 1))
  );
  const [activeRealmLevel, setActiveRealmLevel] = useState<number>(
    Math.max(1, initialLevel || 1)
  );
  const [achievedRealmName, setAchievedRealmName] = useState<string>(
    previewOutcome
      ? initialTheme.sampleFullName
      : user.nextRealm?.fullName || initialTheme.sampleFullName
  );

  const realmTheme = getRealmBreakthroughTheme(activeMajorIndex);
  const subStageIdx = computeRealmSubStage(activeMajorIndex, activeRealmLevel);
  const hasOptionalFilm = phase === "success" && activeMajorIndex >= 7;
  const duration = phase === "fail" ? 1100 : realmTheme.cinemaDurationMs || 4200;
  const filmRef = React.useRef<HTMLVideoElement>(null);
  const [failedRun, failFilm] = useState(-1);
  const playingFilm =
    useFilmMode &&
    hasOptionalFilm &&
    document.documentElement.dataset.flash !== "off" &&
    !skip &&
    failedRun !== vfxRunKey &&
    (!cardRevealed || cardMinimized);

  useEffect(() => {
    const video = filmRef.current;
    if (!video || !playingFilm) return;
    let live = true;
    video.playbackRate = 0.85;
    video.volume = volume16("cinema");
    video.muted = !user.preferences.soundEnabled || video.volume === 0;
    void video.play().catch(async () => {
      if (!live) return;
      video.muted = true;
      try {
        await video.play();
      } catch {
        if (live) failFilm(vfxRunKey);
      }
    });
    return () => {
      live = false;
      video.pause();
    };
  }, [playingFilm, vfxRunKey, user.preferences.soundEnabled]);

  const soundPhase = phase === "confirm" ? null : phase;
  useEffect(() => {
    if (!soundPhase || !user.preferences.soundEnabled || document.hidden || playingFilm) {
      return;
    }
    return breakthroughSound(soundPhase, activeMajorIndex, subStageIdx);
  }, [soundPhase, vfxRunKey, user.preferences.soundEnabled, activeMajorIndex, subStageIdx, playingFilm]);

  useEffect(() => {
    preloadRealmCinemaAssets(activeMajorIndex, false);
  }, [activeMajorIndex, previewOutcome]);

  useEffect(() => {
    if (phase !== "success" || !previewOutcome) return;
    const active = document.querySelector<HTMLElement>(".realm-preview-pill.is-active");
    if (active && active.parentElement) {
      active.parentElement.scrollLeft =
        active.offsetLeft - (active.parentElement.clientWidth - active.offsetWidth) / 2;
    }
  }, [activeMajorIndex, phase, previewOutcome]);

  useEffect(() => {
    if (phase === "confirm" || phase === "lightning") return;
    if (skip) return;
    const delayMs = duration;
    if (document.documentElement.dataset.flash === "off") {
      const quick = setTimeout(() => setRevealedRun(vfxRunKey), 0);
      return () => clearTimeout(quick);
    }
    const t = setTimeout(() => setRevealedRun(vfxRunKey), delayMs);
    return () => clearTimeout(t);
  }, [phase, vfxRunKey, duration, skip]);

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
        setSubText(theme.poemLine);
        setRewardSummary({
          fromRealm: user.realm.fullName,
          toRealm: theme.sampleFullName,
          exp: user.currentExp,
          stonesSpent: 0,
          bonusStones: 80 + targetMajor * 35,
          bonusContribution: 40 + targetMajor * 20,
          poem: theme.poemLine,
        });
      } else {
        setPhase("fail");
        setVfxRunKey((k) => k + 1);
        setRewardSummary(null);
        setResultText("[Xem Thử] Độ Kiếp Thất Bại — Tru Tiên Kiếm Phá Màn Hình!");
        setSubText(
          "Huyết Lôi Tru Tiên Kiếm giáng xuống làm vỡ nát không gian, phản phệ hạ 1 bậc cảnh giới! (Chế độ xem thử)"
        );
      }
    };
    const t = window.setTimeout(() => {
      finishLightning.current = null;
      reveal();
    }, visualLightningMs(skipRef.current));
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
    user.realm.fullName,
    user.currentExp,
  ]);

  const nextRealm = user.nextRealm;
  const baseRate = nextRealm ? Math.round(getBreakthroughSuccessRate(nextRealm.level)) : 0;
  const costPerStep = nextRealm ? getBreakthroughStoneCostPer5Pct(nextRealm.level) : 15;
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
  const [goalTracking, setGoalTracking] = useState(() => ({
    goalMinutes: Math.max(1, user.preferences.dailyGoalMinutes || 400),
    streak: user.preferences.dailyGoalStreak ?? 0,
    history: [...(user.preferences.dailyGoalHistory ?? [])].slice(-4).reverse(),
  }));
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/auth/me", { signal: controller.signal, cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const prefs = data?.user?.preferences;
        if (!controller.signal.aborted && prefs) {
          setGoalTracking({
            goalMinutes: Math.max(1, Number(prefs.dailyGoalMinutes) || 400),
            streak: Number(prefs.dailyGoalStreak) || 0,
            history: [...(prefs.dailyGoalHistory ?? [])].slice(-4).reverse(),
          });
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [user.id]);
  const dailyGoalMinutes = goalTracking.goalMinutes;
  const goalHistory = goalTracking.history;
  const goalStreak = goalTracking.streak;

  function replayClimaxVfx() {
    if (phase !== "success" && phase !== "fail") return;
    setSkip(
      matchMedia("(prefers-reduced-motion:reduce)").matches ||
        document.documentElement.dataset.motion === "off"
    );
    setMinimizedRun(0);
    setVfxRunKey((k) => k + 1);
  }

  function switchPreviewRealm(majorIdx: number, subIdx?: number) {
    setSkip(
      matchMedia("(prefers-reduced-motion:reduce)").matches ||
        document.documentElement.dataset.motion === "off"
    );
    const theme = getRealmBreakthroughTheme(majorIdx);
    const stages = REALMS.filter((r) => r.majorIndex === majorIdx);
    const chosenStage =
      typeof subIdx === "number" && stages.length > 0
        ? stages[Math.min(stages.length - 1, Math.round((subIdx / 3) * (stages.length - 1)))]
        : stages[stages.length - 1];
    const lvl = chosenStage?.level ?? theme.sampleLevel;
    const fullName = chosenStage?.fullName ?? theme.sampleFullName;

    setPhase("success");
    setActiveMajorIndex(majorIdx);
    setActiveRealmLevel(lvl);
    setAchievedRealmName(fullName);
    setResultText(`[${theme.majorName}] ${theme.effectTitle}`);
    setSubText(theme.poemLine);
    setRewardSummary({
      fromRealm: user.realm.fullName,
      toRealm: fullName,
      exp: user.currentExp,
      stonesSpent: 0,
      bonusStones: 80 + majorIdx * 35,
      bonusContribution: 40 + majorIdx * 20,
      poem: theme.poemLine,
    });
    setMinimizedRun(0);
    setVfxRunKey((k) => k + 1);
  }

  function switchPreviewFail() {
    setSkip(
      matchMedia("(prefers-reduced-motion:reduce)").matches ||
        document.documentElement.dataset.motion === "off"
    );
    setUseFilmMode(false);
    setPhase("fail");
    setRewardSummary(null);
    setResultText("[Xem Thử] Độ Kiếp Thất Bại — Tru Tiên Kiếm Phá Màn Hình!");
    setSubText(
      "Huyết Lôi Tru Tiên Kiếm giáng xuống làm vỡ nát không gian, phản phệ hạ 1 bậc cảnh giới! (Chế độ xem thử)"
    );
    setMinimizedRun(0);
    setVfxRunKey((k) => k + 1);
  }

  async function handleConfirmBreakthrough() {
    if (!canAttempt || !nextRealm || sending.current) return;
    sending.current = true;
    const lightningStart = performance.now();
    const lightningMs = visualLightningMs(skipRef.current);

    setActiveMajorIndex(nextRealm.majorIndex);
    setActiveRealmLevel(nextRealm.level);
    setAchievedRealmName(nextRealm.fullName);
    setPhase("lightning");
    setVfxRunKey((k) => k + 1);

    try {
      const res = await fetch("/api/cultivation/breakthrough", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify({ boostSteps: safeBoostSteps }),
      });
      const data = await res.json();

      if (!res.ok) {
        sending.current = false;
        setPhase("confirm");
        onNotify(data.error || "Chưa thể đột phá lúc này.");
        return;
      }

      const remaining = Math.max(0, lightningMs - (performance.now() - lightningStart));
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
        setSubText(theme.poemLine);
        setRewardSummary({
          fromRealm: user.realm.fullName,
          toRealm: newFull,
          exp: data.currentExp,
          stonesSpent: data.stonesSpent ?? 0,
          bonusStones: data.bonusStones ?? 0,
          bonusContribution: data.bonusContribution ?? 0,
          poem: theme.poemLine,
        });
        onNotify(`Đột phá thành công lên ${newFull}!`);
      } else {
        setPhase("fail");
        setVfxRunKey((k) => k + 1);
        setRewardSummary(null);
        setResultText(`Độ Kiếp Thất Bại — Tru Tiên Kiếm Phản Phệ!`);
        setSubText(
          `Đột phá thất bại · ${user.realm.fullName} → ${data.droppedRealm.fullName} · EXP ${user.currentExp} → ${data.currentExp} · Linh Thạch −${data.stonesSpent}. Hãy tĩnh tâm củng cố căn cơ rồi xung kích lại!`
        );
        onNotify(`Đột phá thất bại! Hạ xuống ${data.droppedRealm.fullName}.`);
      }

      void onCompleted();
    } catch {
      void onCompleted();
      onClose();
      onNotify("Đang đồng bộ kết quả. Kiểm tra cảnh giới trước khi thử lại.");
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

  const canShowBeastOracle =
    buddy &&
    isSpiritBeastArt(buddy) &&
    isSpiritBeastUnlocked(buddy, user.totalFocusMinutes, !!user.isThienDao);
  const canShowChibiOracle =
    buddy &&
    buddy.startsWith("chibi") &&
    accessible(buddy, user.totalFocusMinutes, !!user.isThienDao);

  return (
    <dialog
      ref={box}
      onCancel={(e) => {
        e.preventDefault();
        if (!skip && phase !== "confirm") skipVisuals();
        else if (phase !== "lightning") onClose();
      }}
      className={`tribulation-backdrop ascension-dialog phase-${phase}${
        phase === "success" ? ` realm-stage realm-stage-${activeMajorIndex}` : ""
      }`}
      style={stageStyleVars}
      role="dialog"
      aria-modal="true"
      aria-label="Đột phá cảnh giới"
    >
      {/* Active Companion / Spirit Beast Oracle reacting to breakthrough */}
      {!skip && phase !== "confirm" && canShowBeastOracle && (
        <span aria-hidden className="oracle16 oracle16-beast">
          <SpiritBeastMotion art={buddy} size="oracle" mood={phase} />
        </span>
      )}
      {!skip && phase !== "confirm" && canShowChibiOracle && (
        <span aria-hidden className="oracle16">
          <CompanionSprite id={Number(buddy.slice(5))} />
        </span>
      )}

      {playingFilm && (
        <video
          key={vfxRunKey}
          ref={filmRef}
          className="ascension-film"
          playsInline
          aria-hidden="true"
          loop={cardMinimized}
          src={`/ascension/${activeMajorIndex}.mp4`}
          onError={() => failFilm(vfxRunKey)}
        />
      )}

      {!playingFilm &&
        !skip &&
        phase !== "confirm" &&
        document.documentElement.dataset.flash !== "off" && (
          <BreakthroughVfxCanvas
            phase={phase}
            runKey={vfxRunKey}
            covered={phase !== "lightning" && cardRevealed && !cardMinimized}
            targetMajorIndex={activeMajorIndex}
            targetRealmLevel={activeRealmLevel}
          />
        )}

      {/* Top-right Skip + Optional Film Toggle */}
      {!skip && phase !== "confirm" && (
        <div className="v15-skip-group">
          {hasOptionalFilm && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setUseFilmMode((v) => !v);
                setVfxRunKey((k) => k + 1);
              }}
              title="Chuyển đổi giữa hiệu ứng Donghua 60FPS và phim 3D"
            >
              <Film size={14} />
              {useFilmMode ? "Đồ họa 60FPS" : "Phim 3D"}
            </button>
          )}
          <button
            type="button"
            className="btn btn-secondary v15-skip"
            onClick={() => {
              skipVisuals();
              setMinimizedRun(0);
            }}
          >
            Bỏ qua hình ảnh
          </button>
        </div>
      )}

      {/* Full-Screen Cinematic Realm Title Banner on Success Scene Cut */}
      {phase === "success" && (
        <header
          key={`banner-${activeMajorIndex}-${activeRealmLevel}-${vfxRunKey}`}
          className="realm-stage-banner"
        >
          <span className="realm-stage-kicker">
            ✦ ĐỘT PHÁ CẢNH GIỚI · {realmTheme.majorName.toUpperCase()} ·{" "}
            {SUB_STAGE_LABELS[subStageIdx].toUpperCase()} ✦
          </span>
          <h1 className="realm-stage-effect-title font-serif">
            {realmTheme.effectTitle}
          </h1>
          <p className="realm-stage-effect-sub">
            {achievedRealmName} — {realmTheme.effectSubtitle}
          </p>
        </header>
      )}

      {/* Subtle bottom-right action during unobstructed cinema cutscene or when minimized */}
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

      {/* Subtle golden/elemental cinema progress hairline */}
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
        <div
          role="status"
          style={{
            position: "absolute",
            bottom: "8%",
            left: 0,
            width: "100%",
            textAlign: "center",
            zIndex: 5,
            color: "#ffe3a2",
            textShadow: "0 2px 10px #000",
          }}
        >
          <h2 className="font-serif" style={{ letterSpacing: ".12em" }}>
            {
              [
                "Thanh Lôi Kiếp",
                "Kim Lôi Kiếp",
                "Hỏa Lôi Kiếp",
                "Tâm Ma Kiếp",
                "Tử Lôi Kiếp",
                "Hư Không Kiếp",
                "Vạn Kiếm Kiếp",
                "Thần Long Kiếp",
                "Cửu Thiên Lôi Kiếp",
                "Phi Thăng Thiên Kiếp",
              ][activeMajorIndex - 1]
            }
          </h2>
          <div className="tribulation-v14-stage" style={{ color: realmTheme.titleColor }}>
            {realmTheme.majorName} · {SUB_STAGE_LABELS[subStageIdx]} · {realmTheme.emblem}
          </div>
          <div className="tribulation-v14-progress" aria-hidden="true">
            <i />
          </div>
          <span>Thiên kiếp giáng lâm — đang dẫn linh khí xung kích bình cảnh…</span>
        </div>
      )}

      <div
        inert={!cardRevealed || cardMinimized}
        style={phase === "lightning" ? { display: "none" } : undefined}
        className={`tribulation-card phase-${phase} ${
          cardRevealed && !cardMinimized ? "is-revealed" : "is-hidden-for-vfx"
        }${phase === "success" ? " is-realm-stage-card is-imperial-card" : ""}`}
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
                <strong>Đạo hữu hiện đang là Phàm Nhân!</strong> Bạn đã hủy bế quan quá
                15 lần nên linh căn bị phong ấn. Hãy hoàn thành đủ{" "}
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
                    Linh Thạch:{" "}
                    <strong>{user.spiritStones.toLocaleString("vi-VN")}</strong>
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
                        {costPerStep.toLocaleString("vi-VN")} Linh Thạch / +
                        {BREAKTHROUGH_BOOST_STEP_PCT}%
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
                          disabled={
                            maxAllowedSteps <= 0 || safeBoostSteps === maxAllowedSteps
                          }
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

            <section className="alert-box stack-sm" style={{ fontSize: "0.84rem" }}>
              <strong>Tâm Nguyện Hôm Nay · mốc streak cố định 400 phút</strong>
              <div className="list-item-sub">
                Chuỗi hoàn thành: <strong>{goalStreak} ngày</strong>
                {goalStreak >= 4 ? " · Đã đủ điều kiện bảo toàn đạo tâm!" : ` · Còn ${Math.max(0, 4 - goalStreak)} ngày để reset số lần hủy`}
              </div>
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.8rem" }}>
                  <thead><tr>
                    <th style={{ textAlign: "left", padding: "6px" }}>Ngày</th>
                    <th style={{ textAlign: "right", padding: "6px" }}>Đã học</th>
                    <th style={{ textAlign: "right", padding: "6px" }}>Mục tiêu</th>
                    <th style={{ textAlign: "right", padding: "6px" }}>Trạng thái</th>
                  </tr></thead>
                  <tbody>
                    {goalHistory.map((entry) => (
                      <tr key={entry.date}>
                        <td style={{ padding: "6px" }}>{entry.date}</td>
                        <td style={{ textAlign: "right", padding: "6px" }}>{entry.minutes}p</td>
                        <td style={{ textAlign: "right", padding: "6px" }}>{entry.goalMinutes}p</td>
                        <td style={{ textAlign: "right", padding: "6px", color: entry.achieved ? "var(--accent-gold)" : "var(--text-muted)" }}>{entry.achieved ? "✓ Đạt" : "Chưa đạt"}</td>
                      </tr>
                    ))}
                    {goalHistory.length === 0 && <tr><td colSpan={4} style={{ padding: "8px", textAlign: "center" }}>Chưa có dữ liệu tâm nguyện.</td></tr>}
                  </tbody>
                </table>
              </div>
            </section>

            <div className="alert-box stack-sm" style={{ fontSize: "0.84rem" }}>
              <strong
                style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
              >
                <AlertTriangle size={14} color="var(--accent-gold)" />
                Luật Thiên Đạo Khi Đột Phá & Tu Luyện:
              </strong>
              <ul
                style={{
                  paddingLeft: 18,
                  display: "flex",
                  flexDirection: "column",
                  gap: 5,
                }}
              >
                <li>
                  <strong>Tỉ lệ độ kiếp:</strong> Cảnh giới càng cao, tỉ lệ đột phá
                  thành công càng thấp. Có thể dùng <strong>Linh Thạch</strong> để gia
                  tăng cơ hội thành công. Nếu <strong>thất bại</strong>, sẽ bị Thiên Lôi
                  đánh tơi tả, <strong>hạ 1 bậc cảnh giới</strong> và hao tổn 20% Linh
                  Khí.
                </li>
                <li>
                  <strong>Án phạt hủy giữa chừng (&gt; 15 lần):</strong> Bỏ dở phiên bế
                  quan quá 15 lần sẽ tẩu hỏa nhập ma, <strong>hạ 2 bậc cảnh giới</strong>.
                  Nếu không đủ bậc để hạ, sẽ đọa xuống làm <strong>Phàm Nhân</strong> và
                  phải hoàn thành đủ <strong>30 phút Pomodoro</strong> mới được trở lại
                  Luyện Khí Tầng 1.
                </li>
                <li>
                  <strong>Tâm nguyện tu luyện:</strong> Mỗi ngày phải học đủ 400 phút mới được tính 1 ngày streak (không phụ thuộc mục tiêu cá nhân đã tùy chỉnh). Đạt 4 ngày liên tiếp sẽ reset số lần hủy về 0.
                </li>
                <li>
                  <strong>Thiên địa dị tượng:</strong> Khi đột phá, Thiên Lôi Đại Trận
                  sẽ giáng xuống —{" "}
                  <em>Thành công dị tượng cảnh giới khai mở, thần thú giáng lâm</em>;{" "}
                  <em>Thất bại Tru Tiên Kiếm đâm vỡ nát màn hình</em>!
                </li>
              </ul>
            </div>

            <div
              className="row-wrap"
              style={{ justifyContent: "flex-end", gap: 10 }}
            >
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
          <div className="bt-imperial-result">
            <div className="bt-result-badge">
              ✦ ĐỘT PHÁ VIÊN MÃN · {realmTheme.majorName.toUpperCase()} ·{" "}
              {SUB_STAGE_LABELS[subStageIdx].toUpperCase()} ✦
            </div>
            <div className="lotus-bloom-icon is-realm-emblem bt-result-emblem">
              {realmTheme.emblem}
            </div>
            <h2
              className="font-serif bt-result-title"
              style={{
                color: realmTheme.titleColor,
                textShadow: `0 0 26px ${realmTheme.cardGlow}`,
              }}
            >
              {achievedRealmName}
            </h2>
            <div className="bt-result-effect-name">{realmTheme.effectTitle}</div>

            {rewardSummary && (
              <div className="bt-reward-grid">
                <div className="bt-reward-cell">
                  <span>Tiến cảnh</span>
                  <strong>{rewardSummary.toRealm}</strong>
                </div>
                <div className="bt-reward-cell">
                  <span>Linh Khí</span>
                  <strong className="font-mono">
                    {rewardSummary.exp.toLocaleString("vi-VN")}
                  </strong>
                </div>
                <div className="bt-reward-cell">
                  <span>Linh Thạch</span>
                  <strong className="font-mono">
                    +{rewardSummary.bonusStones}
                    {rewardSummary.stonesSpent > 0
                      ? ` (−${rewardSummary.stonesSpent})`
                      : ""}
                  </strong>
                </div>
                <div className="bt-reward-cell">
                  <span>Cống hiến</span>
                  <strong className="font-mono">
                    +{rewardSummary.bonusContribution}
                  </strong>
                </div>
              </div>
            )}

            <blockquote className="bt-result-poem font-serif">
              “{subText || realmTheme.poemLine}”
            </blockquote>

            <div className="bt-result-actions">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  skipRef.current = false;
                  setSkip(false);
                  setMinimizedRun(vfxRunKey);
                }}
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
          <div
            className="stack-md"
            style={{ alignItems: "center", textAlign: "center", padding: "10px 0" }}
          >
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
            <p
              style={{
                color: "rgba(255, 232, 226, 0.9)",
                fontSize: "0.92rem",
                lineHeight: 1.6,
              }}
            >
              {subText}
            </p>
            <div
              className="row-wrap"
              style={{ justifyContent: "center", gap: 10, marginTop: 4 }}
            >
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

      {/* Interactive 10-Realm + Sub-Stage + Fail Switcher Strip in Preview Mode */}
      {(phase === "success" || phase === "fail") && previewOutcome && (
        <nav
          className="realm-preview-switcher"
          aria-label="Chọn cảnh giới & tiểu tầng xem thử"
        >
          <div className="realm-preview-subrow">
            {SUB_STAGE_LABELS.map((lbl, idx) => (
              <button
                key={lbl}
                type="button"
                className={`realm-substage-pill${
                  phase === "success" && subStageIdx === idx ? " is-active" : ""
                }`}
                onClick={() => switchPreviewRealm(activeMajorIndex, idx)}
              >
                {lbl}
              </button>
            ))}
            <button
              type="button"
              className={`realm-substage-pill is-fail-pill${
                phase === "fail" ? " is-active" : ""
              }`}
              onClick={switchPreviewFail}
            >
              ⚡ Thất Bại (V14)
            </button>
          </div>
          <div className="realm-preview-switcher-track">
            {REALM_BREAKTHROUGH_THEME_LIST.map((item) => {
              const isActive =
                phase === "success" && item.majorIndex === activeMajorIndex;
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
                  onClick={() => switchPreviewRealm(item.majorIndex, subStageIdx)}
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
