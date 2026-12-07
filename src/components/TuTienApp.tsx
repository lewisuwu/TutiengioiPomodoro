"use client";

import React, { useCallback, useEffect, useState } from "react";
import type {
  BroadcastItem,
  BroadcastResponse,
  FocusSessionItem,
  TaskItem,
  UserProfile,
  WorldSyncData,
} from "@/lib/types";
import { AuthGate, type AuthPayload } from "./AuthGate";
import { PomodoroAltar } from "./PomodoroAltar";
import { WorldPlaza } from "./WorldPlaza";
import { CultivationCodex } from "./CultivationCodex";
import { DongPhuSettings } from "./DongPhuSettings";
import { BreakthroughModal } from "./BreakthroughModal";
import { ThienDaoPanel } from "./ThienDaoPanel";
import { audioEngine, DAOHUU_SUBTITLES, DEFAULT_TRACKS, extractYouTubeId } from "@/lib/audio";
import { pipTimer } from "@/lib/pipTimer";
import {
  BookOpen,
  ChevronRight,
  Compass,
  Crown,
  Flame,
  LogOut,
  Maximize2,
  Music,
  Palette,
  PictureInPicture2,
  Play,
  Sliders,
  Sparkles,
  Square,
  X,
  Zap,
} from "lucide-react";

type ActiveTab = "altar" | "world" | "codex" | "settings" | "thiendao";

const THEME_CYCLE: Array<"ink" | "night" | "jade" | "crimson"> = [
  "ink",
  "night",
  "jade",
  "crimson",
];

const THEME_LABELS: Record<string, string> = {
  ink: "Thủy Mặc",
  night: "Đêm Sâu",
  jade: "Bích Ngọc",
  crimson: "Huyết Nguyệt",
};

function computeTimerSnapshot(
  session: FocusSessionItem | null,
  defaultMinutes: number
): { mm: string; ss: string; pct: number; running: boolean; rem: number } {
  const running = Boolean(session && session.status === "IN_PROGRESS");
  const totalSec = (running && session ? session.plannedMinutes : defaultMinutes) * 60;
  let rem = totalSec;
  if (running && session) {
    const elapsed = Math.floor((Date.now() - new Date(session.startedAt).getTime()) / 1000);
    rem = Math.max(0, totalSec - elapsed);
  }
  const pct = totalSec > 0 ? Math.min(100, Math.round(((totalSec - rem) / totalSec) * 100)) : 0;
  return {
    mm: String(Math.floor(rem / 60)).padStart(2, "0"),
    ss: String(rem % 60).padStart(2, "0"),
    pct,
    running,
    rem,
  };
}

function CelestialDragonSvg({
  className,
  idPrefix,
  variant = "gold",
}: {
  className: string;
  idPrefix: string;
  variant?: "gold" | "jade";
}) {
  const isGold = variant === "gold";
  const bodyStops = isGold
    ? ["#fff8dc", "#ecc86e", "#c49234", "#7c5416"]
    : ["#f2fcf9", "#a8e2d5", "#549e8f", "#285950"];
  const finStops = isGold
    ? ["#fff9e2", "#e4b24c", "#9b5d16"]
    : ["#fff4d4", "#c8e9df", "#4c8c7e"];
  const outlineColor = isGold ? "rgba(64, 40, 10, 0.58)" : "rgba(16, 48, 42, 0.58)";
  const scaleHighlight = isGold
    ? "rgba(255, 249, 224, 0.58)"
    : "rgba(242, 255, 250, 0.56)";
  const pearlStops = isGold
    ? ["#ffffff", "#ffe99f", "rgba(236, 184, 72, 0.45)", "rgba(236, 184, 72, 0)"]
    : ["#ffffff", "#d5f7ee", "rgba(120, 206, 188, 0.45)", "rgba(120, 206, 188, 0)"];

  return (
    <svg className={className} viewBox="0 0 260 110" aria-hidden="true">
      <defs>
        <linearGradient id={`${idPrefix}-body`} x1="0%" y1="30%" x2="100%" y2="60%">
          <stop offset="0%" stopColor={bodyStops[3]} />
          <stop offset="32%" stopColor={bodyStops[2]} />
          <stop offset="72%" stopColor={bodyStops[1]} />
          <stop offset="100%" stopColor={bodyStops[0]} />
        </linearGradient>
        <linearGradient id={`${idPrefix}-fin`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={finStops[0]} />
          <stop offset="55%" stopColor={finStops[1]} />
          <stop offset="100%" stopColor={finStops[2]} />
        </linearGradient>
        <radialGradient id={`${idPrefix}-pearl`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={pearlStops[0]} />
          <stop offset="38%" stopColor={pearlStops[1]} />
          <stop offset="70%" stopColor={pearlStops[2]} />
          <stop offset="100%" stopColor={pearlStops[3]} />
        </radialGradient>
      </defs>

      <g className="td-dragon-body">
        {/* Multi-tongued flame tail tuft */}
        <g className="td-dragon-tail">
          <path
            fill={`url(#${idPrefix}-fin)`}
            stroke={outlineColor}
            strokeWidth="0.7"
            d="M27 52 C17 44, 11 35, 5 34 C11 41, 14 48, 22 52 C14 52, 8 54, 4 59 C11 58, 18 57, 25 54 C19 60, 16 66, 13 71 C20 66, 25 60, 28 54 Z"
          />
        </g>

        {/* Dorsal ridge spines & mane */}
        <path
          fill={`url(#${idPrefix}-fin)`}
          stroke={outlineColor}
          strokeWidth="0.65"
          d="M36 40 C34 31, 38 25, 42 23 C41 29, 41 34, 43 37 Z
             M50 30 C49 20, 54 14, 59 12 C57 19, 57 24, 58 29 Z
             M65 30 C67 20, 73 15, 78 14 C75 21, 73 26, 73 32 Z
             M82 44 C87 35, 94 31, 99 31 C94 37, 91 43, 90 48 Z
             M118 46 C116 34, 122 25, 128 21 C125 29, 125 36, 126 42 Z
             M136 28 C136 17, 142 10, 148 8 C145 16, 144 22, 145 27 Z
             M155 29 C159 18, 166 13, 173 12 C168 19, 164 25, 163 32 Z
             M174 44 C180 35, 187 31, 193 30 C188 37, 184 42, 182 47 Z
             M192 28 C186 19, 184 12, 187 7 C190 14, 193 20, 197 25 Z"
        />

        {/* Hindlimb with 3-talon claw and hock flame tuft */}
        <path
          fill={`url(#${idPrefix}-body)`}
          stroke={outlineColor}
          strokeWidth="0.9"
          strokeLinejoin="round"
          d="M92 67 C89 77, 92 84, 102 88 L113 94 L106 90 L114 90 L105 86 L110 83 C101 82, 99 77, 102 68 Z"
        />
        <path
          fill={`url(#${idPrefix}-fin)`}
          d="M91 74 C85 77, 81 82, 79 87 C84 84, 88 81, 92 78 Z"
        />

        {/* Sinuous S-curve Eastern dragon body */}
        <path
          fill={`url(#${idPrefix}-body)`}
          stroke={outlineColor}
          strokeWidth="1.05"
          strokeLinejoin="round"
          d="M24 52 C38 35, 52 26, 68 32 C84 38, 88 58, 102 60 C118 62, 126 26, 146 27 C164 28, 166 50, 176 50 C186 50, 192 34, 200 26 L212 31 C204 42, 196 68, 174 68 C156 68, 152 44, 140 43 C126 42, 120 77, 98 76 C78 75, 72 44, 58 40 C44 37, 34 48, 24 52 Z"
        />

        {/* Dashed luminous inner belly-scale highlight */}
        <path
          fill="none"
          stroke={scaleHighlight}
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeDasharray="6 4"
          d="M31 51 C46 39, 58 34, 70 39 C84 46, 88 67, 102 68 C118 69, 126 35, 144 35 C160 35, 162 59, 176 59 C186 59, 194 44, 204 32"
        />

        {/* Forelimb with 3-talon claw and elbow flame tuft */}
        <path
          fill={`url(#${idPrefix}-body)`}
          stroke={outlineColor}
          strokeWidth="0.9"
          strokeLinejoin="round"
          d="M174 61 C172 72, 176 80, 187 84 L200 90 L191 85 L201 84 L190 80 L196 76 C185 76, 181 70, 184 61 Z"
        />
        <path
          fill={`url(#${idPrefix}-fin)`}
          d="M173 68 C166 71, 161 76, 159 82 C164 78, 169 75, 174 72 Z"
        />

        {/* Branched stag antlers */}
        <path
          fill="none"
          stroke={`url(#${idPrefix}-fin)`}
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M204 22 C197 14, 188 10, 178 8 M194 14 C191 9, 188 6, 184 4 M209 21 C204 13, 197 9, 190 7"
        />

        {/* Flowing cheek mane */}
        <path
          fill={`url(#${idPrefix}-fin)`}
          stroke={outlineColor}
          strokeWidth="0.65"
          d="M202 25 C195 21, 190 19, 185 20 C190 23, 194 26, 198 28 Z
             M203 33 C196 34, 190 36, 186 40 C192 39, 198 38, 203 36 Z"
        />

        {/* Fierce Eastern dragon head & roaring jaw */}
        <path
          fill={`url(#${idPrefix}-body)`}
          stroke={outlineColor}
          strokeWidth="1.05"
          strokeLinejoin="round"
          d="M198 26 C203 19, 212 18, 219 21 L230 22 C233 20, 236 22, 235 26 C233 28, 228 29, 221 29 L217 31 L229 35 C227 38, 222 39, 216 37 L207 34 Z"
        />

        {/* Beard flame tuft under chin */}
        <path
          fill={`url(#${idPrefix}-fin)`}
          d="M214 36 C212 41, 208 44, 204 46 C208 42, 210 38, 211 35 Z"
        />

        {/* Glowing dragon eye */}
        <ellipse cx="215" cy="24.5" rx="2.4" ry="1.5" fill="#fffdf5" />
        <circle cx="215.6" cy="24.5" r="0.85" fill="#281604" />

        {/* Two undulating dragon whiskers reaching toward the pearl */}
        <path
          fill="none"
          stroke={bodyStops[0]}
          strokeWidth="1.15"
          strokeLinecap="round"
          d="M231 24 C237 19, 241 26, 245 25 M229 28 C236 33, 240 28, 245 31"
        />
      </g>

      {/* Flaming Dragon Pearl (Long Châu) */}
      <g className="td-dragon-pearl">
        <circle cx="250" cy="33" r="9" fill={`url(#${idPrefix}-pearl)`} />
        <circle cx="250" cy="33" r="3.4" fill="#fffef4" />
      </g>
    </svg>
  );
}

/** Isolated 1s ticker: only this tiny component re-renders each second, not the whole app. */
const MiniCountdown = React.memo(function MiniCountdown({
  session,
  defaultMinutes,
}: {
  session: FocusSessionItem | null;
  defaultMinutes: number;
}) {
  const [snap, setSnap] = useState(() => computeTimerSnapshot(session, defaultMinutes));
  useEffect(() => {
    const update = () => {
      if (typeof document !== "undefined" && document.hidden) return;
      const next = computeTimerSnapshot(session, defaultMinutes);
      setSnap((prev) => (prev.mm === next.mm && prev.ss === next.ss && prev.pct === next.pct ? prev : next));
    };
    update();
    if (!session || session.status !== "IN_PROGRESS") return;
    const id = setInterval(update, 1000);
    const onVis = () => update();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [session, defaultMinutes]);

  return (
    <>
      <div className="mini-timer-digits font-mono" style={{ fontSize: "2.15rem", lineHeight: 1 }}>
        {snap.mm}:{snap.ss}
      </div>
      <div className="progress-track" style={{ height: 5 }}>
        <div
          className="progress-fill"
          style={{ width: `${snap.pct}%`, background: "var(--accent-primary)" }}
        />
      </div>
    </>
  );
});

const EMPTY_BOTS: WorldSyncData["activeBots"] = [];
const EMPTY_LEADERS: WorldSyncData["cultivatorLeaderboard"] = [];

export function TuTienApp() {
  const [booting, setBooting] = useState(true);
  const [gateReady, setGateReady] = useState(false);
  const [gateClosing, setGateClosing] = useState(false);
  const [bootProgress, setBootProgress] = useState(18);
  const [miniTimerOpen, setMiniTimerOpen] = useState(false);
  const [pipOpen, setPipOpen] = useState(false);
  const pipToggleHandlerRef = React.useRef<() => void>(() => {});
  const pipCompleteHandlerRef = React.useRef<() => void>(() => {});
  const [showWelcomeBanner, setShowWelcomeBanner] = useState(false);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [activeSession, setActiveSession] = useState<FocusSessionItem | null>(null);
  const activeSessionRef = React.useRef<FocusSessionItem | null>(null);
  const miniActionBusyRef = React.useRef(false);
  const cancelledTempIdRef = React.useRef<string | null>(null);
  const pipCompletingRef = React.useRef<string | null>(null);
  const [recentSessions, setRecentSessions] = useState<FocusSessionItem[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [world, setWorld] = useState<WorldSyncData | null>(null);
  const [tab, setTab] = useState<ActiveTab>("altar");
  const [toast, setToast] = useState<string | null>(null);
  const [joinPopup, setJoinPopup] = useState<{
    key: string;
    message: string;
    isThienDao?: boolean;
  } | null>(null);

  useEffect(() => {
    activeSessionRef.current = activeSession;
  }, [activeSession]);

  const activeSessionStatus = activeSession?.status ?? null;
  const activeSessionStartedAt = activeSession?.startedAt ?? null;
  const activeSessionPlannedMinutes = activeSession?.plannedMinutes ?? null;
  const userRealmName = user?.realm.fullName ?? "";
  const userDaoHieu = user?.daoHieu ?? "";
  const userTheme = user?.preferences.theme ?? "ink";
  const userDefaultFocusMinutes = user?.preferences.defaultFocusMinutes || 25;

  // Sync session state with PiP window ONLY when state changes — ZERO setInterval in React!
  useEffect(() => {
    if (!pipOpen || !userRealmName) return;
    const isRunning = activeSessionStatus === "IN_PROGRESS" && Boolean(activeSessionStartedAt);
    const totalSec =
      (isRunning && activeSessionPlannedMinutes
        ? activeSessionPlannedMinutes
        : userDefaultFocusMinutes) * 60;
    const startedAtMs =
      isRunning && activeSessionStartedAt ? new Date(activeSessionStartedAt).getTime() : null;

    pipTimer.syncSession({
      isRunning,
      startedAtMs,
      totalSec,
      realmName: userRealmName,
      daoHieu: userDaoHieu,
      theme: userTheme,
    });
  }, [
    pipOpen,
    activeSessionStatus,
    activeSessionStartedAt,
    activeSessionPlannedMinutes,
    userRealmName,
    userDaoHieu,
    userTheme,
    userDefaultFocusMinutes,
  ]);

  // Pause decorative CSS animations while the floating timer is open to save CPU/GPU
  useEffect(() => {
    try {
      document.documentElement.classList.toggle("perf-lite", pipOpen || miniTimerOpen);
    } catch {
      // ignore
    }
    return () => {
      try {
        document.documentElement.classList.remove("perf-lite");
      } catch {
        // ignore
      }
    };
  }, [pipOpen, miniTimerOpen]);

  const notify = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(t);
  }, [toast]);

  // Apply active theme to <html> safely (iframe-safe)
  useEffect(() => {
    try {
      const theme = user?.preferences.theme || "ink";
      document.documentElement.setAttribute("data-theme", theme);
    } catch {
      // ignore restricted DOM access
    }
  }, [user?.preferences.theme]);

  const worldFetchInFlightRef = React.useRef(false);

  const fetchWorld = useCallback(async () => {
    if (worldFetchInFlightRef.current) return;
    worldFetchInFlightRef.current = true;
    try {
      const res = await fetch("/api/world/sync", {
        credentials: "same-origin",
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setWorld(data);
      }
    } catch {
      // ignore transient errors
    } finally {
      worldFetchInFlightRef.current = false;
    }
  }, []);

  const gateStartedOpeningRef = React.useRef(false);

  const triggerGateOpen = useCallback(() => {
    if (gateStartedOpeningRef.current) return;
    gateStartedOpeningRef.current = true;
    setGateReady(true);
    setBootProgress(100);

    // Wait 240ms at 100% + double rAF so the browser paints the closed doors first,
    // guaranteeing the 4s slow opening CSS transition ALWAYS plays smoothly!
    setTimeout(() => {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setGateClosing(true);
        });
      });
    }, 240);

    setTimeout(() => {
      setBooting(false);
    }, 4350);
  }, []);

  const fetchAll = useCallback(
    async (isInitialBoot = false) => {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3000);

      try {
        if (isInitialBoot) setBootProgress(42);
        const meRes = await fetch(isInitialBoot ? "/api/auth/me?boot=1" : "/api/auth/me", {
          credentials: "same-origin",
          cache: "no-store",
          signal: controller.signal,
        });
        if (isInitialBoot) setBootProgress(78);
        const meData = await meRes.json();

        if (!meData?.user) {
          setUser(null);
          setActiveSession(null);
          setRecentSessions([]);
          setTasks([]);
          return;
        }

        setUser(meData.user);
        setActiveSession(meData.activeSession || null);
        setRecentSessions(meData.recentSessions || []);

        // Fire tasks in background (world/sync is handled once by the world sync effect)
        void fetch("/api/tasks", { credentials: "same-origin" })
          .then((r) => (r.ok ? r.json() : null))
          .then((tData) => {
            if (tData?.tasks) setTasks(tData.tasks);
          })
          .catch(() => {});
      } catch {
        if (isInitialBoot) {
          setUser(null);
        }
      } finally {
        clearTimeout(timeoutId);
        if (isInitialBoot) {
          triggerGateOpen();
        }
      }
    },
    [triggerGateOpen]
  );

  useEffect(() => {
    const tick = setInterval(() => {
      setBootProgress((p) => (p < 88 ? Math.min(88, p + 18) : p));
    }, 220);

    // Hard 2.5s failsafe: NEVER let the gate hang inside an iframe
    const failsafe = setTimeout(() => {
      triggerGateOpen();
    }, 2500);

    void fetchAll(true).finally(() => {
      clearInterval(tick);
      clearTimeout(failsafe);
    });

    return () => {
      clearInterval(tick);
      clearTimeout(failsafe);
    };
  }, [fetchAll, triggerGateOpen]);

  const [breakthroughModalOpen, setBreakthroughModalOpen] = useState(false);
  const [breakthroughPreviewOutcome, setBreakthroughPreviewOutcome] = useState<
    "success" | "fail" | null
  >(null);

  const replayImmortalGate = useCallback(() => {
    setBootProgress(20);
    setGateClosing(false);
    setBooting(true);
    setTimeout(() => setBootProgress(65), 180);
    setTimeout(() => setBootProgress(100), 420);
    setTimeout(() => {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => setGateClosing(true));
      });
    }, 660);
    setTimeout(() => setBooting(false), 4760);
  }, []);
  const [welcomeLineIdx, setWelcomeLineIdx] = useState(0);
  const welcomeAudioRef = React.useRef<HTMLAudioElement | null>(null);
  const seenBroadcastIdsRef = React.useRef<Set<string>>(new Set());
  const broadcastPrimedRef = React.useRef(false);
  const currentUserId = user?.id ?? null;

  useEffect(() => {
    if (!joinPopup) return;
    const t = setTimeout(() => setJoinPopup(null), joinPopup.isThienDao ? 8500 : 5000);
    return () => clearTimeout(t);
  }, [joinPopup]);

  const startWelcomeAudioAndSubtitles = useCallback(() => {
    try {
      setWelcomeLineIdx(0);
      setShowWelcomeBanner(true);

      const audio = welcomeAudioRef.current;
      if (!audio) return;

      audio.pause();
      audio.currentTime = 0;
      audio.volume = 0.72;

      const tryPlay = () => {
        const p = audio.play();
        if (p && typeof p.catch === "function") {
          p.catch(() => {
            const unlock = () => {
              audio.play().catch(() => {});
              window.removeEventListener("pointerdown", unlock);
              window.removeEventListener("keydown", unlock);
              window.removeEventListener("touchstart", unlock);
              window.removeEventListener("wheel", unlock);
            };
            window.addEventListener("pointerdown", unlock, { passive: true });
            window.addEventListener("keydown", unlock, { passive: true });
            window.addEventListener("touchstart", unlock, { passive: true });
            window.addEventListener("wheel", unlock, { passive: true });
          });
        }
      };

      if (audio.readyState >= 2) {
        tryPlay();
      } else {
        audio.load();
        audio.addEventListener("canplay", tryPlay, { once: true });
        tryPlay();
      }
    } catch {
      // ignore audio errors
    }
  }, []);

  // Thông Báo Toàn Tu Tiên Giới: poll /api/world/broadcast mỗi 2500ms (tạm dừng hoàn toàn khi đang mở PiP)
  useEffect(() => {
    if (!currentUserId || pipOpen) return;
    let cancelled = false;
    let inFlight = false;

    const pollBroadcast = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const res = await fetch("/api/world/broadcast", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as Partial<BroadcastResponse>;
        if (cancelled) return;
        const items: BroadcastItem[] = Array.isArray(data.broadcasts) ? data.broadcasts : [];

        // Lần tải đầu tiên: chỉ nạp id cũ vào Set, không bật pop-up hàng loạt
        if (!broadcastPrimedRef.current) {
          for (const item of items) seenBroadcastIdsRef.current.add(item.id);
          broadcastPrimedRef.current = true;
          return;
        }

        let toNotify: BroadcastItem | null = null;
        // items sắp xếp mới nhất trước -> duyệt từ cũ đến mới, hiện bản ghi mới nhất
        for (let i = items.length - 1; i >= 0; i--) {
          const item = items[i];
          if (seenBroadcastIdsRef.current.has(item.id)) continue;
          seenBroadcastIdsRef.current.add(item.id);
          const shouldNotify =
            item.eventType === "THIEN_DAO" || item.userId !== currentUserId;
          if (shouldNotify) toNotify = item;
        }

        if (toNotify) {
          const isTD = Boolean(toNotify.isThienDao);
          setJoinPopup({ key: toNotify.id, message: toNotify.message, isThienDao: isTD });
          try {
            if (isTD) audioEngine.playThienDaoBoom();
            else audioEngine.playJoinTing();
          } catch {
            // ignore audio errors
          }
        }
      } catch {
        // ignore network errors
      } finally {
        inFlight = false;
      }
    };

    void pollBroadcast();
    const timer = setInterval(() => {
      void pollBroadcast();
    }, 2500);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [currentUserId, pipOpen]);

  // Poll /api/world/sync mỗi 30 giây (trì hoãn 250ms lúc mới vào để UI chính vẽ mượt, tạm dừng hoàn toàn khi mở PiP)
  useEffect(() => {
    if (!currentUserId || pipOpen) return;
    const initTimer = setTimeout(() => {
      void fetchWorld();
    }, 250);
    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      void fetchWorld();
    }, 30000);
    return () => {
      clearTimeout(initTimer);
      clearInterval(timer);
    };
  }, [currentUserId, pipOpen, fetchWorld]);

  const prefSaveTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingPatchRef = React.useRef<Record<string, unknown>>({});

  const flushProfilePatch = useCallback(async () => {
    const payload = pendingPatchRef.current;
    pendingPatchRef.current = {};
    if (Object.keys(payload).length === 0) return;
    try {
      await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
    } catch {
      // non-fatal background sync error
    }
  }, []);

  const handleUpdateProfile = useCallback(
    async (payload: Record<string, unknown>, immediate = true) => {
      // 0ms Optimistic UI update
      setUser((prev) => {
        if (!prev) return prev;
        const nextPrefs = payload.preferences
          ? {
              ...prev.preferences,
              ...(payload.preferences as Record<string, unknown>),
            }
          : prev.preferences;
        if (nextPrefs.theme) {
          document.documentElement.setAttribute("data-theme", nextPrefs.theme);
        }
        return {
          ...prev,
          daoHieu:
            typeof payload.daoHieu === "string" && payload.daoHieu.trim()
              ? payload.daoHieu.trim()
              : prev.daoHieu,
          spiritRoot:
            typeof payload.spiritRoot === "string"
              ? payload.spiritRoot.toUpperCase()
              : prev.spiritRoot,
          nascentForm:
            typeof payload.nascentForm === "string"
              ? payload.nascentForm
              : prev.nascentForm,
          preferences: nextPrefs,
        };
      });

      // Merge into pending payload so rapid clicks (e.g. volume slider) batch cleanly
      const prevPendingPrefs =
        (pendingPatchRef.current.preferences as Record<string, unknown>) || {};
      pendingPatchRef.current = {
        ...pendingPatchRef.current,
        ...payload,
        ...(payload.preferences
          ? {
              preferences: {
                ...prevPendingPrefs,
                ...(payload.preferences as Record<string, unknown>),
              },
            }
          : {}),
      };

      if (prefSaveTimerRef.current) {
        clearTimeout(prefSaveTimerRef.current);
      }

      if (immediate) {
        await flushProfilePatch();
      } else {
        prefSaveTimerRef.current = setTimeout(() => {
          void flushProfilePatch();
        }, 250);
      }
    },
    [flushProfilePatch]
  );

  const handleUpdatePreferences = useCallback(
    async (partial: Record<string, unknown>, immediate = false) => {
      await handleUpdateProfile({ preferences: partial }, immediate);
    },
    [handleUpdateProfile]
  );

  async function handleQuickCycleTheme() {
    if (!user) return;
    const idx = THEME_CYCLE.indexOf(user.preferences.theme);
    const next = THEME_CYCLE[(idx + 1) % THEME_CYCLE.length];
    document.documentElement.setAttribute("data-theme", next);
    void handleUpdatePreferences({ theme: next }, false);
    notify(`Đã đổi giao diện: ${THEME_LABELS[next]}`);
  }

  async function handleBreakthroughFromCodex() {
    const res = await fetch("/api/cultivation/breakthrough", { method: "POST" });
    const data = await res.json();
    if (!res.ok) {
      notify(data.error || "Chưa đủ Tu Vi để đột phá.");
      return;
    }
    notify(`Đột phá thành công lên ${data.newRealm.fullName}!`);
    await fetchAll();
  }

  async function handleLogout() {
    pipTimer.close();
    setPipOpen(false);
    setMiniTimerOpen(false);
    audioEngine.stopAmbient();
    if (welcomeAudioRef.current) {
      welcomeAudioRef.current.pause();
    }
    setShowWelcomeBanner(false);
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setTab("altar");
    notify("Đã đăng xuất khỏi Động Phủ.");
  }

  const stageText =
    bootProgress < 40
      ? "Đang cảm ứng thiên địa linh khí..."
      : bootProgress < 75
      ? "Đang vận chuyển chu thiên, tụ linh mở trận..."
      : bootProgress < 100
      ? "Đang rẽ mây khai mở Động Phủ Tiên Môn..."
      : "Tiên Môn Khai Mở — Rẽ mây bước vào!";

  const gateOverlay = booting ? (
    <div className={`gate-loader ${gateClosing ? "closing" : ""}`}>
      <div className="gate-light-bloom" />
      <div className="gate-door gate-door-left">
        <div className="gate-knocker" />
      </div>
      <div className="gate-door gate-door-right">
        <div className="gate-knocker" />
      </div>
      <div className="gate-seam-track">
        <div
          className="gate-seam-glow"
          style={{ height: `${Math.max(12, bootProgress)}%` }}
        />
      </div>
      <div className="gate-mist gate-mist-1" />
      <div className="gate-mist gate-mist-2" />
      <div className="gate-mist gate-mist-3" />

      <div className="gate-center">
        <div className="gate-formation">
          <div className="gate-ring-outer" />
          <div className="gate-ring-inner" />
          <div className="gate-seal">靜</div>
        </div>

        <div className="stack-sm" style={{ gap: 4 }}>
          <div className="gate-title font-serif">Tĩnh Tâm Tiên Lộ</div>
          <p className="gate-stage-text">{stageText}</p>
        </div>

        <span className="gate-pct-pill">TỤ LINH KHAI MÔN · {bootProgress}%</span>
        <p className="gate-thien-dao-note font-serif">
          Thế giới được vận hành bởi Thiên Đạo mang tên Lewis
        </p>
      </div>
    </div>
  ) : null;

  const pageContent = !gateReady ? null : !user ? (
    <AuthGate
      onAuthenticated={async (initialPayload) => {
        if (initialPayload?.user) {
          setUser(initialPayload.user);
          setActiveSession(initialPayload.activeSession || null);
          setRecentSessions(initialPayload.recentSessions || []);
          setTimeout(() => {
            fetch("/api/tasks", { credentials: "same-origin" })
              .then((r) => (r.ok ? r.json() : null))
              .then((tData) => {
                if (tData?.tasks) setTasks(tData.tasks);
              })
              .catch(() => {});
          }, 120);
          requestAnimationFrame(() => {
            setTimeout(startWelcomeAudioAndSubtitles, 220);
          });
          return;
        }
        await fetchAll();
        requestAnimationFrame(() => {
          setTimeout(startWelcomeAudioAndSubtitles, 220);
        });
      }}
    />
  ) : (() => {
    const prevReq = user.realm.requiredExp;
    const nextReq = user.nextRealm?.requiredExp ?? user.realm.requiredExp;
    const span = Math.max(1, nextReq - prevReq);
    const progressPct = user.nextRealm
      ? Math.min(100, Math.max(0, Math.round(((user.currentExp - prevReq) / span) * 100)))
      : 100;

    const miniIsRunning = Boolean(activeSession && activeSession.status === "IN_PROGRESS");

    async function handleMiniQuickStart() {
      if (miniActionBusyRef.current || !user) return;
      miniActionBusyRef.current = true;
      const nowMs = Date.now();
      const mins = user.preferences.defaultFocusMinutes || 25;
      const totalSec = mins * 60;
      const tempId = `temp_${nowMs}`;

      // 0ms synchronous PiP update before React state / network
      pipTimer.syncSession({
        isRunning: true,
        startedAtMs: nowMs,
        totalSec,
        realmName: user.realm.fullName,
        daoHieu: user.daoHieu,
        theme: user.preferences.theme,
      });

      if (user.preferences.soundEnabled) {
        setTimeout(() => audioEngine.playBell("start"), 0);
      }

      const optimisticSession: FocusSessionItem = {
        id: tempId,
        mode: "FOCUS",
        plannedMinutes: mins,
        startedAt: new Date(nowMs).toISOString(),
        endedAt: null,
        status: "IN_PROGRESS",
        expEarned: 0,
        stonesEarned: 0,
        contributionEarned: 0,
        taskId: null,
        task: null,
      };
      activeSessionRef.current = optimisticSession;
      setActiveSession(optimisticSession);

      try {
        const res = await fetch("/api/sessions/start", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode: "FOCUS", plannedMinutes: mins }),
        });
        const data = await res.json();

        // If user already pressed Stop before server responded, immediately cancel the created DB session
        if (cancelledTempIdRef.current === tempId) {
          cancelledTempIdRef.current = null;
          if (res.ok && data?.session?.id) {
            void fetch(`/api/sessions/${data.session.id}/cancel`, { method: "POST" });
          }
          return;
        }

        if (res.ok && data.session) {
          // Keep exact client start timestamp so PiP never restarts/jumps
          const persisted = {
            ...data.session,
            startedAt: new Date(nowMs).toISOString(),
          };
          if (activeSessionRef.current?.id === tempId) {
            activeSessionRef.current = persisted;
            setActiveSession(persisted);
          }
        } else if (activeSessionRef.current?.id === tempId) {
          activeSessionRef.current = null;
          setActiveSession(null);
          pipTimer.syncSession({
            isRunning: false,
            startedAtMs: null,
            totalSec,
          });
          notify(data?.error || "Không thể bắt đầu phiên bế quan.");
        }
      } catch {
        if (activeSessionRef.current?.id === tempId) {
          activeSessionRef.current = null;
          setActiveSession(null);
          pipTimer.syncSession({
            isRunning: false,
            startedAtMs: null,
            totalSec,
          });
        }
      } finally {
        miniActionBusyRef.current = false;
      }
    }

    async function handleMiniQuickStop() {
      const sess = activeSessionRef.current;
      if (!sess) return;
      const totalSec = (user?.preferences.defaultFocusMinutes || 25) * 60;
      miniActionBusyRef.current = false;

      // 0ms stop inside PiP
      pipTimer.syncSession({
        isRunning: false,
        startedAtMs: null,
        totalSec,
      });

      activeSessionRef.current = null;
      setActiveSession(null);

      if (sess.id.startsWith("temp_")) {
        cancelledTempIdRef.current = sess.id;
      } else {
        void fetch(`/api/sessions/${sess.id}/cancel`, { method: "POST" });
      }
      notify("Đã dừng phiên bế quan từ đồng hồ thu nhỏ.");
    }

    async function handleCompleteFromPip() {
      const sess = activeSessionRef.current;
      if (!sess || sess.id.startsWith("temp_") || pipCompletingRef.current === sess.id) {
        return;
      }
      pipCompletingRef.current = sess.id;
      try {
        const res = await fetch(`/api/sessions/${sess.id}/complete`, {
          method: "POST",
        });
        const data = await res.json();
        if (res.ok) {
          if (user?.preferences.soundEnabled) {
            setTimeout(() => audioEngine.playBell("complete"), 0);
          }
          notify(
            data.mode === "FOCUS"
              ? `Xuất quan viên mãn! +${data.expEarned} Linh Khí, +${data.stonesEarned} Linh Thạch.`
              : "Điều tức hoàn tất!"
          );
          if (
            typeof window !== "undefined" &&
            "Notification" in window &&
            Notification.permission === "granted"
          ) {
            new Notification("Tĩnh Tâm Tiên Lộ — Hết giờ bế quan!", {
              body:
                data.mode === "FOCUS"
                  ? `Đạo hữu vừa nhận +${data.expEarned} Linh Khí.`
                  : "Đã hết giờ điều tức!",
            });
          }
          activeSessionRef.current = null;
          setActiveSession(null);
          await fetchAll();
        }
      } catch {
        // ignore transient error
      } finally {
        pipCompletingRef.current = null;
      }
    }

    pipToggleHandlerRef.current = () => {
      const currentlyRunning = Boolean(
        activeSessionRef.current && activeSessionRef.current.status === "IN_PROGRESS"
      );
      if (currentlyRunning) {
        void handleMiniQuickStop();
      } else {
        void handleMiniQuickStart();
      }
    };

    pipCompleteHandlerRef.current = () => {
      void handleCompleteFromPip();
    };

    async function handleToggleFloatingTimer() {
      if (pipTimer.isOpen()) {
        pipTimer.close();
        setPipOpen(false);
        setMiniTimerOpen(false);
        return;
      }
      if (miniTimerOpen) {
        setMiniTimerOpen(false);
        return;
      }
      if (!user) return;

      const curSess = activeSessionRef.current;
      const curRunning = Boolean(curSess && curSess.status === "IN_PROGRESS");
      const totalSec =
        (curRunning && curSess
          ? curSess.plannedMinutes
          : user.preferences.defaultFocusMinutes || 25) * 60;
      const startedAtMs =
        curRunning && curSess ? new Date(curSess.startedAt).getTime() : null;

      const res = await pipTimer.open(
        {
          ...(() => {
            const t = computeTimerSnapshot(curSess, user.preferences.defaultFocusMinutes || 25);
            return { mm: t.mm, ss: t.ss, pct: t.pct };
          })(),
          isRunning: curRunning,
          startedAtMs,
          totalSec,
          realmName: user.realm.fullName,
          daoHieu: user.daoHieu,
          theme: user.preferences.theme,
        },
        {
          onToggle: () => pipToggleHandlerRef.current(),
          onClose: () => setPipOpen(false),
          onComplete: () => pipCompleteHandlerRef.current(),
        }
      );

      if (res.ok) {
        setPipOpen(true);
        setMiniTimerOpen(false);
      } else {
        // Fallback to compact in-page floating card when PiP is unavailable
        setMiniTimerOpen(true);
      }
    }

    const isFloatingOpen = pipOpen || miniTimerOpen;

    // Sleeping Parent Tab UI: unmount heavy page DOM while always-on-top PiP is active
    if (pipOpen) {
      return (
        <div className="pip-sleep-shell">
          <div className="pip-sleep-card">
            <div className="pip-sleep-title">Đang thu nhỏ siêu nhẹ</div>
            <p className="pip-sleep-sub">
              Đồng hồ nổi đang chạy độc lập ở chế độ tiết kiệm CPU/RAM tối đa.
            </p>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleToggleFloatingTimer}
              id="btn-wake-from-pip"
            >
              <Maximize2 size={14} />
              Mở lại giao diện chính
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="app-shell">
        <header className="hero-backdrop">
          <div className="hero-bg-art" />
          <div className="hero-bg-overlay" />

          <div className="top-bar">
            <div className="brand-block">
              <div className="seal-mark">靜</div>
              <div>
                <div className="brand-title font-serif">Tĩnh Tâm Tiên Lộ</div>
                <div className="brand-sub">Pomodoro Tu Tiên Giới</div>
              </div>
            </div>

            <nav className="nav-tabs" aria-label="Điều hướng chính">
              <button
                type="button"
                className={`nav-tab ${tab === "altar" ? "active" : ""}`}
                onClick={() => setTab("altar")}
                id="nav-tab-altar"
              >
                <Flame size={15} />
                Tọa Thiền
              </button>
              <button
                type="button"
                className={`nav-tab ${tab === "world" ? "active" : ""}`}
                onClick={() => setTab("world")}
                id="nav-tab-world"
              >
                <Compass size={15} />
                Tông Môn & Bot
              </button>
              <button
                type="button"
                className={`nav-tab ${tab === "codex" ? "active" : ""}`}
                onClick={() => setTab("codex")}
                id="nav-tab-codex"
              >
                <BookOpen size={15} />
                9 Cảnh Giới
              </button>
              <button
                type="button"
                className={`nav-tab ${tab === "settings" ? "active" : ""}`}
                onClick={() => setTab("settings")}
                id="nav-tab-settings"
              >
                <Sliders size={15} />
                Động Phủ & Sao Lưu
              </button>
              {user.isThienDao && (
                <button
                  type="button"
                  className={`nav-tab ${tab === "thiendao" ? "active" : ""}`}
                  onClick={() => setTab("thiendao")}
                  id="nav-tab-thiendao"
                  style={
                    tab === "thiendao"
                      ? { background: "var(--accent-gold)", color: "#fffdf9" }
                      : { color: "var(--accent-gold)", fontWeight: 700 }
                  }
                >
                  <Crown size={15} />
                  Thiên Đạo
                </button>
              )}
            </nav>

            <div className="user-pill-bar">
              <button
                type="button"
                className="theme-quick-btn"
                onClick={handleToggleFloatingTimer}
                id="btn-toggle-mini-timer"
                title="Mở / đóng cửa sổ đồng hồ nổi luôn hiển thị trên mọi tab"
              >
                <PictureInPicture2 size={14} />
                {isFloatingOpen ? "Đóng Thu Nhỏ" : "Thu nhỏ"}
              </button>
              <button
                type="button"
                className="theme-quick-btn"
                onClick={handleQuickCycleTheme}
                id="btn-quick-theme"
                title="Đổi nhanh phong cách giao diện"
              >
                <Palette size={14} />
                {THEME_LABELS[user.preferences.theme] || "Giao diện"}
              </button>
              <button
                type="button"
                className="theme-quick-btn"
                onClick={handleLogout}
                id="btn-logout"
                title="Đăng xuất"
              >
                <LogOut size={14} />
                Thoát
              </button>
            </div>
          </div>

          <div className="status-ribbon">
            <div className="cultivator-heading">
              <div className="row-wrap" style={{ gap: 12 }}>
                {user.isThienDao ? (
                  <div className="td-title-stage">
                    <span className="td-title-aura" aria-hidden="true" />
                    <span className="td-title-cloud td-title-cloud-1" aria-hidden="true" />
                    <span className="td-title-cloud td-title-cloud-2" aria-hidden="true" />
                    <CelestialDragonSvg
                      className="td-title-dragon td-title-dragon-main"
                      idPrefix="td-title-gold"
                      variant="gold"
                    />
                    <CelestialDragonSvg
                      className="td-title-dragon td-title-dragon-echo"
                      idPrefix="td-title-jade"
                      variant="jade"
                    />
                    {[1, 2, 3, 4, 5, 6].map((n) => (
                      <span
                        key={`ts${n}`}
                        className={`td-title-spark td-title-spark-${n}`}
                        aria-hidden="true"
                      />
                    ))}
                    <h1 className="td-title-text">{user.daoHieu}</h1>
                  </div>
                ) : (
                  <h1>{user.daoHieu}</h1>
                )}
                {user.isThienDao && (
                  <span className="tag td-crown-badge">
                    <Crown size={14} />
                    Thiên Đạo
                  </span>
                )}
              </div>
              <div className="cultivator-meta">
                <strong>{user.realm.fullName}</strong>
                <span className="meta-sep">·</span>
                <span>{user.realm.tier}</span>
                <span className="meta-sep">·</span>
                <span>{user.sect?.name || "Tán Tu"}</span>
                <span className="meta-sep">·</span>
                <span>{user.spiritStones.toLocaleString("vi-VN")} Linh Thạch</span>
              </div>
            </div>

            <div className="exp-ribbon-box">
              <div className="exp-ribbon-top">
                <span>
                  {user.realmLevel <= 0
                    ? `Phàm Nhân: ${user.preferences.mortalMinutesDone || 0}/30 phút Pomodoro`
                    : user.nextRealm
                    ? `Tiến tới ${user.nextRealm.fullName}`
                    : "Đã Phi Thăng Tiên Giới"}
                </span>
                <span className="font-mono">
                  {user.currentExp.toLocaleString("vi-VN")} /{" "}
                  {nextReq.toLocaleString("vi-VN")} Linh Khí ({progressPct}%)
                </span>
              </div>
              <div className="row-wrap" style={{ gap: 10 }}>
                <div className="progress-track" style={{ flex: 1 }}>
                  <div
                    className={`progress-fill ${user.canBreakthrough ? "ready" : ""}`}
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                {user.nextRealm && (
                  <button
                    type="button"
                    className={`btn btn-sm ${
                      user.canBreakthrough ? "btn-gold" : "btn-secondary"
                    }`}
                    onClick={() => {
                      setBreakthroughPreviewOutcome(null);
                      setBreakthroughModalOpen(true);
                    }}
                    id="btn-ribbon-breakthrough"
                    title="Xem tỉ lệ & luật đột phá cảnh giới"
                  >
                    <Zap size={14} />
                    Đột Phá
                  </button>
                )}
              </div>
            </div>
          </div>
        </header>

        <main className="main-content">
          {tab === "altar" && (
            <PomodoroAltar
              user={user}
              activeSession={activeSession}
              setActiveSession={setActiveSession}
              tasks={tasks}
              setTasks={setTasks}
              activeBots={world?.activeBots || EMPTY_BOTS}
              cultivatorLeaderboard={world?.cultivatorLeaderboard || EMPTY_LEADERS}
              onRefreshAll={fetchAll}
              onNotify={notify}
              onUpdatePreferences={handleUpdatePreferences}
              onOpenMiniTimer={handleToggleFloatingTimer}
              isMiniOpen={isFloatingOpen}
              isPipOpen={pipOpen}
              onOpenBreakthrough={() => {
                setBreakthroughPreviewOutcome(null);
                setBreakthroughModalOpen(true);
              }}
            />
          )}

          {tab === "world" && (
            <WorldPlaza
              user={user}
              world={world}
              onRefreshWorld={fetchWorld}
              onRefreshAll={fetchAll}
              onNotify={notify}
            />
          )}

          {tab === "codex" && (
            <CultivationCodex
              user={user}
              onBreakthrough={async () => {
                setBreakthroughPreviewOutcome(null);
                setBreakthroughModalOpen(true);
              }}
            />
          )}

          {tab === "settings" && (
            <DongPhuSettings
              user={user}
              recentSessions={recentSessions}
              onRefreshAll={fetchAll}
              onUpdateProfile={handleUpdateProfile}
              onNotify={notify}
            />
          )}

          {tab === "thiendao" && user.isThienDao && (
            <ThienDaoPanel
              user={user}
              onRefreshAll={fetchAll}
              onNotify={notify}
              onReplayGate={replayImmortalGate}
              onReplayWelcomeAudio={startWelcomeAudioAndSubtitles}
              onPreviewBreakthrough={(outcome) => {
                setBreakthroughPreviewOutcome(outcome);
                setBreakthroughModalOpen(true);
              }}
              onOpenRealBreakthrough={() => {
                setBreakthroughPreviewOutcome(null);
                setBreakthroughModalOpen(true);
              }}
              onTestBroadcastPopup={(message, isThienDao = true) => {
                setJoinPopup({ key: `test-${Date.now()}`, message, isThienDao });
                try {
                  if (isThienDao) audioEngine.playThienDaoBoom();
                  else audioEngine.playJoinTing();
                } catch {
                  // ignore audio errors
                }
              }}
            />
          )}
        </main>

        <footer className="app-thien-dao-footer font-serif">
          ✦ Thế giới được vận hành bởi Thiên Đạo mang tên Lewis ✦
        </footer>

        {miniTimerOpen && (
          <aside
            className="mini-timer-popup"
            aria-label="Đồng hồ Bế Quan thu nhỏ"
            style={{ width: 236, padding: "12px 14px", gap: 8 }}
          >
            <div className="mini-timer-header" style={{ flexWrap: "nowrap", gap: 6 }}>
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 5,
                  whiteSpace: "nowrap",
                  fontSize: "0.78rem",
                  fontWeight: 700,
                  color: "var(--accent-primary)",
                }}
              >
                <Flame size={13} color="var(--accent-primary)" />
                {miniIsRunning ? "Đang Bế Quan" : "Sẵn Sàng"}
              </span>
              <div style={{ display: "inline-flex", alignItems: "center", gap: 3, flexShrink: 0 }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ padding: "3px 5px" }}
                  onClick={() => {
                    setTab("altar");
                    setMiniTimerOpen(false);
                  }}
                  title="Mở rộng về Tọa Thiền"
                >
                  <Maximize2 size={12} />
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ padding: "3px 5px" }}
                  onClick={() => setMiniTimerOpen(false)}
                  title="Đóng"
                >
                  <X size={12} />
                </button>
              </div>
            </div>

            <MiniCountdown
              session={activeSession}
              defaultMinutes={user.preferences.defaultFocusMinutes || 25}
            />

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
              }}
            >
              <span
                className="list-item-sub"
                style={{
                  fontSize: "0.72rem",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {user.realm.fullName}
              </span>
              {!miniIsRunning ? (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  style={{ padding: "5px 10px", flexShrink: 0 }}
                  onClick={handleMiniQuickStart}
                >
                  <Play size={12} />
                  Bắt đầu
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ padding: "5px 10px", flexShrink: 0 }}
                  onClick={handleMiniQuickStop}
                >
                  <Square size={11} />
                  Dừng
                </button>
              )}
            </div>
          </aside>
        )}

        {showWelcomeBanner && (
          <div className="top-translation-popup" role="status" aria-live="polite">
            <div key={welcomeLineIdx} className="top-translation-body">
              <div className="top-translation-quote">
                “{DAOHUU_SUBTITLES[welcomeLineIdx]?.original}”
              </div>
              <div className="top-translation-meaning">
                {DAOHUU_SUBTITLES[welcomeLineIdx]?.translation}
              </div>
              <div className="top-translation-progress">
                {welcomeLineIdx + 1} / {DAOHUU_SUBTITLES.length}
              </div>
            </div>
            <div className="row-wrap" style={{ gap: 6, flexShrink: 0 }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ padding: "5px 10px" }}
                onClick={() => {
                  setWelcomeLineIdx((prev) => (prev + 1) % DAOHUU_SUBTITLES.length);
                }}
                id="btn-popup-next-line"
                title="Câu tiếp theo"
              >
                Tiếp
                <ChevronRight size={14} />
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ padding: "5px 7px" }}
                onClick={() => {
                  if (welcomeAudioRef.current) {
                    welcomeAudioRef.current.pause();
                  }
                  setShowWelcomeBanner(false);
                }}
                title="Đóng"
              >
                <X size={14} />
              </button>
            </div>
          </div>
        )}

        {breakthroughModalOpen && (
          <BreakthroughModal
            user={user}
            previewOutcome={breakthroughPreviewOutcome}
            onClose={() => {
              setBreakthroughModalOpen(false);
              setBreakthroughPreviewOutcome(null);
            }}
            onCompleted={fetchAll}
            onNotify={notify}
          />
        )}

        {toast && (
          <div className="toast-bar" role="status" aria-live="polite">
            <Sparkles size={16} />
            <span>{toast}</span>
          </div>
        )}

        {joinPopup && (
          <div
            key={joinPopup.key}
            className={`join-toast-popup ${joinPopup.isThienDao ? "thien-dao-epic" : ""}`}
            role="status"
            aria-live="polite"
          >
            {joinPopup.isThienDao ? (
              <>
                <span className="td-dao-halo" aria-hidden="true" />
                <span className="td-blast-core" aria-hidden="true" />
                <span className="td-shockwave" aria-hidden="true" />
                <span className="td-shockwave td-shockwave-2" aria-hidden="true" />
                <span className="td-shockwave td-shockwave-3" aria-hidden="true" />
                <span className="td-shockwave td-shockwave-4" aria-hidden="true" />
                <span className="td-flame-aura" aria-hidden="true" />
                <span className="td-beam td-beam-1" aria-hidden="true" />
                <span className="td-beam td-beam-2" aria-hidden="true" />
                <span className="td-beam td-beam-3" aria-hidden="true" />
                <span className="td-shimmer" aria-hidden="true" />
                <span className="td-flash" aria-hidden="true" />

                <span className="td-cloud td-cloud-mist-1" aria-hidden="true" />
                <span className="td-cloud td-cloud-mist-2" aria-hidden="true" />
                <span className="td-cloud td-cloud-mist-3" aria-hidden="true" />
                <span className="td-cloud td-cloud-mist-4" aria-hidden="true" />

                {[1, 2, 3, 4].map((n) => (
                  <svg
                    key={`c${n}`}
                    className={`td-cloud-svg td-cloud-svg-${n}`}
                    viewBox="0 0 120 44"
                    aria-hidden="true"
                  >
                    <path
                      fill="currentColor"
                      d="M14 34c-6 0-11-4.5-11-10.2C3 18.6 7 14.4 12.2 14c2.1-6 7.8-10 14.5-10 6.8 0 12.6 4.2 14.6 10.3 2-.9 4.2-1.4 6.6-1.4 8 0 14.6 6.2 15.2 14 2.1-1.3 4.6-2.1 7.3-2.1 6.7 0 12.1 4.1 12.6 9.2H14z"
                    />
                    <path
                      fill="none"
                      stroke="rgba(214, 184, 118, 0.72)"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      d="M84 34c7.5 0 13.5-4.4 13.5-9.8 0-4.6-4.2-8.2-9.2-8.2-4.2 0-7.2 2.8-7.2 6 0 2.6 2 4.5 4.6 4.5"
                    />
                  </svg>
                ))}

                <CelestialDragonSvg
                  className="td-popup-dragon td-dragon-1"
                  idPrefix="td-pop-gold-1"
                  variant="gold"
                />
                <CelestialDragonSvg
                  className="td-popup-dragon td-dragon-2"
                  idPrefix="td-pop-jade-2"
                  variant="jade"
                />
                <CelestialDragonSvg
                  className="td-popup-dragon td-dragon-3"
                  idPrefix="td-pop-gold-3"
                  variant="gold"
                />

                {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                  <svg
                    key={`b${n}`}
                    className={`td-bird td-bird-${n}`}
                    viewBox="0 0 48 28"
                    aria-hidden="true"
                  >
                    <g className="td-bird-wings">
                      <path
                        fill="currentColor"
                        d="M24 16 C18 7, 9 4, 2 7 C8 10, 15 13, 21 17 Z"
                      />
                      <path
                        fill="currentColor"
                        d="M24 16 C30 7, 39 4, 46 7 C40 10, 33 13, 27 17 Z"
                      />
                    </g>
                    <path
                      fill="rgba(214, 184, 118, 0.95)"
                      d="M19 17 L24 14 L29 17 L24 22 Z"
                    />
                  </svg>
                ))}

                {Array.from({ length: 14 }, (_, i) => (
                  <span
                    key={`s${i + 1}`}
                    className={`td-spark td-spark-${i + 1}`}
                    aria-hidden="true"
                  />
                ))}
                {Array.from({ length: 10 }, (_, i) => (
                  <span
                    key={`r${i + 15}`}
                    className={`td-spark td-ray td-spark-${i + 15}`}
                    aria-hidden="true"
                  />
                ))}
                {Array.from({ length: 10 }, (_, i) => (
                  <span
                    key={`m${i + 1}`}
                    className={`td-mote td-mote-${i + 1}`}
                    aria-hidden="true"
                  />
                ))}

                <div className="td-emblem" aria-hidden="true">
                  <Crown size={22} />
                </div>
              </>
            ) : (
              <span className="join-toast-dot" />
            )}
            {joinPopup.isThienDao ? (
              <div className="join-toast-text td-epic-text">
                <span className="td-epic-kicker">✦ THIÊN ĐẠO GIÁNG THẾ ✦</span>
                <span className="td-epic-headline">{joinPopup.message}</span>
              </div>
            ) : (
              <div className="join-toast-text">{joinPopup.message}</div>
            )}
            <button
              type="button"
              className={`join-toast-close ${joinPopup.isThienDao ? "td-epic-close" : ""}`}
              onClick={() => setJoinPopup(null)}
              aria-label="Đóng thông báo"
            >
              <X size={13} />
            </button>
            {joinPopup.isThienDao && (
              <div className="td-fuse-track" aria-hidden="true">
                <div className="td-fuse-bar" />
              </div>
            )}
          </div>
        )}
      </div>
    );
  })();

  const activeYouTubeSound = user
    ? (() => {
        const activeCustom = (user.preferences.customSounds || []).find(
          (s) => s.id === user.preferences.ambientMode
        );
        const ytId = activeCustom ? extractYouTubeId(activeCustom.url) : null;
        return activeCustom && ytId ? { id: ytId, name: activeCustom.name } : null;
      })()
    : null;

  return (
    <>
      {activeYouTubeSound && (
        <iframe
          width="1"
          height="1"
          src={`https://www.youtube.com/embed/${activeYouTubeSound.id}?autoplay=1&loop=1&playlist=${activeYouTubeSound.id}&rel=0`}
          title={activeYouTubeSound.name}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            width: 1,
            height: 1,
            opacity: 0,
            pointerEvents: "none",
            border: 0,
          }}
        />
      )}
      <audio
        ref={welcomeAudioRef}
        src={DEFAULT_TRACKS[0].url}
        preload="none"
        playsInline
        onTimeUpdate={(e) => {
          const audio = e.currentTarget;
          const dur = audio.duration;
          const cur = audio.currentTime;
          if (!Number.isFinite(dur) || dur <= 0) return;

          let nextIdx = 0;
          const hasExplicitStarts = DAOHUU_SUBTITLES.some(
            (l) => typeof l.startSec === "number"
          );
          if (hasExplicitStarts) {
            for (let i = 0; i < DAOHUU_SUBTITLES.length; i++) {
              const start =
                DAOHUU_SUBTITLES[i].startSec ??
                (dur / DAOHUU_SUBTITLES.length) * i;
              if (cur >= start) nextIdx = i;
            }
          } else {
            const slice = dur / DAOHUU_SUBTITLES.length;
            nextIdx = Math.min(
              DAOHUU_SUBTITLES.length - 1,
              Math.floor(cur / Math.max(0.5, slice))
            );
          }
          setWelcomeLineIdx((prev) => (prev === nextIdx ? prev : nextIdx));
        }}
      />
      {pageContent}
      {gateOverlay}
    </>
  );
}
