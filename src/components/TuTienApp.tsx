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
import { audioEngine, DEFAULT_TRACKS } from "@/lib/audio";
import {
  BookOpen,
  Compass,
  Flame,
  LogOut,
  Maximize2,
  Minimize2,
  Music,
  Palette,
  Play,
  Sliders,
  Sparkles,
  Square,
  X,
} from "lucide-react";

type ActiveTab = "altar" | "world" | "codex" | "settings";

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
  const [miniRemainingSec, setMiniRemainingSec] = useState(25 * 60);
  const [showWelcomeBanner, setShowWelcomeBanner] = useState(false);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [activeSession, setActiveSession] = useState<FocusSessionItem | null>(null);
  const [recentSessions, setRecentSessions] = useState<FocusSessionItem[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [world, setWorld] = useState<WorldSyncData | null>(null);
  const [tab, setTab] = useState<ActiveTab>("altar");
  const [toast, setToast] = useState<string | null>(null);

  // Live ticker for the floating Mini Timer Pop-up
  useEffect(() => {
    if (!activeSession || activeSession.status !== "IN_PROGRESS") {
      setMiniRemainingSec((user?.preferences.defaultFocusMinutes || 25) * 60);
      return;
    }
    const updateMini = () => {
      const startMs = new Date(activeSession.startedAt).getTime();
      const totalSec = activeSession.plannedMinutes * 60;
      const elapsed = Math.floor((Date.now() - startMs) / 1000);
      setMiniRemainingSec(Math.max(0, totalSec - elapsed));
    };
    updateMini();
    const id = setInterval(updateMini, 1000);
    return () => clearInterval(id);
  }, [activeSession, user?.preferences.defaultFocusMinutes]);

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
      const res = await fetch("/api/world/sync", { credentials: "same-origin" });
      if (res.ok) {
        const data = await res.json();
        setWorld(data);
      }
    } catch {
      // ignore transient errors
    }
  }, []);

  const fetchAll = useCallback(async (isInitialBoot = false) => {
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
        fetch("/api/world/sync", { credentials: "same-origin" })
          .then((r) => (r.ok ? r.json() : null))
          .then((wData) => {
            if (wData) setWorld(wData);
          })
          .catch(() => {}),
      ]);
    } catch {
      // Fallback safely to AuthGate if fetch timed out or failed in iframe
      if (isInitialBoot) {
        setUser(null);
      }
    } finally {
      clearTimeout(timeoutId);
      if (isInitialBoot) {
        setGateReady(true);
        setBootProgress(100);
        setTimeout(() => setGateClosing(true), 220);
        setTimeout(() => setBooting(false), 3250);
      }
    }
  }, []);

  useEffect(() => {
    // Smoothly nudge progress while network request is in flight
    const tick = setInterval(() => {
      setBootProgress((p) => (p < 88 ? Math.min(88, p + 12) : p));
    }, 100);

    // Hard 2.5s failsafe: NEVER let the gate hang inside an iframe
    const failsafe = setTimeout(() => {
      setGateReady(true);
      setBootProgress(100);
      setGateClosing(true);
      setTimeout(() => setBooting(false), 3050);
    }, 2500);

    void fetchAll(true).finally(() => {
      clearInterval(tick);
      clearTimeout(failsafe);
    });

    return () => {
      clearInterval(tick);
      clearTimeout(failsafe);
    };
  }, [fetchAll]);

  // Periodically refresh bot plaza every 60 seconds while logged in
  useEffect(() => {
    if (!user) return;
    const timer = setInterval(() => {
      fetchWorld().catch(() => {});
    }, 60000);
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

  if (!gateReady) {
    return gateOverlay;
  }

  if (!user) {
    return (
      <>
        <AuthGate
          onAuthenticated={async () => {
            audioEngine.setAmbient("daohuu");
            setShowWelcomeBanner(true);
            await fetchAll();
          }}
        />
        {gateOverlay}
      </>
    );
  }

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
          </nav>

          <div className="user-pill-bar">
            <button
              type="button"
              className="theme-quick-btn"
              onClick={() => setMiniTimerOpen((v) => !v)}
              id="btn-toggle-mini-timer"
              title="Thu nhỏ chỉ hiện đồng hồ pop-up"
            >
              <Minimize2 size={14} />
              {miniTimerOpen ? "Đóng Mini" : "Thu nhỏ"}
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
            <h1>{user.daoHieu}</h1>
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
                {user.nextRealm
                  ? `Tiến tới ${user.nextRealm.fullName}`
                  : "Đã Phi Thăng Tiên Giới"}
              </span>
              <span className="font-mono">
                {user.currentExp.toLocaleString("vi-VN")} /{" "}
                {nextReq.toLocaleString("vi-VN")} Linh Khí ({progressPct}%)
              </span>
            </div>
            <div className="progress-track">
              <div
                className={`progress-fill ${user.canBreakthrough ? "ready" : ""}`}
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </div>
      </header>

      <main className="main-content">
        {showWelcomeBanner && (
          <div
            className="breakthrough-banner"
            style={{ marginBottom: 20 }}
            role="region"
            aria-label="Âm luật nghênh tân và lời dịch"
          >
            <div style={{ flex: 1, minWidth: 240 }}>
              <div className="row-wrap" style={{ gap: 8, marginBottom: 4 }}>
                <Music size={16} color="var(--accent-gold)" />
                <h3>Âm Luật Nghênh Tân: {DEFAULT_TRACKS[0].name} (/daohuu.mp3)</h3>
              </div>
              <p style={{ fontStyle: "italic", marginBottom: 4 }}>
                “{DEFAULT_TRACKS[0].subtitle}”
              </p>
              <p>
                <strong>Dịch nghĩa:</strong> {DEFAULT_TRACKS[0].translation}
              </p>
            </div>
            <div className="row-wrap" style={{ gap: 8 }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  audioEngine.setAmbient("daohuu");
                  notify("Đang phát Đạo Hữu (/daohuu.mp3)");
                }}
              >
                <Play size={14} />
                Phát lại
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  audioEngine.stopAmbient();
                  setShowWelcomeBanner(false);
                }}
              >
                <X size={14} />
                Đóng
              </button>
            </div>
          </div>
        )}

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
            onOpenMiniTimer={() => setMiniTimerOpen(true)}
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
            onBreakthrough={handleBreakthroughFromCodex}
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
      </main>

      {miniTimerOpen && (
        <aside className="mini-timer-popup" aria-label="Đồng hồ Bế Quan thu nhỏ">
          <div className="mini-timer-header">
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <Flame size={14} color="var(--accent-primary)" />
              {miniIsRunning ? "Đang Bế Quan" : "Đồng Hồ Thu Nhỏ"}
            </span>
            <div className="row-wrap" style={{ gap: 4 }}>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ padding: "3px 6px" }}
                onClick={() => {
                  setTab("altar");
                  setMiniTimerOpen(false);
                }}
                title="Mở rộng về Tọa Thiền"
              >
                <Maximize2 size={13} />
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ padding: "3px 6px" }}
                onClick={() => setMiniTimerOpen(false)}
                title="Đóng pop-up"
              >
                <X size={13} />
              </button>
            </div>
          </div>

          <div className="mini-timer-digits font-mono">
            {miniMm}:{miniSs}
          </div>

          <div className="progress-track" style={{ height: 6 }}>
            <div
              className="progress-fill"
              style={{
                width: `${miniPct}%`,
                background: "var(--accent-primary)",
              }}
            />
          </div>

          <div className="row-wrap" style={{ justifyContent: "space-between" }}>
            <span className="list-item-sub" style={{ fontSize: "0.75rem" }}>
              {user.realm.fullName}
            </span>
            {!miniIsRunning ? (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={handleMiniQuickStart}
              >
                <Play size={13} />
                Bắt đầu
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleMiniQuickStop}
              >
                <Square size={12} />
                Dừng
              </button>
            )}
          </div>
        </aside>
      )}

      {toast && (
        <div className="toast-bar" role="status" aria-live="polite">
          <Sparkles size={16} />
          <span>{toast}</span>
        </div>
      )}

      {gateOverlay}
    </div>
  );
}
