"use client";

import React, { useCallback, useEffect, useState } from "react";
import type {
  FocusSessionItem,
  TaskItem,
  UserProfile,
  WorldSyncData,
} from "@/lib/types";
import { AuthGate } from "./AuthGate";
import { PomodoroAltar } from "./PomodoroAltar";
import { WorldPlaza } from "./WorldPlaza";
import { CultivationCodex } from "./CultivationCodex";
import { DongPhuSettings } from "./DongPhuSettings";
import { BreakthroughModal } from "./BreakthroughModal";
import { ThienDaoPanel } from "./ThienDaoPanel";
import { audioEngine, DAOHUU_SUBTITLES, DEFAULT_TRACKS } from "@/lib/audio";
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

export function TuTienApp() {
  const [booting, setBooting] = useState(true);
  const [gateReady, setGateReady] = useState(false);
  const [gateClosing, setGateClosing] = useState(false);
  const [bootProgress, setBootProgress] = useState(18);
  const [miniTimerOpen, setMiniTimerOpen] = useState(false);
  const [pipOpen, setPipOpen] = useState(false);
  const pipToggleHandlerRef = React.useRef<() => void>(() => {});
  const [miniRemainingSec, setMiniRemainingSec] = useState(25 * 60);
  const [showWelcomeBanner, setShowWelcomeBanner] = useState(false);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [activeSession, setActiveSession] = useState<FocusSessionItem | null>(null);
  const [recentSessions, setRecentSessions] = useState<FocusSessionItem[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [world, setWorld] = useState<WorldSyncData | null>(null);
  const [tab, setTab] = useState<ActiveTab>("altar");
  const [toast, setToast] = useState<string | null>(null);
  const [joinPopup, setJoinPopup] = useState<{ key: string; daoHieu: string } | null>(null);

  // Live ticker for both the in-page Mini Timer & Always-On-Top Picture-in-Picture window
  useEffect(() => {
    const syncPip = (remSec: number) => {
      if (!user || !pipTimer.isOpen()) return;
      const running = Boolean(activeSession && activeSession.status === "IN_PROGRESS");
      const total =
        (running
          ? activeSession!.plannedMinutes
          : user.preferences.defaultFocusMinutes || 25) * 60;
      const pct =
        total > 0 ? Math.min(100, Math.round(((total - remSec) / total) * 100)) : 0;
      pipTimer.update({
        mm: String(Math.floor(remSec / 60)).padStart(2, "0"),
        ss: String(remSec % 60).padStart(2, "0"),
        pct,
        isRunning: running,
        realmName: user.realm.fullName,
        daoHieu: user.daoHieu,
        theme: user.preferences.theme,
      });
    };

    if (!activeSession || activeSession.status !== "IN_PROGRESS") {
      const defSec = (user?.preferences.defaultFocusMinutes || 25) * 60;
      setMiniRemainingSec(defSec);
      syncPip(defSec);
      return;
    }
    const updateMini = () => {
      const startMs = new Date(activeSession.startedAt).getTime();
      const totalSec = activeSession.plannedMinutes * 60;
      const elapsed = Math.floor((Date.now() - startMs) / 1000);
      const rem = Math.max(0, totalSec - elapsed);
      setMiniRemainingSec(rem);
      syncPip(rem);
    };
    updateMini();
    const id = setInterval(updateMini, 1000);
    return () => clearInterval(id);
  }, [activeSession, user]);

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

  const fetchWorld = useCallback(async () => {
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
        const meRes = await fetch("/api/auth/me", {
          credentials: "same-origin",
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

        // Fire tasks & world sync in background so the Immortal Gate opens immediately!
        void Promise.all([
          fetch("/api/tasks", { credentials: "same-origin" })
            .then((r) => (r.ok ? r.json() : null))
            .then((tData) => {
              if (tData?.tasks) setTasks(tData.tasks);
            })
            .catch(() => {}),
          fetch("/api/world/sync", { credentials: "same-origin", cache: "no-store" })
            .then((r) => (r.ok ? r.json() : null))
            .then((wData) => {
              if (wData) setWorld(wData);
            })
            .catch(() => {}),
        ]);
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
      setBootProgress((p) => (p < 88 ? Math.min(88, p + 12) : p));
    }, 100);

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
  const welcomePlayedForUserRef = React.useRef<string | null>(null);
  const seenJoinKeysRef = React.useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!joinPopup) return;
    const t = setTimeout(() => setJoinPopup(null), 5000);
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

  const handleRecentJoins = useCallback(
    (
      joins:
        | {
            id: string;
            userId: string | null;
            daoHieu: string;
            loginTime: string;
            message: string;
          }[]
        | undefined
    ) => {
      if (!user || !joins || joins.length === 0) return;

      const unseenOthers = joins.filter((ev) => {
        const key = `${ev.userId || ev.id}:${ev.loginTime}`;
        if (seenJoinKeysRef.current.has(key)) return false;
        seenJoinKeysRef.current.add(key);
        return !ev.userId || ev.userId !== user.id;
      });

      if (unseenOthers.length === 0) return;

      const latest = unseenOthers[0];
      setJoinPopup({
        key: `${latest.userId || latest.id}:${latest.loginTime}`,
        daoHieu: latest.daoHieu,
      });
      audioEngine.playJoinTing();
    },
    [user]
  );

  // Also consume recentJoins from world/sync whenever it refreshes
  useEffect(() => {
    handleRecentJoins(world?.recentJoins);
  }, [world?.recentJoins, handleRecentJoins]);

  // Fast 2.5-second poll on ultra-lightweight /api/world/events (1 tiny query) -> pop-up + "ting" in <= 3s!
  useEffect(() => {
    if (!user) return;
    let active = true;

    const pollJoinEvents = async () => {
      try {
        const res = await fetch(`/api/world/events?t=${Date.now()}`, {
          credentials: "same-origin",
          cache: "no-store",
        });
        if (!res.ok || !active) return;
        const data = await res.json();
        handleRecentJoins(data?.recentJoins);
      } catch {
        // ignore transient network glitches
      }
    };

    const onWake = () => {
      if (document.visibilityState === "visible") {
        void pollJoinEvents();
      }
    };

    void pollJoinEvents();
    const id = setInterval(() => void pollJoinEvents(), 2500);
    window.addEventListener("focus", onWake);
    document.addEventListener("visibilitychange", onWake);

    return () => {
      active = false;
      clearInterval(id);
      window.removeEventListener("focus", onWake);
      document.removeEventListener("visibilitychange", onWake);
    };
  }, [user, handleRecentJoins]);

  useEffect(() => {
    if (!user || !gateReady) return;
    if (welcomePlayedForUserRef.current) return;
    welcomePlayedForUserRef.current = user.id;

    startWelcomeAudioAndSubtitles();
  }, [user, gateReady, startWelcomeAudioAndSubtitles]);

  // Periodically sync heavier bot plaza & leaderboards every 30 seconds while visible
  useEffect(() => {
    if (!user) return;
    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") {
        return;
      }
      fetchWorld().catch(() => {});
    }, 30000);
    return () => clearInterval(timer);
  }, [user, fetchWorld]);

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
      </div>
    </div>
  ) : null;

  const pageContent = !gateReady ? null : !user ? (
    <AuthGate
      onAuthenticated={async () => {
        welcomePlayedForUserRef.current = "login";
        startWelcomeAudioAndSubtitles();
        await fetchAll();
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
    const miniTotalSec =
      (miniIsRunning
        ? activeSession!.plannedMinutes
        : user.preferences.defaultFocusMinutes || 25) * 60;
    const miniPct =
      miniTotalSec > 0
        ? Math.min(100, Math.round(((miniTotalSec - miniRemainingSec) / miniTotalSec) * 100))
        : 0;
    const miniMm = String(Math.floor(miniRemainingSec / 60)).padStart(2, "0");
    const miniSs = String(miniRemainingSec % 60).padStart(2, "0");

    async function handleMiniQuickStart() {
      const mins = user?.preferences.defaultFocusMinutes || 25;
      const tempId = `temp_${Date.now()}`;
      setActiveSession({
        id: tempId,
        mode: "FOCUS",
        plannedMinutes: mins,
        startedAt: new Date().toISOString(),
        endedAt: null,
        status: "IN_PROGRESS",
        expEarned: 0,
        stonesEarned: 0,
        contributionEarned: 0,
        taskId: null,
        task: null,
      });
      try {
        const res = await fetch("/api/sessions/start", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode: "FOCUS", plannedMinutes: mins }),
        });
        const data = await res.json();
        if (res.ok && data.session) setActiveSession(data.session);
        else setActiveSession(null);
      } catch {
        setActiveSession(null);
      }
    }

    async function handleMiniQuickStop() {
      if (!activeSession) return;
      const id = activeSession.id;
      setActiveSession(null);
      if (!id.startsWith("temp_")) {
        void fetch(`/api/sessions/${id}/cancel`, { method: "POST" });
      }
      notify("Đã dừng phiên bế quan từ đồng hồ thu nhỏ.");
    }

    pipToggleHandlerRef.current = () => {
      if (miniIsRunning) {
        void handleMiniQuickStop();
      } else {
        void handleMiniQuickStart();
      }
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

      const res = await pipTimer.open(
        {
          mm: miniMm,
          ss: miniSs,
          pct: miniPct,
          isRunning: miniIsRunning,
          realmName: user.realm.fullName,
          daoHieu: user.daoHieu,
          theme: user.preferences.theme,
        },
        {
          onToggle: () => pipToggleHandlerRef.current(),
          onClose: () => setPipOpen(false),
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
              <div className="row-wrap" style={{ gap: 10 }}>
                <h1>{user.daoHieu}</h1>
                {user.isThienDao && (
                  <span
                    className="tag"
                    style={{
                      color: "var(--accent-gold)",
                      borderColor: "var(--accent-gold)",
                    }}
                  >
                    <Crown size={13} />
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
              activeBots={world?.activeBots || []}
              cultivatorLeaderboard={world?.cultivatorLeaderboard || []}
              onRefreshAll={fetchAll}
              onNotify={notify}
              onUpdatePreferences={handleUpdatePreferences}
              onOpenMiniTimer={handleToggleFloatingTimer}
              isMiniOpen={isFloatingOpen}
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
            />
          )}
        </main>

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

            <div
              className="mini-timer-digits font-mono"
              style={{ fontSize: "2.15rem", lineHeight: 1 }}
            >
              {miniMm}:{miniSs}
            </div>

            <div className="progress-track" style={{ height: 5 }}>
              <div
                className="progress-fill"
                style={{
                  width: `${miniPct}%`,
                  background: "var(--accent-primary)",
                }}
              />
            </div>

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
            className="join-toast-popup"
            role="status"
            aria-live="polite"
          >
            <span className="join-toast-dot" />
            <div className="join-toast-text">
              <strong>{joinPopup.daoHieu}</strong> vừa vào tu luyện!
            </div>
            <button
              type="button"
              className="join-toast-close"
              onClick={() => setJoinPopup(null)}
              aria-label="Đóng thông báo"
            >
              <X size={13} />
            </button>
          </div>
        )}
      </div>
    );
  })();

  return (
    <>
      <audio
        ref={welcomeAudioRef}
        src={DEFAULT_TRACKS[0].url}
        preload="auto"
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
