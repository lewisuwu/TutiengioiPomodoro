"use client";

import React, { useCallback, useEffect, useState } from "react";
import type {
  BroadcastItem,
  BroadcastResponse,
  FocusSessionItem,
  TaskItem,
  TruyenAmConfig,
  UserProfile,
  WorldSyncData,
} from "@/lib/types";
import type { UitGpaProfile } from "@/lib/uitGpaEngine";
import { revisionOf } from "@/lib/gpaPersistence";
import {sessionMeta} from "@/lib/study16";
import {applyPointer} from "./Figures";
import { AuthGate } from "./AuthGate";
import { PomodoroAltar } from "./PomodoroAltar";
import dynamic from "next/dynamic";
const ExpandedVisuals=dynamic(()=>import("./ExpandedVisuals").then(m=>m.ExpandedVisuals),{ssr:false});
const WorldPlaza=dynamic(()=>import("./WorldPlaza").then(m=>m.WorldPlaza),{ssr:false,loading:()=> <div role="status" className="stage16">Đang mở Tiên Giới Quảng Trường…</div>});
const CultivationCodex=dynamic(()=>import("./CultivationCodex").then(m=>m.CultivationCodex),{ssr:false,loading:()=> <div role="status" className="stage16">Đang mở Tàng Kinh Các…</div>});
const DongPhuSettings=dynamic(()=>import("./DongPhuSettings").then(m=>m.DongPhuSettings),{ssr:false,loading:()=> <div role="status" className="stage16">Đang mở Động Phủ…</div>});
const BreakthroughModal=dynamic(()=>import("./AscensionModal").then(m=>m.BreakthroughModal),{ssr:false,loading:()=> <div role="status" className="stage16">Đang mở trận pháp…</div>});
const AcademyHall=dynamic(()=>import("./AcademyHall").then(m=>m.AcademyHall),{ssr:false,loading:()=> <div role="status" className="stage16">Đang mở Thiên Đạo Học Phủ…</div>});
const AiAdvisorChat=dynamic(()=>import("./AiAdvisorChat").then(m=>m.AiAdvisorChat),{ssr:false,loading:()=> <div role="status" className="stage16">Đang triệu hồi Thiên Đạo Quân Sư…</div>});
const ThienDaoPanel=dynamic(()=>import("./ThienDaoPanel").then(m=>m.ThienDaoPanel),{ssr:false,loading:()=> <div role="status" className="stage16">Đang mở Thiên Đạo Khống Chế…</div>});
const ThienDaoAuraCanvas=dynamic(()=>import("./ThienDaoAuraCanvas").then(m=>m.ThienDaoAuraCanvas),{ssr:false});
import { audioEngine, DAOHUU_SUBTITLES, DEFAULT_TRACKS, extractYouTubeId } from "@/lib/audio";
import { pipTimer } from "@/lib/pipTimer";
import {
  BookOpen,
  Bot,
  Check,
  ChevronRight,
  Compass,
  Crown,
  Flame,
  Gem,
  GraduationCap,
  LogOut,
  Maximize2,
  Minimize2,

  Palette,
  PictureInPicture2,
  Play,
  Shield,
  Sliders,
  Sparkles,
  Square,
  X,
  Zap,
} from "lucide-react";

type ActiveTab = "altar" | "academy" | "world" | "codex" | "settings" | "thiendao";

import { THEMES } from "@/lib/themes";
type ThemeId = (typeof THEMES)[number]["id"];
const THEME_LABELS = Object.fromEntries(THEMES.map(t=>[t.id,t.name]));

function computeTimerSnapshot(
  session: FocusSessionItem | null,
  defaultMinutes: number
): { mm: string; ss: string; pct: number; running: boolean; rem: number } {
  const running = Boolean(session && session.status === "IN_PROGRESS");
  const totalSec = (running && session ? session.plannedMinutes : defaultMinutes) * 60;
  let rem = totalSec;
  if (running && session) {
    const elapsed = Math.floor(((session.pausedAt?Date.parse(session.pausedAt):Date.now()) - new Date(session.startedAt).getTime()) / 1000);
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
  const gateUnmountTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const [miniTimerOpen, setMiniTimerOpen] = useState(false);
  const [pipOpen, setPipOpen] = useState(false);
  const pipToggleHandlerRef = React.useRef<() => void>(() => {});
  const pipCompleteHandlerRef = React.useRef<() => void>(() => {});
  const [showWelcomeBanner, setShowWelcomeBanner] = useState(false);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [activeSession, setActiveSession] = useState<FocusSessionItem | null>(null);
  const activeSessionRef = React.useRef<FocusSessionItem | null>(null);
  const miniActionBusyRef = React.useRef(false);
  const sessionEpoch = React.useRef(0);
  const pipCompletingRef = React.useRef<string | null>(null);
  const [recentSessions, setRecentSessions] = useState<FocusSessionItem[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [world, setWorld] = useState<WorldSyncData | null>(null);
  const [tab, selectTab] = useState<ActiveTab>("altar");
  function setTab(t:ActiveTab){if(t!=="altar")setZenFocusMode(false);selectTab(t)}
  const [advisorDockOpen, setAdvisorDockOpen] = useState(false);
  const [toast, setToast] = useState<{ id: number; msg: string } | null>(null);
  const [joinPopup, setJoinPopup] = useState<{
    key: string;
    message: string;
    isThienDao?: boolean;
  } | null>(null);
  const [truyenAmBanner, setTruyenAmBanner] = useState<{
    key: string;
    message: string;
    config: TruyenAmConfig;
  } | null>(null);

  useEffect(() => {
    activeSessionRef.current = activeSession;
  }, [activeSession]);

  const activeSessionStatus = activeSession?.status ?? null;
  const activeSessionStartedAt = activeSession?.startedAt ?? null;
  const activeSessionPlannedMinutes = activeSession?.plannedMinutes ?? null;
  const userRealmName = user?.realm.fullName ?? "";
  const userDaoHieu = user?.daoHieu ?? "";
  const savedCursorPrefsRef = React.useRef<{ art?: string; size?: string; fx?: string }>({});
  useEffect(() => {
    savedCursorPrefsRef.current = {
      art: user?.preferences.cursorArt,
      size: user?.preferences.cursorSize,
      fx: user?.preferences.cursorFx,
    };
  }, [user?.preferences.cursorArt, user?.preferences.cursorSize, user?.preferences.cursorFx]);
  useEffect(() => {
    if (user?.id) {
      const saved = savedCursorPrefsRef.current;
      try {
        if (saved.art && !localStorage.getItem("pointer." + user.id)) {
          localStorage.setItem("pointer." + user.id, saved.art);
        }
        if (saved.size && !localStorage.getItem("cursor-size." + user.id)) {
          localStorage.setItem("cursor-size." + user.id, saved.size);
        }
        if (saved.fx && !localStorage.getItem("cursor-fx." + user.id)) {
          localStorage.setItem("cursor-fx." + user.id, saved.fx);
        }
      } catch {
        // ignore storage errors
      }
    }
    applyPointer(user?.id, undefined, user?.totalFocusMinutes, !!user?.isThienDao);
  }, [user?.id, user?.totalFocusMinutes, user?.isThienDao]);
  useEffect(()=>()=>applyPointer(),[user?.id]);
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
    setToast({ id: Date.now() + Math.random(), msg });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(t);
  }, [toast]);

  const prevThemeRef = React.useRef<string>("");
  React.useLayoutEffect(() => {
    const root = document.documentElement;
    const next = user?.preferences.theme ?? "ink";
    const prev = prevThemeRef.current || root.dataset.theme || "";
    prevThemeRef.current = next;
    if (root.dataset.theme === next) return;
    root.dataset.theme = next;
    if (!prev || prev === next) return;
    const prevBg = THEMES.find((t) => t.id === prev)?.background;
    const nextBg = THEMES.find((t) => t.id === next)?.background;
    if (!prevBg || prevBg === nextBg) return;
    const scene = document.querySelector<HTMLElement>(".app-shell[data-land] .xianxia-bg-scene");
    const fade = scene && root.dataset.motion !== "off" &&
      !document.hidden && !matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!fade || !scene) return;
    const overlay = document.createElement("span");
    overlay.setAttribute("aria-hidden", "true");
    overlay.style.cssText = "position:absolute;inset:0;pointer-events:none;background:center/cover no-repeat;will-change:opacity";
    overlay.style.backgroundImage = `url("${prevBg}")`;
    scene.appendChild(overlay);
    const animation = overlay.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, easing: "ease-out" });
    animation.onfinish = () => overlay.remove();
    return () => { animation.cancel(); overlay.remove(); };
  }, [user?.preferences.theme]);

  const worldFetchInFlightRef = React.useRef(false);
  const meFetchInFlightRef = React.useRef(false);
  const syncChannelRef = React.useRef<BroadcastChannel | null>(null);

  const notifyOtherTabsSync = useCallback(() => {
    try {
      syncChannelRef.current?.postMessage({ type: "sync", at: Date.now() });
    } catch {
      // ignore BroadcastChannel errors
    }
  }, []);

  const lastWorldSigRef = React.useRef("");
  const lastUserSigRef = React.useRef("");
  const lastSessionSigRef = React.useRef("");
  const lastRecentSigRef = React.useRef("");
  const lastTasksSigRef = React.useRef("");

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
        const sig = JSON.stringify(data);
        if (sig !== lastWorldSigRef.current) {
          lastWorldSigRef.current = sig;
          setWorld(data);
        }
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

    setGateClosing(true);
    // Keep the overlay mounted while both physical door leaves visibly part.
    gateUnmountTimerRef.current = setTimeout(() => setBooting(false), 680);
  }, []);

  useEffect(() => () => {
    if (gateUnmountTimerRef.current) clearTimeout(gateUnmountTimerRef.current);
  }, []);

  const pendingPatchRef = React.useRef<Record<string, unknown>>({});
  const profileEpoch=React.useRef(0);
  const profileReadVersion=React.useRef(0);
  const profileWrites=React.useRef(0);
  const saveQueue=React.useRef(Promise.resolve());
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadingAccount, setLoadingAccount] = useState(true);
  const fetchAll = useCallback(
    async (isInitialBoot = false) => {
      if (!isInitialBoot && meFetchInFlightRef.current) return;
      const epoch = sessionEpoch.current;
      const readVersion=profileReadVersion.current;
      meFetchInFlightRef.current = true;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), isInitialBoot ? 8000 : 12000);

      try {
        if (isInitialBoot) {
          setLoadingAccount(true);
          setBootProgress(42);
        }
        const meRes = await fetch(isInitialBoot ? "/api/auth/me?boot=1" : "/api/auth/me", {
          credentials: "same-origin",
          cache: "no-store",
          signal: controller.signal,
        });
        if (isInitialBoot) setBootProgress(78);
        const meData = await meRes.json();
        if(epoch!==sessionEpoch.current&&!isInitialBoot)return;

        if (!meRes.ok && meRes.status !== 401) {
          if (isInitialBoot) setLoadFailed(true);
          return;
        }
        setLoadFailed(false);
        if (!meData?.user) {
          lastUserSigRef.current = "";
          lastSessionSigRef.current = "";
          lastRecentSigRef.current = "";
          lastTasksSigRef.current = "";
          setUser(null);
          setActiveSession(null);
          setRecentSessions([]);
          setTasks([]);
          return;
        }

        if (readVersion===profileReadVersion.current && !profileWrites.current) {
          const userSig = JSON.stringify(meData.user);
          if (userSig !== lastUserSigRef.current) {
            lastUserSigRef.current = userSig;
            setUser(meData.user);
          }
        }
        if (epoch === sessionEpoch.current && !miniActionBusyRef.current) {
          const nextSess = meData.activeSession || null;
          const sessSig = JSON.stringify(nextSess);
          if (sessSig !== lastSessionSigRef.current) {
            lastSessionSigRef.current = sessSig;
            setActiveSession(nextSess);
          }
        }
        const nextRecent = meData.recentSessions || [];
        const recentSig = JSON.stringify(nextRecent);
        if (recentSig !== lastRecentSigRef.current) {
          lastRecentSigRef.current = recentSig;
          setRecentSessions(nextRecent);
        }

        // Fire tasks in background with cache: "no-store" so task edits always stay fresh
        void fetch("/api/tasks", {
          credentials: "same-origin",
          cache: "no-store",
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((tData) => {
            if (tData?.tasks) {
              const tasksSig = JSON.stringify(tData.tasks);
              if (tasksSig !== lastTasksSigRef.current) {
                lastTasksSigRef.current = tasksSig;
                setTasks(tData.tasks);
              }
            }
          })
          .catch(() => {});
      } catch {
        if (isInitialBoot) setLoadFailed(true);
      } finally {
        clearTimeout(timeoutId);
        meFetchInFlightRef.current = false;
        if (isInitialBoot) {
          setLoadingAccount(false);
          triggerGateOpen();
        }
      }
    },
    [triggerGateOpen]
  );

  const syncAllAndWorld = useCallback(async () => {
    await Promise.all([fetchAll(false), fetchWorld()]);
    notifyOtherTabsSync();
  }, [fetchAll, fetchWorld, notifyOtherTabsSync]);

  const bootFetchedRef = React.useRef(false);

  useEffect(() => {
    if (bootFetchedRef.current) return;
    bootFetchedRef.current = true;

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
  const [breakthroughPreviewRealmMajor, setBreakthroughPreviewRealmMajor] =
    useState<number | null>(null);
  const [themePickerOpen, setThemePickerOpen] = useState(false);
  const [zenFocusMode, setZenFocusMode] = useState(false);

  // Global UX shortcuts: Esc exits Zen mode / closes theme picker; F toggles Zen mode on Altar
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inEditable =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if(document.querySelector("dialog[open]"))return;
      if (e.key === "Escape") {
        if (themePickerOpen) {
          setThemePickerOpen(false);
          return;
        }
        if (zenFocusMode) {
          setZenFocusMode(false);
        }
        return;
      }

      if (themePickerOpen || inEditable || e.ctrlKey || e.metaKey || e.altKey) return;
      if ((e.key === "f" || e.key === "F") && tab === "altar" && !breakthroughModalOpen) {
        e.preventDefault();
        setZenFocusMode((z) => !z);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [themePickerOpen, zenFocusMode, tab, breakthroughModalOpen]);

  const replay=React.useRef<number[]>([])
  useEffect(()=>()=>{replay.current.forEach(clearTimeout)},[])
  const replayImmortalGate = useCallback(() => {
    replay.current.forEach(clearTimeout)
    const schedule=(fn:()=>void,ms:number)=>replay.current.push(window.setTimeout(fn,ms))

    setBootProgress(20);
    setGateClosing(false);
    setBooting(true);
    schedule(() => setBootProgress(65), 180);
    schedule(() => setBootProgress(100), 420);
    schedule(() => {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => setGateClosing(true));
      });
    }, 660);
    schedule(() => setBooting(false), 4760);
  }, []);
  const [welcomeLineIdx, setWelcomeLineIdx] = useState(0);
  const welcomeAudioRef = React.useRef<HTMLAudioElement | null>(null);
  const seenBroadcastIdsRef = React.useRef<Set<string>>(new Set());
  const seenJoinSigTimeRef = React.useRef<Map<string, number>>(new Map());
  const broadcastPrimedRef = React.useRef(false);
  const currentUserId = user?.id ?? null;

  useEffect(() => {
    if (!joinPopup) return;
    const t = setTimeout(() => setJoinPopup(null), joinPopup.isThienDao ? 8500 : 5000);
    return () => clearTimeout(t);
  }, [joinPopup]);

  useEffect(() => {
    if (!truyenAmBanner) return;
    const sec = truyenAmBanner.config.durationSec;
    if (!sec || sec <= 0) return; // 0 = giữ nguyên trên màn hình tới khi người dùng bấm Đóng
    const ms = Math.max(6000, Math.min(60000, sec * 1000));
    const t = setTimeout(() => setTruyenAmBanner(null), ms);
    return () => clearTimeout(t);
  }, [truyenAmBanner]);

  const [welcomeAudioBlocked, setWelcomeAudioBlocked] = useState(false);

  useEffect(() => {
    if (!showWelcomeBanner || !welcomeAudioBlocked) return;
    const dur = DAOHUU_SUBTITLES[welcomeLineIdx]?.durationMs ?? 3800;
    const t = setTimeout(() => {
      if (welcomeLineIdx + 1 < DAOHUU_SUBTITLES.length) {
        setWelcomeLineIdx((prev) => prev + 1);
      } else {
        setShowWelcomeBanner(false);
        setWelcomeAudioBlocked(false);
      }
    }, dur);
    return () => clearTimeout(t);
  }, [showWelcomeBanner, welcomeAudioBlocked, welcomeLineIdx]);

  function startWelcomeAudioAndSubtitles(){
    setWelcomeLineIdx(0);
    setWelcomeAudioBlocked(false);
    setShowWelcomeBanner(true);
    const audio = welcomeAudioRef.current;
    if (!audio) {
      setWelcomeAudioBlocked(true);
      return;
    }
    audio.pause();
    audio.currentTime = 0;
    audio.volume = .42;
    void audio.play().catch(error=>{
      if(error.name!=="AbortError") {
        setWelcomeAudioBlocked(true);
      }
    });
  }

  // Thông Báo Toàn Tu Tiên Giới: poll /api/world/broadcast mỗi 2500ms (tạm dừng hoàn toàn khi đang mở PiP)
  useEffect(() => {
    if (!currentUserId || pipOpen) return;
    let cancelled = false;
    let inFlight = false;

    const pollBroadcast = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const res = await fetch("/api/world/broadcast", {
          credentials: "same-origin",
          cache: "no-store",
        });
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

        let toNotifyJoin: BroadcastItem | null = null;
        let toNotifyTruyenAm: BroadcastItem | null = null;
        let hasWorldEvent = false;
        const nowMs = Date.now();

        // items sắp xếp mới nhất trước -> duyệt từ cũ đến mới, chống lặp triệt để
        for (let i = items.length - 1; i >= 0; i--) {
          const item = items[i];
          if (seenBroadcastIdsRef.current.has(item.id)) continue;
          seenBroadcastIdsRef.current.add(item.id);
          hasWorldEvent = true;

          // THIEN_DAO_QUOTE chỉ dùng làm tín hiệu đồng bộ realtime, không hiện popup
          if (item.eventType === "THIEN_DAO_QUOTE") {
            continue;
          }

          if (item.eventType === "THIEN_DAO") {
            toNotifyTruyenAm = item;
            continue;
          }

          if (item.userId === currentUserId) continue;

          // Chống trùng USER_JOINED cho cùng 1 người trong 20 giây (không bao giờ hiện 2-3 lần)
          if (item.eventType === "USER_JOINED") {
            const sig = `${item.eventType}|${item.userId || ""}|${item.message}`;
            const prevMs = seenJoinSigTimeRef.current.get(sig) || 0;
            if (nowMs - prevMs < 20_000) continue;
            seenJoinSigTimeRef.current.set(sig, nowMs);
          }

          toNotifyJoin = item;
        }

        // Bất cứ sự kiện mới nào (đột phá, quote, gia nhập, truyền âm) đều đồng bộ ngay thế giới realtime
        if (hasWorldEvent) {
          void fetchWorld();
        }

        if (toNotifyTruyenAm) {
          const cfg: TruyenAmConfig = toNotifyTruyenAm.truyenAmConfig || {
            style: "ancient_scroll",
            title: "THIÊN ĐẠO TRUYỀN ÂM",
            seal: "勅",
            durationSec: 0,
            align: "left",
          };
          setTruyenAmBanner({
            key: toNotifyTruyenAm.id,
            message: toNotifyTruyenAm.message,
            config: cfg,
          });
          try {
            audioEngine.playTruyenAmChime();
          } catch {
            // ignore audio errors
          }
        }

        if (toNotifyJoin) {
          const isTD = Boolean(toNotifyJoin.isThienDao);
          setJoinPopup({
            key: toNotifyJoin.id,
            message: toNotifyJoin.message,
            isThienDao: isTD,
          });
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

    const initBroadcastTimer = setTimeout(() => {
      if (!cancelled && (typeof document === "undefined" || !document.hidden)) {
        void pollBroadcast();
      }
    }, 1500);
    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      void pollBroadcast();
    }, 5000);
    return () => {
      cancelled = true;
      clearTimeout(initBroadcastTimer);
      clearInterval(timer);
    };
  }, [currentUserId, pipOpen, fetchWorld]);

  // Đồng bộ Tu Tiên Giới realtime mỗi 12 giây + đồng bộ trạng thái cá nhân mỗi 30 giây + tự làm mới tức thì khi quay lại tab / online / đổi ở tab khác
  useEffect(() => {
    if (!currentUserId || pipOpen) return;
    let lastFocusSyncAt = 0;

    const triggerImmediateSync = () => {
      const now = Date.now();
      if (now - lastFocusSyncAt < 1200) return;
      lastFocusSyncAt = now;
      void fetchWorld();
      if (Object.keys(pendingPatchRef.current).length === 0) {
        void fetchAll(false);
      }
    };

    const initTimer = setTimeout(() => {
      void fetchWorld();
    }, 600);

    const worldTimer = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      void fetchWorld();
    }, 12000);

    const profileTimer = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      if (Object.keys(pendingPatchRef.current).length > 0) return;
      void fetchAll(false);
    }, 30000);

    const onVisibility = () => {
      if (typeof document !== "undefined" && !document.hidden) {
        triggerImmediateSync();
      }
    };
    const onFocusOrOnline = () => triggerImmediateSync();

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", onFocusOrOnline);
    window.addEventListener("online", onFocusOrOnline);

    let bc: BroadcastChannel | null = null;
    if (typeof window !== "undefined" && "BroadcastChannel" in window) {
      try {
        bc = new BroadcastChannel("tinh-tam-tien-lo-sync");
        syncChannelRef.current = bc;
        bc.onmessage = () => {
          triggerImmediateSync();
        };
      } catch {
        bc = null;
      }
    }

    return () => {
      clearTimeout(initTimer);
      clearInterval(worldTimer);
      clearInterval(profileTimer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", onFocusOrOnline);
      window.removeEventListener("online", onFocusOrOnline);
      if (bc) {
        try {
          bc.close();
        } catch {
          // ignore
        }
        if (syncChannelRef.current === bc) {
          syncChannelRef.current = null;
        }
      }
    };
  }, [currentUserId, pipOpen, fetchWorld, fetchAll]);

  const prefSaveTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);


  const flushProfilePatch = useCallback(async () => {
    const payload = pendingPatchRef.current;
    pendingPatchRef.current = {};
    if (Object.keys(payload).length === 0) return;
    const theme = (payload.preferences as {theme?:ThemeId}|undefined)?.theme;
    const revision = profileEpoch.current;
    let saveError: Error | null = null;
    const save = async () => {
      try {
        const res = await fetch("/api/auth/me", {
          method:"PATCH", credentials:"same-origin", cache:"no-store",
          headers:{"Content-Type":"application/json"}, body:JSON.stringify(payload),
          signal:AbortSignal.timeout(12000)
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        if (theme && revision===profileEpoch.current) notify("Đã lưu cảnh sắc "+THEME_LABELS[theme]);
        notifyOtherTabsSync();
      } catch (err) {
        saveError = err instanceof Error ? err : new Error("Save failed");
        notify("Chưa lưu được thiết lập. Đang tải lại dữ liệu từ máy chủ.");
        if(revision===profileEpoch.current) queueMicrotask(()=>void fetchAll(false));
      } finally {
        profileWrites.current--;
        profileReadVersion.current++;
      }
    };
    profileWrites.current++;
    const queued = saveQueue.current.then(save,save);
    saveQueue.current=queued;
    await queued;
    if (saveError) throw saveError;
  }, [notifyOtherTabsSync,notify,fetchAll]);

  useEffect(() => {
    const flushOnLeave = () => {
      const payload = pendingPatchRef.current;
      if (Object.keys(payload).length === 0) return;
      pendingPatchRef.current = {};
      if (prefSaveTimerRef.current) {
        clearTimeout(prefSaveTimerRef.current);
        prefSaveTimerRef.current = null;
      }
      try {
        void fetch("/api/auth/me", {
          method: "PATCH",
          credentials: "same-origin",
          keepalive: true,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      } catch {
        // best-effort keepalive flush
      }
    };
    window.addEventListener("pagehide", flushOnLeave);
    window.addEventListener("beforeunload", flushOnLeave);
    return () => {
      window.removeEventListener("pagehide", flushOnLeave);
      window.removeEventListener("beforeunload", flushOnLeave);
    };
  }, []);

  const handleUpdateProfile = useCallback(
    async (payload: Record<string, unknown>, immediate = true, silent = false) => {
      profileEpoch.current++;
      profileReadVersion.current++;
      // 0ms Optimistic UI update (skipped for silent background cursor saves to avoid full-app re-render)
      if (!silent) {
        setUser((prev) => {
          if (!prev) return prev;
          const nextPrefs = payload.preferences
            ? {
                ...prev.preferences,
                ...(payload.preferences as Record<string, unknown>),
              }
            : prev.preferences;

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
      }

      if (pendingPatchRef.current.expectedAccount !== currentUserId) pendingPatchRef.current = {};
      // Merge into pending payload so rapid clicks (e.g. volume slider) batch cleanly
      const prevPendingPrefs =
        (pendingPatchRef.current.preferences as Record<string, unknown>) || {};
      pendingPatchRef.current = {
        ...pendingPatchRef.current,
        ...payload,
        expectedAccount: currentUserId,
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
          void flushProfilePatch().catch(() => notify("Lỗi đồng bộ thiết lập. Vui lòng thử lại."));
        }, 250);
      }
    },
    [flushProfilePatch, currentUserId, notify]
  );

  const handleUpdatePreferences = useCallback(
    async (partial: Record<string, unknown>, immediate = false, silent = false) => {
      if (partial.gpaProfile) {
        const profile = partial.gpaProfile as UitGpaProfile;
        profileWrites.current++;
        profileReadVersion.current++;
        try {
          const response = await fetch("/api/auth/me", {
            method: "PATCH", credentials: "same-origin", cache: "no-store",
            headers: { "Content-Type": "application/json" },
            signal: AbortSignal.timeout(15000),
            body: JSON.stringify({
              expectedAccount: currentUserId, baseRevision: partial.baseRevision,
              preferences: { gpaProfile: profile },
            }),
          });
          const ack = await response.json();
          if (!response.ok || !ack.ok || ack.revision !== profile.revision) {
            throw new Error(ack.error || "Chưa nhận được xác nhận lưu bảng điểm.");
          }
          setUser(prev => !prev || prev.id !== currentUserId ? prev : {
            ...prev, preferences: { ...prev.preferences, gpaProfile: profile },
          });
          notifyOtherTabsSync();
        } finally {
          profileWrites.current--;
          profileReadVersion.current++;
        }
        return;
      }
      await handleUpdateProfile({ preferences: partial }, immediate, silent);
    },
    [handleUpdateProfile, currentUserId, notifyOtherTabsSync]
  );

  async function handleSelectTheme(next: ThemeId) {
    setThemePickerOpen(false);
    if (user && next !== user.preferences.theme) {
      notify("Đang lưu cảnh sắc " + THEME_LABELS[next] + "…");
      await handleUpdatePreferences({ theme: next }, true);
    }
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
    if (prefSaveTimerRef.current) clearTimeout(prefSaveTimerRef.current);
    await flushProfilePatch();
    await saveQueue.current;
    await fetch("/api/auth/logout", { method: "POST" });
    sessionEpoch.current++;profileEpoch.current++;setUser(null);setActiveSession(null);setTasks([]);setRecentSessions([]);setWorld(null);setBreakthroughModalOpen(false);setZenFocusMode(false);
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

  const lastBell=React.useRef("");
  useEffect(()=>{
    if(!activeSession || activeSession.pausedAt || activeSession.id.startsWith("temp_"))return;
    const due=Date.parse(activeSession.startedAt)+activeSession.plannedMinutes*60000;
    let timeout:ReturnType<typeof setTimeout>;
    const check=()=>{
      clearTimeout(timeout);
      const left=due-Date.now();
      if(left<=0) pipCompleteHandlerRef.current();
      timeout=setTimeout(check,left>0?left:3000);
    };
    timeout=setTimeout(check,Math.max(0,due-Date.now()));
    document.addEventListener("visibilitychange",check);
    window.addEventListener("pageshow",check);
    return ()=>{clearTimeout(timeout);document.removeEventListener("visibilitychange",check);window.removeEventListener("pageshow",check)};
  },[activeSession]);

    async function handleMiniQuickStart() {
      if (miniActionBusyRef.current || activeSessionRef.current || !user) return;
      sessionEpoch.current++;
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
        audioEngine.playBell("start");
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
          signal: AbortSignal.timeout(15000),
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode: "FOCUS", plannedMinutes: mins,...sessionMeta(user!.id) }),
        });
        const data = await res.json();

        if (res.ok && data.session) {
          const persisted = data.session;
          if (activeSessionRef.current?.id === tempId) {
            activeSessionRef.current = persisted;
            setActiveSession(persisted);
          }
          void fetchWorld();
          notifyOtherTabsSync();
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
        notify("Chưa xác nhận được phiên mới. Đang đồng bộ lại.");
        queueMicrotask(() => void syncAllAndWorld());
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
        sessionEpoch.current++;
      }
    }

    async function handleMiniQuickStop() {
      const sess = activeSessionRef.current;
      if (!sess || sess.pausedAt || miniActionBusyRef.current || sess.id.startsWith("temp_") || pipCompletingRef.current) return;
      miniActionBusyRef.current = true;
      sessionEpoch.current++;
      try {
        const res = await fetch(`/api/sessions/${sess.id}/cancel`, {method:"POST", signal:AbortSignal.timeout(15000)});
        if (!res.ok) throw new Error();
        activeSessionRef.current = null;
        setActiveSession(null);
        notify("Đã dừng phiên từ đồng hồ thu nhỏ.");
      } catch {
        notify("Chưa xác nhận được việc dừng phiên. Đang đồng bộ lại.");
      } finally {
        miniActionBusyRef.current = false;
        sessionEpoch.current++;
        void syncAllAndWorld();
      }
    }

    async function handleQuickStartBreak() {
      if (miniActionBusyRef.current || activeSessionRef.current || !user) return;
      sessionEpoch.current++;
      miniActionBusyRef.current = true;
      const nowMs = Date.now();
      const mins = user.preferences.shortBreakMinutes || 5;
      const totalSec = mins * 60;
      const tempId = `temp_brk_${nowMs}`;

      pipTimer.syncSession({
        isRunning: true,
        startedAtMs: nowMs,
        totalSec,
        realmName: user.realm.fullName,
        daoHieu: user.daoHieu,
        theme: user.preferences.theme,
      });

      if (user.preferences.soundEnabled) {
        audioEngine.playBell("start");
      }

      const optimisticSession: FocusSessionItem = {
        id: tempId,
        mode: "SHORT_BREAK",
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
      setTab("altar");

      try {
        const res = await fetch("/api/sessions/start", {
          signal: AbortSignal.timeout(15000),
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode: "SHORT_BREAK", plannedMinutes: mins, ...sessionMeta(user.id) }),
        });
        const data = await res.json();
        if (res.ok && data.session) {
          if (activeSessionRef.current?.id === tempId) {
            activeSessionRef.current = data.session;
            setActiveSession(data.session);
          }
          void fetchWorld();
          notifyOtherTabsSync();
        } else if (activeSessionRef.current?.id === tempId) {
          activeSessionRef.current = null;
          setActiveSession(null);
          notify(data?.error || "Không thể bắt đầu phiên điều tức.");
        }
      } catch {
        notify("Chưa xác nhận được phiên điều tức. Đang đồng bộ lại.");
        queueMicrotask(() => void syncAllAndWorld());
        if (activeSessionRef.current?.id === tempId) {
          activeSessionRef.current = null;
          setActiveSession(null);
        }
      } finally {
        miniActionBusyRef.current = false;
        sessionEpoch.current++;
      }
    }

    async function handleCompleteFromPip() {
      const sess = activeSessionRef.current;
      if (!sess || sess.pausedAt || miniActionBusyRef.current || sess.id.startsWith("temp_") || pipCompletingRef.current === sess.id) {
        return;
      }
      const due = Date.parse(sess.startedAt) + sess.plannedMinutes * 60000;
      if (Date.now() + 80 < due) return;
      pipCompletingRef.current = sess.id;
      sessionEpoch.current++;

      // 0ms instant visual & audio completion — never stall at 00:00 waiting for network
      activeSessionRef.current = null;
      setActiveSession(null);
      if (lastBell.current !== sess.id) {
        lastBell.current = sess.id;
        try {
          audioEngine.stopAmbient();
          if (user?.preferences.soundEnabled) audioEngine.playBell("complete");
          if (typeof Notification !== "undefined" && Notification.permission === "granted")
            new Notification("Tĩnh Tâm Tiên Lộ", { body: "Đã hết giờ tu luyện." });
        } catch {}
      }
      if (sess.mode === "FOCUS") {
        window.dispatchEvent(new CustomEvent("session16", {
          detail: {
            mode: "FOCUS",
            owner: user?.id,
            session: sess,
            expEarned: null,
            stonesEarned: null,
            optimistic: true,
          },
        }));
      }

      try {
        const res = await fetch("/api/sessions/" + sess.id + "/complete", {
          method: "POST",
          signal: AbortSignal.timeout(12000),
        });
        const data = await res.json();
        if (res.ok || res.status === 409 || res.status === 404) {
          sessionEpoch.current++;
          if (res.ok) {
            window.dispatchEvent(new CustomEvent("session16", {
              detail: { ...data, owner: user?.id, session: sess, optimistic: false },
            }));
            notify(
              data.mode === "FOCUS"
                ? `Xuất quan viên mãn! +${data.expEarned} Linh Khí, +${data.stonesEarned} Linh Thạch, +${data.contributionEarned} Cống Hiến.`
                : "Điều tức hoàn tất!"
            );
          }
          void syncAllAndWorld();
        } else {
          notify(data.error || "Đang thử ghi nhận lại phiên.");
        }
      } catch {
        notify("Chưa nhận được kết quả. Đang đồng bộ lại…");
        void syncAllAndWorld();
      } finally {
        pipCompletingRef.current = null;
      }
    }

  React.useLayoutEffect(()=>{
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

  });

  useEffect(() => {
    const onStartBreak = () => {
      void handleQuickStartBreak();
    };
    window.addEventListener("start-break16", onStartBreak);
    return () => window.removeEventListener("start-break16", onStartBreak);
  });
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
      if(activeSessionRef.current?.pausedAt){setMiniTimerOpen(true);return;}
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


  function updateQuote(nextQuote:WorldSyncData["dailyQuote"]){
   setWorld(prev=>prev?{...prev,dailyQuote:nextQuote}:prev)
   void fetchWorld();notifyOtherTabsSync()
  }
  const pageContent = !gateReady ? null : !user && (loadingAccount || loadFailed) ? (
    <section className="surface" role="status">
      {loadingAccount ? "Đang tải tài khoản…" : <>
        Không thể tải tài khoản. Dữ liệu đã lưu được giữ nguyên.
        <button type="button" onClick={() => void fetchAll(true)}>Thử lại</button>
      </>}
    </section>
  ) : !user ? (
    <AuthGate
      onAuthenticated={async (initialPayload, greeting = false) => {
        if (greeting) startWelcomeAudioAndSubtitles();
        if (initialPayload?.user) {
          setUser(initialPayload.user);
          setActiveSession(initialPayload.activeSession || null);
          setRecentSessions(initialPayload.recentSessions || []);
          {
            fetch("/api/tasks", { credentials: "same-origin", cache: "no-store" })
              .then((r) => (r.ok ? r.json() : null))
              .then((tData) => {
                if (tData?.tasks) setTasks(tData.tasks);
              })
              .catch(() => {});
          }

          return;
        }
        await syncAllAndWorld();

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
      <div data-land={tab} className={`app-shell ${zenFocusMode ? "zen-focus-mode" : ""}`}>
        <div className="xianxia-backdrop" aria-hidden="true">
          <div className="xianxia-bg-scene" />
          <div className="xianxia-bg-veil" />
          <div className="xianxia-bg-mist xianxia-bg-mist-1" />
          <div className="xianxia-bg-mist xianxia-bg-mist-2" />
          <div className="xianxia-bg-qi">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
              <span key={`qi-${n}`} className={`xianxia-qi-mote xianxia-qi-mote-${n}`} />
            ))}
          </div>
        </div>

                    {themePickerOpen && (
                      <dialog ref={el=>{if(el && !el.open) el.showModal()}} onCancel={()=>setThemePickerOpen(false)} onClick={e=>{if(e.target===e.currentTarget)setThemePickerOpen(false)}} className="theme-popover-menu" aria-label="Chọn giao diện">
                        <div className="theme-popover-head">
                          <span>Chọn cảnh sắc</span><button type="button" aria-label="Đóng" onClick={()=>setThemePickerOpen(false)}>×</button>
                        </div>
                        <div className="theme-popover-list">
                          {THEMES.map((opt) => {
                            const active = user.preferences.theme === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                
                                aria-pressed={active}
                                className={`theme-popover-item ${active ? "is-active" : ""}`}
                                onPointerEnter={() => { const image = new Image(); image.src = opt.background; }}
                                onFocus={() => { const image = new Image(); image.src = opt.background; }}
                                onClick={() => handleSelectTheme(opt.id)}
                              >
                                <span
                                  className="theme-swatch-badge"
                                  style={{
                                    background: `linear-gradient(135deg, ${opt.swatches[0]} 52%, ${opt.swatches[2]} 52%)`,
                                  }}
                                  aria-hidden="true"
                                />
                                <span className="theme-popover-copy">
                                  <strong>{opt.name}</strong>
                                  <span>{opt.desc}</span>
                                </span>
                                {active && (
                                  <Check size={15} className="theme-popover-check" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </dialog>
                    )}
        {/* Zen Mode Floating Exit Pill */}
        {zenFocusMode && (
          <div className="zen-exit-bar">
            <span className="zen-exit-hint">Chế Độ Tĩnh Tâm</span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setZenFocusMode(false)}
              id="btn-exit-zen-mode"
            >
              <Minimize2 size={14} />
              Thoát Tĩnh Tâm (Esc)
            </button>
          </div>
        )}

        {!zenFocusMode && (
          <header className="hero-backdrop">
            <div className="hero-bg-overlay" />

            <div className="top-bar-sticky">
              <div className="top-bar">
                <div className="brand-block">
                  <div className="seal-mark">靜</div>
                  <div>
                    <div className="brand-title font-serif">Tĩnh Tâm Tiên Lộ</div>
                    <div className="brand-sub">Vạn Giới Tiên Đồ · V16</div>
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
                    className={`nav-tab ${tab === "academy" ? "active" : ""}`}
                    onClick={() => setTab("academy")}
                    id="nav-tab-academy"
                  >
                    <GraduationCap size={15} />
                    Thiên Cơ
                  </button>
                  <button
                    type="button"
                    className={`nav-tab ${tab === "world" ? "active" : ""}`}
                    onClick={() => setTab("world")}
                    id="nav-tab-world"
                  >
                    <Compass size={15} />
                    Tông Môn
                  </button>
                  <button
                    type="button"
                    className={`nav-tab ${tab === "codex" ? "active" : ""}`}
                    onClick={() => setTab("codex")}
                    id="nav-tab-codex"
                  >
                    <BookOpen size={15} />
                    Tiên Lộ
                  </button>
                  <button
                    type="button"
                    className={`nav-tab ${tab === "settings" ? "active" : ""}`}
                    onClick={() => setTab("settings")}
                    id="nav-tab-settings"
                  >
                    <Sliders size={15} />
                    Động Phủ
                  </button>
                  {user.isThienDao && (
                    <button
                      type="button"
                      className={`nav-tab nav-tab-thiendao ${tab === "thiendao" ? "active" : ""}`}
                      onClick={() => setTab("thiendao")}
                      id="nav-tab-thiendao"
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
                    <span className="pill-btn-label">
                      {isFloatingOpen ? "Đóng Thu Nhỏ" : "Thu nhỏ"}
                    </span>
                  </button>

                  <div className="theme-picker-anchor">
                    <button
                      type="button"
                      className={`theme-quick-btn ${themePickerOpen ? "is-open" : ""}`}
                      onClick={() => setThemePickerOpen((o) => !o)}
                      id="btn-quick-theme"
                      aria-expanded={themePickerOpen}
                      aria-haspopup="dialog"
                      title="Chọn cảnh giới giao diện"
                    >
                      <Palette size={14} />
                      <span className="pill-btn-label">
                        {THEME_LABELS[user.preferences.theme] || "Giao diện"}
                      </span>
                    </button>

                  </div>

                  <button
                    type="button"
                    className="theme-quick-btn"
                    onClick={handleLogout}
                    id="btn-logout"
                    title="Đăng xuất"
                  >
                    <LogOut size={14} />
                    <span className="pill-btn-label">Thoát</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="status-ribbon">
              <div className="status-command-card">
                <div className="cultivator-heading">
                  <div className="row-wrap" style={{ gap: 12 }}>
                    {user.isThienDao ? (
                      <div className="td-title-stage">
                        <span className="td-title-orbit-ring" aria-hidden="true" />
                        <span className="td-title-aura" aria-hidden="true" />
                        <span className="td-title-cloud td-title-cloud-1" aria-hidden="true" />
                        <span className="td-title-cloud td-title-cloud-2" aria-hidden="true" />
                        <ThienDaoAuraCanvas mode="title" />
                        {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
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

                  <div className="cultivator-stat-chips">
                    <span className="stat-chip stat-chip-realm">
                      <Sparkles size={13} />
                      <strong>{user.realm.fullName}</strong>
                      <span className="stat-chip-muted">{user.realm.tier}</span>
                    </span>
                    <span className="stat-chip">
                      <Shield size={13} />
                      <span>{user.sect?.name || "Tán Tu"}</span>
                    </span>
                    <span className="stat-chip stat-chip-stones">
                      <Gem size={13} />
                      <strong className="font-mono">
                        {user.spiritStones.toLocaleString("vi-VN")}
                      </strong>
                      <span className="stat-chip-muted">Linh Thạch</span>
                    </span>
                    <span className="stat-chip stat-chip-streak">
                      <Flame size={13} />
                      <strong className="font-mono">{user.streakDays}</strong>
                      <span className="stat-chip-muted">ngày chuỗi</span>
                    </span>
                  </div>
                </div>

                <div className={`exp-ribbon-box ${user.canBreakthrough ? "is-ready" : ""}`}>
                  <div className="exp-ribbon-top">
                    <span className="exp-ribbon-target">
                      <span className="exp-ribbon-sigil" aria-hidden="true" />
                      <span>
                        {user.realmLevel <= 0
                          ? `Phàm Nhân: ${user.preferences.mortalMinutesDone || 0}/30 phút`
                          : user.nextRealm
                          ? `Tiến tới ${user.nextRealm.fullName}`
                          : "Đã Phi Thăng Tiên Giới"}
                      </span>
                    </span>
                    <span className="exp-ribbon-pct font-mono">{progressPct}%</span>
                  </div>
                  <div className="exp-ribbon-bar-row">
                    <div className="progress-track progress-track-meridian" style={{ flex: 1 }}>
                      <div className="meridian-ticks" aria-hidden="true">
                        <span style={{ left: "25%" }} />
                        <span style={{ left: "50%" }} />
                        <span style={{ left: "75%" }} />
                      </div>
                      <div
                        className={`progress-fill ${progressPct > 0 ? "has-qi" : ""} ${user.canBreakthrough ? "ready" : ""}`}
                        style={{ width: `${progressPct}%` }}
                      >
                        <span className="progress-fill-flow" aria-hidden="true" />
                        <span className="progress-fill-orb" aria-hidden="true" />
                      </div>
                    </div>
                    {user.nextRealm && (
                      <button
                        type="button"
                        className={`btn btn-sm exp-breakthrough-btn ${
                          user.canBreakthrough ? "btn-gold btn-breakthrough-pulse" : "btn-secondary"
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
                  <div className="exp-ribbon-footer">
                    <span className="exp-ribbon-rem">
                      {!user.nextRealm
                        ? "✦ Đỉnh phong Tiên Giới"
                        : user.canBreakthrough
                        ? "✦ Đủ Linh Khí · Sẵn sàng Độ Kiếp"
                        : `Còn ${Math.max(0, nextReq - user.currentExp).toLocaleString("vi-VN")} Linh Khí`}
                    </span>
                    <div className="exp-ribbon-numbers font-mono">
                      <strong className="exp-ribbon-cur">{user.currentExp.toLocaleString("vi-VN")}</strong>
                      <span className="exp-ribbon-sep">/</span>
                      <span className="exp-ribbon-req">{nextReq.toLocaleString("vi-VN")}</span>
                      <span className="exp-ribbon-unit">Linh Khí</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </header>
        )}

        <ExpandedVisuals
          key={user.id}
          user={user}
          session={activeSession}
          onUpdatePreferences={handleUpdatePreferences}
          onPreview={(major,outcome)=>{setBreakthroughPreviewRealmMajor(major);setBreakthroughPreviewOutcome(outcome);setBreakthroughModalOpen(true)}}
          onOpenThienCo={() => setTab(tab === "academy" ? "altar" : "academy")}
          thienCoActive={tab === "academy"}
        />
        <main className="main-content">
          <div key={tab} className="tab-stage-panel">
            {tab !== "altar" && <div className="jade-scroll"><span aria-hidden="true">道</span><div><strong>{{academy:"Thiên Cơ Các — UIT GPA & AI Quân Sư",world:"Vân Hải Tông Môn",codex:"Cửu Thiên Tiên Lộ",settings:"Thanh Tĩnh Động Phủ",thiendao:"Thiên Đạo Điện"}[tab]}</strong><p>{{academy:"Mô phỏng GPA theo tỷ trọng từng môn, tối ưu mục tiêu, lập lịch tự học và vấn đạo cùng Quân Sư.",world:"Một người ngộ đạo, vạn hữu đồng hành.",codex:"Qua từng tầng mây, khắc tên mình giữa tinh hà.",settings:"Chỉnh âm, chọn cảnh, dưỡng một niệm an nhiên.",thiendao:"Giữ cân bằng giữa các cõi."}[tab]}</p></div></div>}
            {tab === "academy" && (
              <AcademyHall key={user.id}
                user={user}
                onUpdatePreferences={handleUpdatePreferences}
                onNotify={notify}
                onStartPomodoro={(subjectCode, plannedMinutes, goalText) => {
                  try {
                    const key = `v16.${user.id}`;
                    const cur = JSON.parse(localStorage.getItem(key) || "{}");
                    localStorage.setItem(key, JSON.stringify({ ...cur, subject: subjectCode }));
                  } catch {
                    // ignore
                  }
                  void handleUpdatePreferences({ defaultFocusMinutes: plannedMinutes });
                  setTab("altar");
                  notify(
                    `Đã chọn môn ${subjectCode} (${plannedMinutes} phút)${goalText ? ` · ${goalText}` : ""}. Bấm Bắt đầu Bế Quan để tu luyện!`
                  );
                }}
              />
            )}
            {tab === "altar" && (
              <PomodoroAltar
                user={user}
                activeSession={activeSession}
                setActiveSession={setActiveSession}
                sessionLocked={()=>miniActionBusyRef.current} markSession={locked=>{miniActionBusyRef.current=locked;sessionEpoch.current++}}
                tasks={tasks}
                setTasks={setTasks}
                activeBots={world?.activeBots || EMPTY_BOTS}
                cultivatorLeaderboard={world?.cultivatorLeaderboard || EMPTY_LEADERS}
                dailyQuote={world?.dailyQuote ?? null}
                onDailyQuoteUpdated={updateQuote}
                onRefreshAll={syncAllAndWorld}
                onRefreshWorld={fetchWorld}
                onNotify={notify}
                onUpdatePreferences={handleUpdatePreferences}
                onCalendarSaved={(examDeadlines, enrolledCoursesText) => {
                  profileReadVersion.current++;
                  setUser(prev => !prev || prev.id !== user.id ? prev : {
                    ...prev,
                    preferences: {
                      ...prev.preferences, examDeadlines,
                      enrolledCoursesText: enrolledCoursesText ?? prev.preferences.enrolledCoursesText,
                    },
                  });
                  notifyOtherTabsSync();
                }}
                onOpenMiniTimer={handleToggleFloatingTimer}
                isMiniOpen={isFloatingOpen}

                zenMode={zenFocusMode}
                onToggleZenMode={() => setZenFocusMode((z) => !z)}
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
                onRefreshAll={syncAllAndWorld}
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
              <DongPhuSettings key={JSON.stringify([user.id,user.daoHieu,user.spiritRoot,user.nascentForm,user.preferences.defaultFocusMinutes,user.preferences.shortBreakMinutes,user.preferences.longBreakMinutes,user.preferences.strictMode,user.preferences.driveWebhookUrl,user.preferences.autoDriveBackup])}
                user={user}
                recentSessions={recentSessions}
                onRefreshAll={syncAllAndWorld}
                onUpdateProfile={handleUpdateProfile}
                onNotify={notify}
              />
            )}

            {tab === "thiendao" && user.isThienDao && (
              <ThienDaoPanel key={JSON.stringify([user.id,user.realmLevel,user.preferences.cancelCount,user.preferences.mortalMinutesDone,user.streakDays,world?.dailyQuote?.message])}
                user={user}
                dailyQuote={world?.dailyQuote ?? null}
                onDailyQuoteUpdated={(nextQuote) => {
                  setWorld((prev) => (prev ? { ...prev, dailyQuote: nextQuote } : prev));
                  void fetchWorld();
                  notifyOtherTabsSync();
                }}
                onRefreshWorld={fetchWorld}
                onRefreshAll={syncAllAndWorld}
                onNotify={notify}
                onReplayGate={replayImmortalGate}
                onReplayWelcomeAudio={startWelcomeAudioAndSubtitles}
                onPreviewBreakthrough={(outcome, realmMajor) => {
                  setBreakthroughPreviewOutcome(outcome);
                  setBreakthroughPreviewRealmMajor(realmMajor ?? null);
                  setBreakthroughModalOpen(true);
                }}
                onOpenRealBreakthrough={() => {
                  setBreakthroughPreviewOutcome(null);
                  setBreakthroughPreviewRealmMajor(null);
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
                onPreviewTruyenAm={(message, config) => {
                  setTruyenAmBanner({ key: `preview-ta-${Date.now()}`, message, config });
                  try {
                    audioEngine.playTruyenAmChime();
                  } catch {
                    // ignore audio errors
                  }
                }}
              />
            )}
          </div>
        </main>

        {!zenFocusMode && (
          <footer className="app-thien-dao-footer font-serif">
            ✦ Thế giới được vận hành bởi Thiên Đạo mang tên Lewis ✦
          </footer>
        )}

        {!zenFocusMode && tab !== "academy" && (
          <div className="advisor-floating-wrap" id="advisor-floating-wrap">
            {advisorDockOpen && (
              <aside className="advisor-floating-drawer" aria-label="Thiên Đạo Quân Sư">
                <div className="advisor-floating-topbar">
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      setAdvisorDockOpen(false);
                      setTab("academy");
                    }}
                  >
                    <GraduationCap size={13} />
                    Mở Thiên Cơ Các
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm icon-only-btn"
                    onClick={() => setAdvisorDockOpen(false)}
                    aria-label="Đóng khung chat Quân Sư"
                  >
                    <X size={14} />
                  </button>
                </div>
                <AiAdvisorChat
                  userId={user.id}
                  courses={user.preferences.gpaProfile?.courses ?? []}
                  targetGpa4={user.preferences.gpaProfile?.targetGpa4 ?? 3.6}
                  scope={user.preferences.gpaProfile?.scope ?? "dtbc"}
                  compact
                  onApplyPlan={(proposals, title) => {
                    void (async () => {
                      const existing = user.preferences.gpaProfile?.courses ?? [];
                      const { verifyAiProposedPlan } = await import("@/lib/uitGpaEngine");
                      const check = verifyAiProposedPlan({ courses: existing, scope: user.preferences.gpaProfile?.scope, proposed: proposals });
                      if (check.validProposals.length !== proposals.length || check.verifiedRawGpa4 == null ||
                        check.verifiedRawGpa4 < (user.preferences.gpaProfile?.targetGpa4 ?? 3.6)) return notify("Hãy tính lại phương án trong Thiên Cơ Các.");
                      if (!window.confirm("Lưu điểm mục tiêu cho " + proposals.length + " môn?")) return;
                      const byId = new Map(check.validProposals.map((p) => [p.courseId, p]));
                      const nextCourses = existing.map((c) => {
                        const prop = byId.get(c.id);
                        if (!prop || c.locked || c.status === "official") return c;
                        return {
                          ...c,
                          targetScore10: Math.round(Math.min(10, Math.max(0, prop.targetScore10)) * 10) / 10,
                        };
                      });
                      await handleUpdatePreferences({
                        baseRevision: revisionOf(user.preferences.gpaProfile),
                        gpaProfile: {
                          ...user.preferences.gpaProfile,
                          revision: crypto.randomUUID(),
                          targetGpa4: user.preferences.gpaProfile?.targetGpa4 ?? 3.6,
                          activeSemester: user.preferences.gpaProfile?.activeSemester ?? "HK hiện tại",
                          courses: nextCourses,
                          updatedAt: new Date().toISOString(),
                        },
                      }).then(() => notify(`Đã lưu mục tiêu "${title}"!`), () => notify("Chưa lưu được mục tiêu. Hãy kiểm tra bảng điểm."));
                    })();
                  }}
                  initialHistory={user.preferences.advisorChatHistory}
                  onSaveHistory={(hist) => {
                    void handleUpdatePreferences({ advisorChatHistory: hist });
                  }}
                />
              </aside>
            )}
            <button
              type="button"
              className="advisor-fab-btn"
              onClick={() => setAdvisorDockOpen((v) => !v)}
              aria-expanded={advisorDockOpen}
              id="btn-floating-advisor"
              title="Mở / thu gọn Thiên Đạo Quân Sư AI"
            >
              {advisorDockOpen ? <X size={16} /> : <Bot size={16} />}
              <span>Quân Sư</span>
            </button>
          </div>
        )}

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
            <div className="top-translation-seal" aria-hidden="true">道</div>
            <div key={welcomeLineIdx} className="top-translation-body">
              <div className="top-translation-kicker">✦ TIÊN ÂM CHÀO ĐẠO HỮU ✦</div>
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
              {welcomeAudioBlocked && (
                <button
                  type="button"
                  className="btn btn-gold btn-sm"
                  style={{ padding: "5px 10px" }}
                  onClick={() => startWelcomeAudioAndSubtitles()}
                  id="btn-popup-play-audio"
                  title="Phát âm thanh chào mừng"
                >
                  Nghe
                </button>
              )}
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
                  setWelcomeAudioBlocked(false);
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
            previewOutcome={user.isThienDao ? breakthroughPreviewOutcome : null}
            previewRealmMajor={user.isThienDao ? breakthroughPreviewRealmMajor : null}
            onClose={() => {
              setBreakthroughModalOpen(false);
              setBreakthroughPreviewOutcome(null);
              setBreakthroughPreviewRealmMajor(null);
            }}
            onCompleted={syncAllAndWorld}
            onNotify={notify}
          />
        )}

        {toast && (
          <div key={toast.id} className="toast-bar" role="status" aria-live="polite">
            <Sparkles size={16} />
            <span>{toast.msg}</span>
          </div>
        )}

        {joinPopup &&
          (joinPopup.isThienDao ? (
            <div
              key={joinPopup.key}
              className="td-epic-stage"
              role="status"
              aria-live="polite"
            >
              <div className="td-epic-anchor">
                <ThienDaoAuraCanvas mode="popup" />
                <div className="join-toast-popup thien-dao-epic">
                  <span className="td-shimmer" aria-hidden="true" />

                  {[1, 2].map((n) => (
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
                    </svg>
                  ))}

                  {[1, 2, 3].map((n) => (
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

                  <div className="td-emblem" aria-hidden="true">
                    <Crown size={20} />
                  </div>
                  <div className="join-toast-text td-epic-text">
                    <span className="td-epic-kicker">✦ THIÊN ĐẠO GIÁNG THẾ ✦</span>
                    <span className="td-epic-headline">{joinPopup.message}</span>
                    <span className="long-an">ĐẾ LONG • LEWIS ✦  LIMITED EDITION</span>
                  </div>
                  <button
                    type="button"
                    className="join-toast-close td-epic-close"
                    onClick={() => setJoinPopup(null)}
                    aria-label="Đóng thông báo"
                  >
                    <X size={13} />
                  </button>
                  <div className="td-fuse-track" aria-hidden="true">
                    <div className="td-fuse-bar" />
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div
              key={joinPopup.key}
              className="join-toast-popup"
              role="status"
              aria-live="polite"
            >
              <span className="join-toast-dot" />
              <div className="join-toast-text">{joinPopup.message}</div>
              <button
                type="button"
                className="join-toast-close"
                onClick={() => setJoinPopup(null)}
                aria-label="Đóng thông báo"
              >
                <X size={13} />
              </button>
            </div>
          ))}

        {truyenAmBanner && (
          <div
            key={truyenAmBanner.key}
            className="td-doc-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label={truyenAmBanner.config.title || "Thiên Đạo Truyền Âm"}
            onClick={() => setTruyenAmBanner(null)}
          >
            <div
              className={`td-doc-box td-box-${truyenAmBanner.config.style}`}
              style={
                truyenAmBanner.config.durationSec > 0
                  ? ({
                      "--ta-dur": `${truyenAmBanner.config.durationSec}s`,
                    } as React.CSSProperties)
                  : undefined
              }
              onClick={(e) => e.stopPropagation()}
            >
              <span className="td-doc-corner td-doc-corner-tl" aria-hidden="true" />
              <span className="td-doc-corner td-doc-corner-tr" aria-hidden="true" />
              <span className="td-doc-corner td-doc-corner-bl" aria-hidden="true" />
              <span className="td-doc-corner td-doc-corner-br" aria-hidden="true" />

              <header className="td-doc-header">
                <div className="td-doc-seal font-serif" aria-hidden="true">
                  {truyenAmBanner.config.seal || "勅"}
                </div>
                <div className="td-doc-heading">
                  <div className="td-doc-kicker">✦ VĂN BẢN THIÊN ĐẠO BAN XUỐNG ✦</div>
                  <h3 className="td-doc-title font-serif">
                    {truyenAmBanner.config.title || "THIÊN ĐẠO TRUYỀN ÂM"}
                  </h3>
                </div>
                <button
                  type="button"
                  className="td-doc-close-icon"
                  onClick={() => setTruyenAmBanner(null)}
                  aria-label="Đóng văn bản"
                >
                  <X size={16} />
                </button>
              </header>

              <div
                className={`td-doc-content font-serif ${
                  truyenAmBanner.config.align === "center" ? "is-center" : "is-left"
                }`}
              >
                {truyenAmBanner.message}
              </div>

              <footer className="td-doc-footer">
                <span className="td-doc-sign">
                  — Thiên Đạo Lewis
                  {truyenAmBanner.config.durationSec > 0
                    ? ` · Tự đóng sau ${truyenAmBanner.config.durationSec}s`
                    : ""}
                </span>
                <button
                  type="button"
                  className="td-doc-ack-btn"
                  onClick={() => setTruyenAmBanner(null)}
                >
                  Đã lĩnh hội · Đóng
                </button>
              </footer>

              {truyenAmBanner.config.durationSec > 0 && (
                <div className="td-ta-progress-track" aria-hidden="true">
                  <div className="td-ta-progress-bar" />
                </div>
              )}
            </div>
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
        onPlaying={()=>{setWelcomeAudioBlocked(false);setShowWelcomeBanner(true)}}
        onEnded={()=>{setWelcomeAudioBlocked(false);setShowWelcomeBanner(false)}}
        preload="metadata"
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
