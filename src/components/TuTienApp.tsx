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
import {
  BookOpen,
  Compass,
  Flame,
  LogOut,
  Palette,
  Sliders,
  Sparkles,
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
  const [gateClosing, setGateClosing] = useState(false);
  const [bootProgress, setBootProgress] = useState(18);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [activeSession, setActiveSession] = useState<FocusSessionItem | null>(null);
  const [recentSessions, setRecentSessions] = useState<FocusSessionItem[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [world, setWorld] = useState<WorldSyncData | null>(null);
  const [tab, setTab] = useState<ActiveTab>("altar");
  const [toast, setToast] = useState<string | null>(null);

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
        setBootProgress(100);
        setTimeout(() => setGateClosing(true), 120);
        setTimeout(() => setBooting(false), 380);
      }
    }
  }, []);

  useEffect(() => {
    // Smoothly nudge progress bar while network request is in flight
    const tick = setInterval(() => {
      setBootProgress((p) => (p < 88 ? Math.min(88, p + 12) : p));
    }, 100);

    // Hard 2.5s failsafe: NEVER let the gate hang at 18% inside an iframe
    const failsafe = setTimeout(() => {
      setBootProgress(100);
      setGateClosing(true);
      setTimeout(() => setBooting(false), 260);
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

  if (booting) {
    const stageText =
      bootProgress < 40
        ? "Đang cảm ứng thiên địa linh khí..."
        : bootProgress < 75
        ? "Đang vận chuyển chu thiên, tụ linh mở trận..."
        : bootProgress < 100
        ? "Đang rẽ mây khai mở Động Phủ Tiên Môn..."
        : "Vân vụ tán khai — Mời đạo hữu nhập tĩnh!";

    return (
      <div className={`gate-loader ${gateClosing ? "closing" : ""}`}>
        <div className="gate-backdrop-art" />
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

          <div className="gate-bar-wrap">
            <div className="gate-bar-track">
              <div
                className="gate-bar-fill"
                style={{ width: `${bootProgress}%` }}
              />
            </div>
            <div className="gate-bar-meta font-mono">
              <span>Tụ Linh Khai Môn</span>
              <span>{bootProgress}%</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthGate onAuthenticated={fetchAll} />;
  }

  const prevReq = user.realm.requiredExp;
  const nextReq = user.nextRealm?.requiredExp ?? user.realm.requiredExp;
  const span = Math.max(1, nextReq - prevReq);
  const progressPct = user.nextRealm
    ? Math.min(100, Math.max(0, Math.round(((user.currentExp - prevReq) / span) * 100)))
    : 100;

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

      {toast && (
        <div className="toast-bar" role="status" aria-live="polite">
          <Sparkles size={16} />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
