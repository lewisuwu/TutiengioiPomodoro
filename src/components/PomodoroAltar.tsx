"use client";

import { Planner } from "./Planner";
import { Journal } from "./Journal";
import { Guardian } from "./Guardian";
import { Garden, DailyVow } from "./DaoGarden";
import { ExamCountdownBar } from "./ExamCountdownBar";
import { ProgressStatsPanel } from "./ProgressStatsPanel";
import {sessionMeta} from "@/lib/study16";
import {tone16} from "@/lib/sound16";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { audioEngine, extractYouTubeId } from "@/lib/audio";
import { pipTimer } from "@/lib/pipTimer";
import { calculateFocusExp, getVietnamDateKey } from "@/lib/realms";
import type {
  ActiveBotItem,
  CultivatorRankItem,
  DailyQuoteItem,
  FocusSessionItem,
  TaskItem,
  UserProfile,
} from "@/lib/types";
import {
  BarChart3,
  Bell,
  BellOff,
  CheckCircle2,
  ChevronDown,
  Crown,

  ListChecks,
  Maximize2,
  Minimize2,
  Music,
  Pencil,
  PictureInPicture2,
  Play,
  Plus,
  Quote,
  Sparkles,
  Square,
  Target,
  Trash2,
  Trophy,
  Upload,
  Users,
  Volume2,
  VolumeX,
  Wind,
  CloudRain,
  X,
} from "lucide-react";

interface PomodoroAltarProps {
  user: UserProfile;
  activeSession: FocusSessionItem | null;
  sessionLocked:()=>boolean;markSession:(locked:boolean)=>void;
  setActiveSession: React.Dispatch<React.SetStateAction<FocusSessionItem | null>>;
  tasks: TaskItem[];
  setTasks: React.Dispatch<React.SetStateAction<TaskItem[]>>;
  activeBots: ActiveBotItem[];
  cultivatorLeaderboard: CultivatorRankItem[];
  dailyQuote?: DailyQuoteItem | null;
  onDailyQuoteUpdated?: (quote: DailyQuoteItem | null) => void;
  onRefreshAll: () => Promise<void>;
  onRefreshWorld?: () => Promise<void>;
  onNotify: (msg: string) => void;
  onUpdatePreferences: (partial: Record<string, unknown>, immediate?: boolean) => Promise<void>;
  onCalendarSaved: (deadlines: import("@/lib/realms").ExamDeadlineItem[], text?: string) => void;
  onOpenMiniTimer?: () => void;
  isMiniOpen?: boolean;

  zenMode?: boolean;
  onToggleZenMode?: () => void;
  onOpenBreakthrough?: () => void;
  pendingStudySelection?: { subjectCode: string; plannedMinutes: number; goalText?: string } | null;
  onPendingStudySelectionConsumed?: () => void;
}

const FOCUS_PRESETS = [15, 25, 30, 45, 60];
const SHORT_BREAK_PRESETS = [3, 5, 10, 15];
const LONG_BREAK_PRESETS = [10, 15, 20, 30];

function computeSessionRemainingSec(session: FocusSessionItem | null): number {
  if (!session) return 0;
  const asOf = session.pausedAt ? Date.parse(session.pausedAt) : Date.now();
  const left = Math.max(0, Date.parse(session.startedAt) + session.plannedMinutes * 60000 - asOf);
  return Math.ceil(left / 1000);
}

/** Isolated 1s countdown ring: only this leaf re-renders each second during an active session. */
const AltarTimerRing = React.memo(function AltarTimerRing({
  activeSession,
  mode,
  plannedMinutes,
  shortBreakMinutes,
  longBreakMinutes,
  isRunning,
  zenMode,
  isMiniOpen,
  technique,
  expectedExp,
  onQuarterChange,
  onExpiredChange,
}: {
  activeSession: FocusSessionItem | null;
  mode: "FOCUS" | "SHORT_BREAK" | "LONG_BREAK";
  plannedMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  isRunning: boolean;
  zenMode: boolean;
  isMiniOpen?: boolean;
  technique: string;
  expectedExp: number;
  onQuarterChange: (quarter: number) => void;
  onExpiredChange: (expired: boolean) => void;
}) {
  const idleSec =
    60 *
    (mode === "FOCUS"
      ? plannedMinutes
      : mode === "SHORT_BREAK"
        ? shortBreakMinutes
        : longBreakMinutes);

  const [liveSec, setLiveSec] = useState<number>(() =>
    activeSession ? computeSessionRemainingSec(activeSession) : idleSec
  );

  useEffect(() => {
    if (!activeSession) {
      onExpiredChange(false);
      onQuarterChange(0);
      return;
    }
    const deadline = Date.parse(activeSession.startedAt) + activeSession.plannedMinutes * 60000;
    const total = activeSession.plannedMinutes * 60;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const tick = () => {
      if (timer) clearTimeout(timer);
      const asOf = activeSession.pausedAt ? Date.parse(activeSession.pausedAt) : Date.now();
      const left = Math.max(0, deadline - asOf);
      const nextSec = Math.ceil(left / 1000);
      setLiveSec(nextSec);
      onExpiredChange(nextSec === 0);
      const ratio = total > 0 ? Math.min(1, Math.max(0, (total - nextSec) / total)) : 0;
      onQuarterChange(Math.floor(ratio * 4) / 4);
      if (left > 0 && !activeSession.pausedAt) {
        timer = setTimeout(tick, left % 1000 || 1000);
      }
    };

    tick();
    if (!activeSession.pausedAt) {
      document.addEventListener("visibilitychange", tick);
    }
    return () => {
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [activeSession, onExpiredChange, onQuarterChange]);

  const remainingSeconds = activeSession ? liveSec : idleSec;
  const totalSec = (isRunning && activeSession ? activeSession.plannedMinutes : idleSec / 60) * 60;
  const progressRatio = totalSec > 0 ? (totalSec - remainingSeconds) / totalSec : 0;
  const clampedProgress = Math.min(1, Math.max(0, progressRatio));
  const radius = 118;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - clampedProgress);
  const leadAngle = clampedProgress * Math.PI * 2;
  const leadX = 132 + radius * Math.cos(leadAngle);
  const leadY = 132 + radius * Math.sin(leadAngle);
  const mm = String(Math.floor(remainingSeconds / 60)).padStart(2, "0");
  const ss = String(remainingSeconds % 60).padStart(2, "0");

  return (
    <div className={`timer-ring-wrap ${isRunning ? "is-meditating" : ""} ${zenMode ? "is-zen-ring" : ""}`}>
      <span className="timer-qi-halo" aria-hidden="true" />
      <svg className="timer-formation-ring" viewBox="0 0 300 300" aria-hidden="true">
        <circle cx="150" cy="150" r="144" fill="none" stroke="var(--accent-gold)" strokeWidth="0.9" strokeDasharray="3 7" opacity="0.55" />
        <circle cx="150" cy="150" r="136" fill="none" stroke="var(--accent-gold)" strokeWidth="0.7" opacity="0.34" />
        <polygon points="150,12 248,52 288,150 248,248 150,288 52,248 12,150 52,52" fill="none" stroke="var(--accent-gold)" strokeWidth="0.85" opacity="0.28" />
        {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
          <g key={deg} transform={`rotate(${deg} 150 150)`}>
            <line x1="150" y1="4" x2="150" y2="13" stroke="var(--accent-gold)" strokeWidth="1.4" opacity="0.65" />
            <circle cx="150" cy="18" r="2" fill="var(--accent-gold)" opacity="0.58" />
          </g>
        ))}
      </svg>

      {/* Counter-rotating Inner Spirit Meridian Ring */}
      <svg className="timer-meridian-ring" viewBox="0 0 264 264" aria-hidden="true">
        <circle cx="132" cy="132" r="102" fill="none" stroke="var(--accent-gold)" strokeWidth="0.7" strokeDasharray="2 10" opacity="0.4" />
        {[0, 90, 180, 270].map((deg) => (
          <g key={`m-${deg}`} transform={`rotate(${deg} 132 132)`}>
            <polygon points="132,26 135,30 132,34 129,30" fill="var(--accent-gold)" opacity="0.58" />
          </g>
        ))}
      </svg>

      <svg className="timer-svg" viewBox="0 0 264 264">
        <defs>
          <linearGradient id="xianxiaRingFocus" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="var(--accent-gold)" />
            <stop offset="55%" stopColor="var(--accent-primary)" />
            <stop offset="100%" stopColor="var(--accent-gold)" />
          </linearGradient>
          <linearGradient id="xianxiaRingBreak" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="var(--accent-gold)" />
            <stop offset="55%" stopColor="var(--accent-secondary)" />
            <stop offset="100%" stopColor="var(--accent-gold)" />
          </linearGradient>
        </defs>
        <circle cx="132" cy="132" r={radius} fill="none" stroke="var(--ring-track)" strokeWidth="8" />
        <circle
          cx="132"
          cy="132"
          r={radius}
          fill="none"
          stroke={mode === "FOCUS" ? "url(#xianxiaRingFocus)" : "url(#xianxiaRingBreak)"}
          strokeWidth="8.5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          style={{ transition: isMiniOpen ? "none" : "stroke-dashoffset 0.8s linear" }}
        />
        {clampedProgress > 0.004 && clampedProgress < 0.999 && (
          <g className="timer-lead-orb">
            <circle cx={leadX} cy={leadY} r="9" fill="var(--accent-gold)" opacity="0.28" />
            <circle cx={leadX} cy={leadY} r="4.5" fill="#fffdf5" stroke="var(--accent-gold)" strokeWidth="2" />
          </g>
        )}
      </svg>
      <div className="timer-center">
        <div className="timer-mode-badge">
          {mode === "FOCUS" ? "BẾ QUAN" : mode === "SHORT_BREAK" ? "ĐIỀU TỨC" : "TĨNH DƯỠNG"}
        </div>
        <div className="timer-digits font-mono" id="timer-display">
          {mm}:{ss}
        </div>
        <div className="timer-state-text">
          {isRunning && remainingSeconds === 0
            ? "Hết giờ • Đang ghi nhận…"
            : isRunning
              ? mode === "FOCUS"
                ? "Đang vận chuyển chu thiên..."
                : "Đang điều tức kinh mạch..."
              : mode === "FOCUS"
                ? technique
                : "Thư giãn ổn định đạo tâm"}
        </div>
        {mode === "FOCUS" && (
          <div className="timer-reward-hint">
            Dự kiến +{expectedExp} Linh Khí
          </div>
        )}
      </div>
    </div>
  );
});

export function PomodoroAltar({
  user,
  activeSession,
  setActiveSession, sessionLocked,markSession,
  tasks,
  setTasks,
  activeBots,
  cultivatorLeaderboard,
  dailyQuote,
  onDailyQuoteUpdated,
  onRefreshAll,
  onRefreshWorld,
  onNotify,
  onUpdatePreferences,
  onCalendarSaved,
  onOpenMiniTimer,
  isMiniOpen,

  zenMode = false,
  onToggleZenMode,
  onOpenBreakthrough,
  pendingStudySelection = null,
  onPendingStudySelectionConsumed,
}: PomodoroAltarProps) {
  const [mode, setMode] = useState<"FOCUS" | "SHORT_BREAK" | "LONG_BREAK">(
    activeSession?.mode || "FOCUS"
  );
  const [plannedMinutes, setPlannedMinutes] = useState<number>(
    activeSession?.plannedMinutes || user.preferences.defaultFocusMinutes || 25
  );
  const [selectedTaskId, setSelectedTaskId] = useState<string>(
    activeSession?.taskId || ""
  );
  const [taskSelectionTouched, setTaskSelectionTouched] = useState(false);
  const [autoTaskId, setAutoTaskId] = useState("");
  const [gardenProgress, setGardenProgress] = useState<number>(0);

  useEffect(() => {
    if (!pendingStudySelection || activeSession) return;
    setMode("FOCUS");
    setPlannedMinutes(Math.max(10, Math.min(180, Math.round(pendingStudySelection.plannedMinutes || 25))));
    setSelectedTaskId("");
    setAutoTaskId("");
  }, [pendingStudySelection, activeSession]);
  const [timerExpired, setTimerExpired] = useState<boolean>(false);
  const handleQuarterChange = useCallback((q: number) => {
    setGardenProgress((prev) => (prev === q ? prev : q));
  }, []);
  const handleExpiredChange = useCallback((exp: boolean) => {
    setTimerExpired((prev) => (prev === exp ? prev : exp));
  }, []);
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const actionLockRef = useRef(false);
  const [sideTab, setSideTab] = useState<"journal" | "stats" | "tasks" | "fellows" | "leaderboard">("tasks");
  const [taskPickerOpen, setTaskPickerOpen] = useState(false);

  const handlePersistCompanion = useCallback(
    (selectedCompanion: string) => {
      void onUpdatePreferences({ selectedCompanion });
    },
    [onUpdatePreferences]
  );

  const handlePersistDeadlines = useCallback(
    (
      examDeadlines: import("@/lib/realms").ExamDeadlineItem[],
      enrolledCoursesText?: string,
      alreadySaved?: boolean
    ) => {
      if (alreadySaved) return onCalendarSaved(examDeadlines, enrolledCoursesText);
      if (typeof enrolledCoursesText === "string") {
        void onUpdatePreferences({ examDeadlines, enrolledCoursesText });
      } else {
        void onUpdatePreferences({ examDeadlines });
      }
    },
    [onUpdatePreferences, onCalendarSaved]
  );

  const handlePlannerSave = useCallback(
    (added: TaskItem[]) => {
      setTasks((old) => [
        ...added,
        ...old.filter((t) => !added.some((a) => a.id === t.id)),
      ]);
    },
    [setTasks]
  );

  // Track Vietnam date key so daily Thiên Đạo quote auto-clears right at 00:00 new day
  const [todayVnKey, setTodayVnKey] = useState<string>(() => getVietnamDateKey());
  const [quoteEditorOpen, setQuoteEditorOpen] = useState(false);
  const [quoteDraft, setQuoteDraft] = useState("");
  const [quoteSaving, setQuoteSaving] = useState(false);

  const [notifyEnabled, setNotifyEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem("tienlo:notify") === "on";
    } catch {
      return false;
    }
  });
  const notifiedExpireRef = useRef<string | null>(null);

  useEffect(() => {
    if (!timerExpired || !activeSession || !notifyEnabled) return;
    if (notifiedExpireRef.current === activeSession.id) return;
    notifiedExpireRef.current = activeSession.id;
    if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
      try {
        new Notification(
          activeSession.mode === "FOCUS" ? "Đã hoàn thành phiên Bế Quan!" : "Hết giờ nghỉ ngơi!",
          {
            body:
              activeSession.mode === "FOCUS"
                ? `Bạn đã tập trung ${activeSession.plannedMinutes} phút. Nghỉ ngơi ngắn một chút nhé!`
                : "Sẵn sàng quay lại phiên Bế Quan tiếp theo.",
            tag: "tienlo-pomodoro",
          }
        );
      } catch {
        // ignore notification errors
      }
    }
  }, [timerExpired, activeSession, notifyEnabled]);

  const toggleDesktopNotify = async () => {
    if (notifyEnabled) {
      setNotifyEnabled(false);
      try { localStorage.setItem("tienlo:notify", "off"); } catch {}
      onNotify("Đã tắt thông báo trình duyệt.");
      return;
    }
    if (typeof window === "undefined" || !("Notification" in window)) {
      onNotify("Trình duyệt không hỗ trợ thông báo.");
      return;
    }
    const perm =
      Notification.permission === "granted"
        ? "granted"
        : await Notification.requestPermission();
    if (perm === "granted") {
      setNotifyEnabled(true);
      try { localStorage.setItem("tienlo:notify", "on"); } catch {}
      onNotify("Đã bật thông báo khi hoàn thành phiên.");
    } else {
      onNotify("Trình duyệt chưa cấp quyền thông báo.");
    }
  };

  // Quick 1 / 2 / 3 shortcuts for switching modes when idle, Space for Start/Pause
  useEffect(() => {
    const runningNow = Boolean(activeSession && activeSession.status === "IN_PROGRESS");
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.tagName === "BUTTON" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === "Space") {
        if (busy || timerExpired) return;
        e.preventDefault();
        if (runningNow) void pause();
        else if (!selectedTaskId.startsWith("temp_task_")) void handleStart();
        return;
      }
      if (runningNow) return;
      if (e.key === "1") setMode("FOCUS");
      else if (e.key === "2") setMode("SHORT_BREAK");
      else if (e.key === "3") setMode("LONG_BREAK");
      else if (e.key === "Escape" && taskPickerOpen) setTaskPickerOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeSession, taskPickerOpen, busy, timerExpired, selectedTaskId]);

  useEffect(() => {
    const t = setInterval(() => {
      const nextKey = getVietnamDateKey();
      setTodayVnKey((prev) => (prev === nextKey ? prev : nextKey));
    }, 60_000);
    return () => clearInterval(t);
  }, []);

  // Prefer the next unfinished task written in today's Sổ tu luyện.
  // Users can still explicitly choose another task or free meditation.
  useEffect(() => {
    if (activeSession || taskSelectionTouched || pendingStudySelection) return;
    const isCurrentAutoSelection = Boolean(autoTaskId && selectedTaskId === autoTaskId);
    if (selectedTaskId && !isCurrentAutoSelection) return;
    const hour = Number(new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", hourCycle: "h23"
    }).format(new Date()));
    const period = hour < 12 ? "Sáng" : "Chiều & tối";
    const category = `${todayVnKey} · ${period}`;
    const nextTask = tasks
      .filter(task => task.status === "TODO" && task.category === category && task.completedSessions < task.targetSessions)
      .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))[0];
    if (nextTask && nextTask.id !== selectedTaskId) {
      setSelectedTaskId(nextTask.id);
      setAutoTaskId(nextTask.id);
    } else if (!nextTask && isCurrentAutoSelection) {
      setSelectedTaskId("");
      setAutoTaskId("");
    }
  }, [tasks, todayVnKey, activeSession, taskSelectionTouched, pendingStudySelection, autoTaskId, selectedTaskId]);

  const activeDailyQuote =
    dailyQuote && dailyQuote.dateKey === todayVnKey ? dailyQuote : null;

  async function handleSaveDailyQuote(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = quoteDraft.trim();
    if (!cleaned || quoteSaving) return;
    setQuoteSaving(true);
    try {
      const res = await fetch("/api/admin/thien-dao", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "set_daily_quote", message: cleaned }),
      });
      const data = await res.json();
      if (!res.ok) {
        onNotify(data.error || "Không thể ban Thánh Ngôn Thiên Đạo.");
        return;
      }
      onDailyQuoteUpdated?.(data.dailyQuote ?? null);
      setQuoteEditorOpen(false);
      if (data.message) onNotify(data.message);
    } catch {
      onNotify("Lỗi kết nối khi ban Thánh Ngôn Thiên Đạo.");
    } finally {
      setQuoteSaving(false);
    }
  }

  async function handleClearDailyQuote() {
    if (quoteSaving) return;
    setQuoteSaving(true);
    try {
      const res = await fetch("/api/admin/thien-dao", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "clear_daily_quote" }),
      });
      const data = await res.json();
      if (!res.ok) {
        onNotify(data.error || "Không thể thu hồi Thánh Ngôn.");
        return;
      }
      onDailyQuoteUpdated?.(null);
      setQuoteDraft("");
      setQuoteEditorOpen(false);
      if (data.message) onNotify(data.message);
    } catch {
      onNotify("Lỗi kết nối khi thu hồi Thánh Ngôn.");
    } finally {
      setQuoteSaving(false);
    }
  }

  // Live 1-second ticker so meditating Bots visibly count down in real time
  const [botTickSec, setBotTickSec] = useState(0);
  const [botBatch,setBatch]=useState(activeBots);
  if(activeBots!==botBatch){setBatch(activeBots);setBotTickSec(0)}
  useEffect(() => {
    // Only tick live bot countdown when the fellows tab is visible and has active bots
    if (isMiniOpen || sideTab !== "fellows" || activeBots.length === 0) return;
    const t = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      setBotTickSec((s) => s + 1);
    }, 1000);
    return () => clearInterval(t);
  }, [activeBots, isMiniOpen, sideTab]);

  // New task input
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskTarget, setNewTaskTarget] = useState(2);

  // Custom sound library drawer & local file sounds
  const [showSoundDrawer, setShowSoundDrawer] = useState(false);
  const [newSoundName, setNewSoundName] = useState("");
  const [newSoundUrl, setNewSoundUrl] = useState("");
  const [localSounds, setLocalSounds] = useState<
    Array<{ id: string; name: string; url: string }>
  >([]);
  const [activeLocalSoundId, setActiveLocalSoundId] = useState<string | null>(null);
  const localAudioInputRef = useRef<HTMLInputElement | null>(null);

  const localSoundUrlsRef = useRef<string[]>([]);
  useEffect(() => {
    const urls = localSoundUrlsRef.current;
    return () => {
      for (const u of urls) {
        try { URL.revokeObjectURL(u); } catch {}
      }
      urls.length = 0;
    };
  }, []);

  // Reconcile server snapshots before painting, without resetting a chosen idle preset on polling.
  const snapshot=[activeSession?.id,activeSession?.startedAt,activeSession?.pausedAt,activeSession?.mode,user.preferences.defaultFocusMinutes].join("/")
  const [previous,remember]=useState("")
  if(snapshot!==previous){
    remember(snapshot)
    if(activeSession){
      setMode(activeSession.mode)
      setPlannedMinutes(activeSession.plannedMinutes)
      setSelectedTaskId(activeSession.taskId||"")
    }else setPlannedMinutes(user.preferences.defaultFocusMinutes||25)
  }

  // Sync volume
  useEffect(() => {
    audioEngine.setVolume(user.preferences.ambientVolume ?? 0.6);
  }, [user.preferences.ambientVolume]);

  // Ambient sound lifecycle
  useEffect(() => {
    if (activeLocalSoundId) {
      const found = localSounds.find((s) => s.id === activeLocalSoundId);
      if (found) {
        audioEngine.setAmbient(found.id, found.url);
        return () => {
          if (!pipTimer.isOpen()) audioEngine.stopAmbient();
        };
      }
    }
    const modeVal = user.preferences.ambientMode;
    if (modeVal && modeVal !== "silent") {
      if (modeVal === "rain" || modeVal === "wind" || modeVal === "daohuu") {
        audioEngine.setAmbient(modeVal);
      } else {
        const saved = (user.preferences.customSounds || []).find(
          (s) => s.id === modeVal
        );
        if (saved) {
          audioEngine.setAmbient(saved.id, saved.url);
        }
      }
    } else {
      audioEngine.stopAmbient();
    }
    return () => {
      if (!pipTimer.isOpen()) audioEngine.stopAmbient();
    };
  }, [
    activeLocalSoundId,
    localSounds,
    user.preferences.ambientMode,
    user.preferences.customSounds,
  ]);

  async function handleStart() {
    if (actionLockRef.current || busy || sessionLocked() || activeSession) return;
    actionLockRef.current = true;
    markSession(true);
    setBusy(true);
    if (
      typeof window !== "undefined" &&
      "Notification" in window &&
      Notification.permission === "default"
    ) {
      Notification.requestPermission().catch(() => {});
    }

    const mins =
      mode === "FOCUS"
        ? plannedMinutes
        : mode === "SHORT_BREAK"
        ? user.preferences.shortBreakMinutes
        : user.preferences.longBreakMinutes;

    const chosenTask = mode === "FOCUS" ? tasks.find((t) => t.id === selectedTaskId && t.status === "TODO") : null;
    const tempId = `temp_${Date.now()}`;

    // The optimistic state is replaced by the acknowledged server session.
    if (user.preferences.soundEnabled) {
      audioEngine.playBell("start");
    }
    setActiveSession({
      id: tempId,
      mode,
      plannedMinutes: mins,
      startedAt: new Date().toISOString(),
      endedAt: null,
      status: "IN_PROGRESS",
      expEarned: 0,
      stonesEarned: 0,
      contributionEarned: 0,
      taskId: chosenTask?.id ?? null,
      task: chosenTask ? { id: chosenTask.id, title: chosenTask.title } : null,
    });

    try {
      const res = await fetch("/api/sessions/start", {
        signal: AbortSignal.timeout(15000),
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          plannedMinutes: mins,
          taskId: chosenTask?.id ?? null,
          ...sessionMeta(user.id),
          subjectCode: mode === "FOCUS"
            ? (pendingStudySelection?.subjectCode ?? sessionMeta(user.id).subjectCode ?? null)
            : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setActiveSession(null);
        onNotify(data.error || "Không thể bắt đầu bế quan.");
        return;
      }
      // Seamlessly swap tempId for persisted DB session & sync active fellows immediately
      setActiveSession(data.session);
      if (mode === "FOCUS" && pendingStudySelection) onPendingStudySelectionConsumed?.();
      void onRefreshWorld?.();
    } catch {
      setActiveSession(null);
      onNotify("Mất kết nối khi bắt đầu. Đang kiểm tra lại phiên.");
      queueMicrotask(() => void onRefreshAll());
    } finally {
      actionLockRef.current = false;
      markSession(false);
      setBusy(false);
    }
  }

  const cancelDialog = useRef<HTMLDialogElement>(null);
  const cancelTarget = useRef("");
  const [warning,setWarning] = useState("");
  async function pause(){
    if(!activeSession||actionLockRef.current||sessionLocked()||busy||activeSession.id.startsWith("temp_"))return;
    const previousSession=activeSession;
    const shouldPause=!previousSession.pausedAt;
    const actionAt=new Date();
    actionLockRef.current=true;
    markSession(true);
    setBusy(true);
    // Update the visible timer immediately; reconcile with the server response below.
    const optimisticSession: FocusSessionItem = shouldPause
      ? { ...previousSession, pausedAt: actionAt.toISOString() }
      : {
          ...previousSession,
          pausedAt: null,
          startedAt: new Date(
            Date.parse(previousSession.startedAt) +
            (actionAt.getTime() - Date.parse(previousSession.pausedAt!))
          ).toISOString(),
        };
    setActiveSession(optimisticSession);
    try{
      const response=await fetch("/api/sessions/"+previousSession.id+"/pause",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({pause:shouldPause}),signal:AbortSignal.timeout(10000),keepalive:true})
      const data=await response.json()
      if(!response.ok)throw Error(data.error)
      setActiveSession(data.session)
      if(user.preferences.soundEnabled)tone16("bell",data.session.pausedAt?330:660)
    }catch{
      setActiveSession(previousSession);
      onNotify("Chưa xác nhận được. Đã khôi phục trạng thái phiên; đang đồng bộ lại.");
      void onRefreshAll();
    }finally{
      actionLockRef.current=false;
      markSession(false);
      setBusy(false);
    }
  }
  function requestCancel() {
    if (!activeSession || busy || sessionLocked() || timerExpired || computeSessionRemainingSec(activeSession) === 0 || activeSession.id.startsWith("temp_")) return;
    const isFocus = activeSession.mode === "FOCUS";
    const breakLabel =
      activeSession.mode === "LONG_BREAK" ? "Tĩnh Dưỡng" : "Điều Tức";
    const msg = !isFocus
      ? `Kết thúc sớm phiên ${breakLabel}? (Không tính vào số lần hủy /15)`
      : user.preferences.strictMode
      ? "Đang bật Chế độ Nghiêm Khắc: Hủy giữa chừng sẽ bị Tẩu Hỏa Nhập Ma (mất nhẹ 5% Tu Vi tầng này). Bạn chắc chắn muốn dừng?"
      : "Bạn chắc chắn muốn xuất quan sớm? Phiên này sẽ không được tính Tu Vi và tính +1 lần hủy (/15).";
    cancelTarget.current = activeSession.id;
    setWarning(msg);
    cancelDialog.current?.showModal();
  }

  async function handleCancel() {
    cancelDialog.current?.close();
    if (!activeSession || activeSession.id !== cancelTarget.current || busy || sessionLocked() || timerExpired || computeSessionRemainingSec(activeSession) === 0) return;
    const isFocus = activeSession.mode === "FOCUS";
    const breakLabel = activeSession.mode === "LONG_BREAK" ? "Tĩnh Dưỡng" : "Điều Tức";

    const sessionToCancel = activeSession;
    if(actionLockRef.current)return;
    actionLockRef.current=true;
    markSession(true);
    setBusy(true);
    let reconcile = false;
    // Hide the stopped session immediately; restore it if the server rejects the cancellation.
    setActiveSession(null);
    try {
      const res = await fetch(`/api/sessions/${sessionToCancel.id}/cancel`, {
        method: "POST", signal: AbortSignal.timeout(15000),
      });
      const data = await res.json();
      if (!res.ok) {
        reconcile = true;
        setActiveSession(sessionToCancel);
        onNotify(data.error || "Không thể dừng phiên. Đã khôi phục phiên và đang đồng bộ lại.");
        return;
      }
      if (!activeLocalSoundId && user.preferences.ambientMode === "silent") audioEngine.stopAmbient();
      {
        if (data.countedAsCancel === false || !isFocus) {
          onNotify(
            `Đã kết thúc sớm phiên ${breakLabel} (không tính vào số lần hủy /15).`
          );
        } else if (data.becameMortal) {
          onNotify(
            "Hủy bế quan quá 15 lần! Đạo tâm sụp đổ bị đọa xuống làm Phàm Nhân — hãy hoàn thành 30 phút Pomodoro để tái nhập Tiên Lộ."
          );
          void onRefreshAll();
        } else if (data.demoted) {
          onNotify(
            `Hủy bế quan quá 15 lần! Bị hạ 2 bậc cảnh giới xuống ${data.newRealmName}.`
          );
          void onRefreshAll();
        } else {
          onNotify(
            data.expLost > 0
              ? `Tẩu hỏa nhập ma! Hao tổn ${data.expLost} Linh Khí (Hủy: ${data.cancelCount}/15).`
              : `Đã dừng phiên bế quan (Hủy: ${data.cancelCount ?? 0}/15 — quá 15 lần sẽ bị hạ 2 bậc).`
          );
          if (data.expLost > 0) {
            void onRefreshAll();
          }
        }
        void onRefreshWorld?.();
      }
    } catch {
      reconcile = true;
      setActiveSession(sessionToCancel);
      onNotify("Chưa xác nhận được việc dừng phiên. Đã khôi phục phiên và đang đồng bộ lại.");
    } finally {
      actionLockRef.current=false;
      markSession(false);
      setBusy(false);
      if (reconcile) void onRefreshAll();
    }
  }

  async function handleBreakthrough() {
    setBusy(true);
    try {
      if (user.preferences.soundEnabled) {
        audioEngine.playBell("breakthrough");
      }
      const res = await fetch("/api/cultivation/breakthrough", {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        onNotify(data.error || "Chưa đủ điều kiện đột phá.");
        return;
      }
      onNotify(
        `Đột phá thành công lên ${data.newRealm.fullName}! Thưởng +${data.bonusStones} Linh Thạch.`
      );
      await onRefreshAll();
    } finally {
      setBusy(false);
    }
  }

  async function handleAddTask(e: React.FormEvent) {
    e.preventDefault();
    const title = newTaskTitle.trim();
    if (!title) return;

    const tempTask: TaskItem = {
      id: `temp_task_${Date.now()}`,
      title,
      category: "Tu Luyện",
      targetSessions: newTaskTarget,
      completedSessions: 0,
      status: "TODO",
      createdAt: new Date().toISOString(),
    };

    // 0ms Optimistic add
    setTasks((prev) => [tempTask, ...prev]);
    setNewTaskTitle("");

    try {
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          targetSessions: newTaskTarget,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setTasks((prev) =>
          prev.map((t) => (t.id === tempTask.id ? data.task : t))
        );
        setSelectedTaskId(id=>id===tempTask.id?data.task.id:id);
      } else {
        setTasks((prev) => prev.filter((t) => t.id !== tempTask.id));
      }
    } catch {
      setTasks((prev) => prev.filter((t) => t.id !== tempTask.id));
    }
  }

  async function handleToggleTask(task: TaskItem) {
    const nextStatus = task.status === "DONE" ? "TODO" : "DONE";
    if(task.id.startsWith("temp_task_")) return;
    try {
      const res=await fetch("/api/tasks/"+task.id,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({status:nextStatus})});
      if(!res.ok) throw Error();
      const {task:saved}=await res.json();
      setTasks(prev=>prev.map(t=>t.id===task.id?saved:t));
    } catch {onNotify("Chưa lưu được nhiệm vụ. Hãy thử lại.")}
  }

  async function handleDeleteTask(taskId: string) {
    // 0ms Optimistic delete
    setTasks((prev) => prev.filter((t) => t.id !== taskId));
    if (selectedTaskId === taskId) setSelectedTaskId("");
    if (!taskId.startsWith("temp_task_")) {
      void fetch(`/api/tasks/${taskId}`, { method: "DELETE" });
    }
  }

  const isRunning = Boolean(activeSession && activeSession.status === "IN_PROGRESS");

  const expectedExp = calculateFocusExp(
    isRunning && activeSession ? activeSession.plannedMinutes : plannedMinutes
  );

  const todoTasks = tasks.filter((t) => t.status === "TODO");
  const doneTasks = tasks.filter((t) => t.status === "DONE");
  const selectedTask = todoTasks.find((t) => t.id === selectedTaskId) || null;
  const isAmbientPlaying = Boolean(
    activeLocalSoundId ||
      (user.preferences.ambientMode && user.preferences.ambientMode !== "silent")
  );
  const liveFellowsCount =
    activeBots.length +
    (isRunning && activeSession && !activeBots.some((b) => b.id === user.id) ? 1 : 0);

  return (
    <div className="stack-lg">
      <dialog className="spirit-book" ref={cancelDialog} aria-labelledby="exit-heading" onKeyDown={e=>e.stopPropagation()}>
        <h2 id="exit-heading">Xuất quan sớm?</h2>
        <p>{warning}</p>
        <div className="row-wrap">
          <button type="button" className="btn btn-primary" onClick={()=>cancelDialog.current?.close()}>Tiếp tục phiên</button>
          <button type="button" className="btn btn-secondary" id="confirm-stop" onClick={handleCancel}>Xác nhận dừng</button>
        </div>
      </dialog>
      {!zenMode && user.canBreakthrough && user.nextRealm && (
        <div className="breakthrough-banner">
          <div>
            <h3>Linh Khí Đã Viên Mãn — Sẵn Sàng Đột Phá!</h3>
            <p>
              Đạo hữu đã tích lũy đủ {user.nextRealm.requiredExp.toLocaleString("vi-VN")}{" "}
              Linh Khí để xung kích lên <strong>{user.nextRealm.fullName}</strong> (
              {user.nextRealm.tier}).
            </p>
          </div>
          <button
            type="button"
            className="btn btn-gold btn-breakthrough-pulse"
            onClick={() => (onOpenBreakthrough ? onOpenBreakthrough() : handleBreakthrough())}
            disabled={busy}
            id="btn-breakthrough"
          >
            <Sparkles size={17} />
            Đột Phá Cảnh Giới Ngay
          </button>
        </div>
      )}

      <div className={`grid-meditation ${zenMode ? "is-zen" : ""}`}>
        {/* Left: Sculpted Celestial Pomodoro Altar */}
        <section className={`surface altar-panel ${zenMode ? "is-zen-altar" : ""}`}>
          <Garden key={user.id} user={user} progress={gardenProgress} running={isRunning && mode === "FOCUS"} />
          <Guardian
            master={!!user.isThienDao}
            key={user.id}
            owner={user.id}
            running={isRunning && !activeSession?.pausedAt && !timerExpired}
            rest={!!activeSession && activeSession.mode !== "FOCUS"}
            minutes={user.totalFocusMinutes}
            savedChoice={user.preferences.selectedCompanion}
            onPersistChoice={handlePersistCompanion}
          />
          <div className="altar-topbar">
            <div className="mode-switch">
              <button
                type="button"
                className={`mode-btn ${mode === "FOCUS" ? "active" : ""}`}
                disabled={isRunning}
                onClick={() => setMode("FOCUS")}
                id="btn-mode-focus"
              >
                Bế Quan
              </button>
              <button
                type="button"
                className={`mode-btn ${mode === "SHORT_BREAK" ? "active" : ""}`}
                disabled={isRunning}
                onClick={() => setMode("SHORT_BREAK")}
                id="btn-mode-short"
              >
                Điều Tức ({user.preferences.shortBreakMinutes}p)
              </button>
              <button
                type="button"
                className={`mode-btn ${mode === "LONG_BREAK" ? "active" : ""}`}
                disabled={isRunning}
                onClick={() => setMode("LONG_BREAK")}
                id="btn-mode-long"
              >
                Tĩnh Dưỡng ({user.preferences.longBreakMinutes}p)
              </button>
            </div>

            {onToggleZenMode && (
              <button
                type="button"
                className={`zen-toggle-btn ${zenMode ? "active" : ""}`}
                onClick={onToggleZenMode}
                id="btn-toggle-zen-mode"
                title="Chế độ Tĩnh Tâm toàn màn hình (phím tắt F)"
              >
                {zenMode ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
                <span>{zenMode ? "Thu gọn" : "Tĩnh Tâm"}</span>
              </button>
            )}
          </div>

          <AltarTimerRing
            activeSession={activeSession}
            mode={mode}
            plannedMinutes={plannedMinutes}
            shortBreakMinutes={user.preferences.shortBreakMinutes}
            longBreakMinutes={user.preferences.longBreakMinutes}
            isRunning={isRunning}
            zenMode={zenMode}
            isMiniOpen={isMiniOpen}
            technique={user.elementInfo.technique}
            expectedExp={expectedExp}
            onQuarterChange={handleQuarterChange}
            onExpiredChange={handleExpiredChange}
          />

          {pendingStudySelection && !activeSession && (
            <div className="planner-progress-box" style={{ marginTop: 12 }}>
              <div className="row-wrap" style={{ justifyContent: "space-between", gap: 8 }}>
                <strong>Đã chọn từ Học Phủ cho phiên kế tiếp</strong>
                <span className="exam-code-badge font-mono">{pendingStudySelection.subjectCode}</span>
              </div>
              {pendingStudySelection.goalText && <p className="planner-slot-goal">{pendingStudySelection.goalText}</p>}
              <small className="academy-muted">{plannedMinutes} phút · Hoàn thành phiên này sẽ cộng thời gian vào Độ thuần thục của môn/công pháp đã chọn.</small>
            </div>
          )}

          {(() => {
            const doneCount = Math.max(0, Math.round(user.totalCompletedSessions || 0));
            const cyclePos = doneCount % 4;
            return (
              <div
                className="pomo-cycle-bar"
                title="Chu kỳ Pomodoro chuẩn: 4 phiên tập trung rồi nghỉ dài. Phím tắt: Space bắt đầu/tạm dừng, 1/2/3 đổi chế độ."
              >
                <span className="pomo-cycle-dots" aria-label={`Chu kỳ ${cyclePos}/4 phiên`}>
                  {[0, 1, 2, 3].map((i) => (
                    <i
                      key={i}
                      className={i < cyclePos ? "pomo-dot is-done" : "pomo-dot"}
                    />
                  ))}
                </span>
                <span className="pomo-cycle-text">
                  Chu kỳ {cyclePos}/4
                  {cyclePos === 0 && doneCount > 0 ? " · Nên nghỉ dài" : ""}
                </span>
              </div>
            );
          })()}

          {/* Center Frame: Thiên Đạo Ban Thánh Ngôn Hôm Nay (stays until 00:00 new day) */}
          {(activeDailyQuote || user.isThienDao) && (
            <div className="td-daily-quote-slot" id="thien-dao-daily-quote">
              {quoteEditorOpen && user.isThienDao ? (
                <form className="td-daily-quote-editor" onSubmit={handleSaveDailyQuote}>
                  <div className="td-daily-quote-editor-head">
                    <span className="td-daily-quote-kicker">
                      <Quote size={13} />
                      Ban Thánh Ngôn Thiên Đạo Hôm Nay
                    </span>
                    <button
                      type="button"
                      className="btn-icon"
                      onClick={() => setQuoteEditorOpen(false)}
                      aria-label="Đóng"
                    >
                      <X size={14} />
                    </button>
                  </div>
                  <textarea
                    className="input td-daily-quote-textarea"
                    rows={2}
                    maxLength={260}
                    placeholder="Viết câu nói (quote) Thiên Đạo ban xuống — lưu giữ cố định tới 00:00 ngày mới..."
                    value={quoteDraft}
                    onChange={(e) => setQuoteDraft(e.target.value)}
                    autoFocus
                  />
                  <div className="td-daily-quote-editor-actions">
                    <span className="td-daily-quote-charcount">
                      {quoteDraft.trim().length}/260 • Giữ đến 00:00 ngày mới
                    </span>
                    <div className="row-wrap" style={{ gap: 6 }}>
                      {activeDailyQuote && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          disabled={quoteSaving}
                          onClick={handleClearDailyQuote}
                        >
                          <Trash2 size={13} />
                          Thu Hồi
                        </button>
                      )}
                      <button
                        type="submit"
                        className="btn btn-gold btn-sm"
                        disabled={quoteSaving || !quoteDraft.trim()}
                      >
                        <Sparkles size={13} />
                        Ban Xuống
                      </button>
                    </div>
                  </div>
                </form>
              ) : activeDailyQuote ? (
                <div className="td-daily-quote-card">
                  <div className="td-daily-quote-kicker">
                    <span aria-hidden="true">✦</span>
                    <span>Thánh Ngôn Thiên Đạo</span>
                    <span aria-hidden="true">✦</span>
                  </div>
                  <blockquote className="td-daily-quote-text font-serif">
                    “{activeDailyQuote.message}”
                  </blockquote>
                  <div className="td-daily-quote-meta">
                    — {activeDailyQuote.author} • Lưu giữ tới 00:00 ngày mới
                  </div>
                  {user.isThienDao && (
                    <button
                      type="button"
                      className="td-daily-quote-edit-btn"
                      title="Sửa hoặc thu hồi Thánh Ngôn hôm nay"
                      onClick={() => {
                        setQuoteDraft(activeDailyQuote.message);
                        setQuoteEditorOpen(true);
                      }}
                    >
                      <Pencil size={12} />
                      <span>Sửa</span>
                    </button>
                  )}
                </div>
              ) : (
                user.isThienDao && (
                  <button
                    type="button"
                    className="td-daily-quote-trigger"
                    onClick={() => {
                      setQuoteDraft("");
                      setQuoteEditorOpen(true);
                    }}
                  >
                    <Quote size={14} />
                    <span>✦ Ban Thánh Ngôn Thiên Đạo Hôm Nay (giữ đến qua ngày mới)</span>
                  </button>
                )
              )}
            </div>
          )}

          {!isRunning && mode === "SHORT_BREAK" && (
            <div className="preset-row" aria-label="Thời gian nghỉ ngắn">
              {SHORT_BREAK_PRESETS.map((m) => (
                <button
                  key={`sb-${m}`}
                  type="button"
                  className={`preset-chip ${user.preferences.shortBreakMinutes === m ? "active" : ""}`}
                  onClick={() => void onUpdatePreferences({ shortBreakMinutes: m })}
                >
                  {m} phút
                </button>
              ))}
            </div>
          )}

          {!isRunning && mode === "LONG_BREAK" && (
            <div className="preset-row" aria-label="Thời gian nghỉ dài">
              {LONG_BREAK_PRESETS.map((m) => (
                <button
                  key={`lb-${m}`}
                  type="button"
                  className={`preset-chip ${user.preferences.longBreakMinutes === m ? "active" : ""}`}
                  onClick={() => void onUpdatePreferences({ longBreakMinutes: m })}
                >
                  {m} phút
                </button>
              ))}
            </div>
          )}

          {!isRunning && mode === "FOCUS" && (
            <div className="preset-row">
              {FOCUS_PRESETS.map((m) => (
                <button
                  key={m}
                  type="button"
                  className={`preset-chip ${plannedMinutes === m ? "active" : ""}`}
                  onClick={() => setPlannedMinutes(m)}
                  id={`preset-min-${m}`}
                >
                  {m === 1 ? "1p (Thử)" : `${m} phút`}
                </button>
              ))}
              <input
                type="number"
                min={1}
                max={180}
                className="custom-min-input font-mono"
                value={draft ?? plannedMinutes}
                onChange={(e) => {
                  const value=e.target.value;
                  setDraft(value);
                  if(value && Number.isInteger(+value) && +value>=1 && +value<=180) setPlannedMinutes(+value);
                }}
                onBlur={() => {
                  if (draft && Number.isFinite(+draft)) setPlannedMinutes(Math.min(180,Math.max(1,Math.round(+draft))));
                  setDraft(null);
                }}
                onKeyDown={e=>{if(e.key==="Enter")e.currentTarget.blur()}}
                aria-label="Số phút tùy chỉnh"
                title="Tự nhập số phút bế quan (1–180)"
              />
            </div>
          )}

          {mode === "FOCUS" && (
            <div className="focus-target-wrap">
              <button
                type="button"
                className={`focus-target-pill ${selectedTask ? "has-task" : ""}`}
                disabled={isRunning}
                onClick={() => setTaskPickerOpen((o) => !o)}
                id="active-task-select"
                aria-expanded={taskPickerOpen}
              >
                <Target size={15} className="focus-target-icon" />
                <span className="focus-target-label">
                  {selectedTask
                    ? (autoTaskId === selectedTask.id && !taskSelectionTouched ? `Tự động gắn: ${selectedTask.title}` : selectedTask.title)
                    : "Tự do tọa thiền (chọn nhiệm vụ gắn phiên...)"}
                </span>
                {selectedTask && (
                  <span className="focus-target-count font-mono">
                    {selectedTask.completedSessions}/{selectedTask.targetSessions}
                  </span>
                )}
                {!isRunning && (
                  <ChevronDown
                    size={15}
                    className={`focus-target-chev ${taskPickerOpen ? "is-open" : ""}`}
                  />
                )}
              </button>

              {taskPickerOpen && !isRunning && (
                <div className="focus-target-menu" role="listbox">
                  <button
                    type="button"
                    className={`focus-target-option ${!selectedTaskId ? "is-selected" : ""}`}
                    onClick={() => {
                      setTaskSelectionTouched(true);
                      setAutoTaskId("");
                      setSelectedTaskId("");
                      setTaskPickerOpen(false);
                    }}
                  >
                    <span>— Tự do tọa thiền (không gắn nhiệm vụ) —</span>
                  </button>
                  {todoTasks.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      className={`focus-target-option ${selectedTaskId === t.id ? "is-selected" : ""}`}
                      onClick={() => {
                        setTaskSelectionTouched(true);
                        setAutoTaskId("");
                        setSelectedTaskId(t.id);
                        setTaskPickerOpen(false);
                      }}
                    >
                      <span className="focus-target-opt-title">{t.title}</span>
                      <span className="focus-target-opt-meta font-mono">
                        {t.completedSessions}/{t.targetSessions} phiên
                      </span>
                    </button>
                  ))}
                  {todoTasks.length === 0 && (
                    <div className="focus-target-empty">
                      Chưa có nhiệm vụ nào — thêm ở tab Nhiệm Vụ bên phải!
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="altar-controls">
            {!isRunning ? (
              <button
                type="button"
                className="btn btn-primary altar-start-btn"
                onClick={handleStart}
                disabled={busy || selectedTaskId.startsWith("temp_task_")}
                id="btn-start-session"
              >
                <Play size={18} />
                {mode === "FOCUS"
                  ? "Bắt Đầu Bế Quan"
                  : mode === "LONG_BREAK"
                  ? "Bắt Đầu Tĩnh Dưỡng"
                  : "Bắt Đầu Điều Tức"}
              </button>
            ) : (
              <><button type="button" className="btn btn-gold" disabled={busy||timerExpired||activeSession?.id.startsWith("temp_")} id="pause16" onClick={pause}>{activeSession?.pausedAt?"Tiếp tục":"Tạm dừng"}</button>
              <button
                type="button"
                className="btn btn-secondary altar-start-btn"
                onClick={requestCancel}
                disabled={busy || timerExpired || !!activeSession?.id.startsWith("temp_")}
                id="btn-cancel-session"
              >
                <Square size={16} />
                {activeSession?.id.startsWith("temp_") ? "Đang khai trận…" : busy ? "Đang xuất quan…" : "Xuất Quan Sớm (Hủy)"}
              </button></>
            )}
            {onOpenMiniTimer && (
              <button
                type="button"
                className={`btn ${isMiniOpen ? "btn-secondary" : "btn-ghost"}`}
                onClick={onOpenMiniTimer}
                id="btn-altar-mini-timer"
                title="Mở / đóng cửa sổ đồng hồ nổi luôn hiển thị trên mọi tab"
              >
                <PictureInPicture2 size={16} />
                {isMiniOpen ? "Đóng thu nhỏ" : "Thu nhỏ"}
              </button>
            )}
            <button
              type="button"
              className={`btn ${notifyEnabled ? "btn-secondary" : "btn-ghost"}`}
              onClick={() => void toggleDesktopNotify()}
              id="btn-altar-notify"
              aria-pressed={notifyEnabled}
              title={notifyEnabled ? "Đang bật thông báo khi hết giờ" : "Bật thông báo trình duyệt khi hoàn thành phiên"}
            >
              {notifyEnabled ? <Bell size={15} /> : <BellOff size={15} />}
              <span>{notifyEnabled ? "Báo xong" : "Thông báo"}</span>
            </button>
          </div>

          {/* Active YouTube Audio Player (audio-only strip, hides video thumbnail) */}
          {(() => {
            if (activeLocalSoundId) return null;
            const activeCustom = (user.preferences.customSounds || []).find(
              (s) => s.id === user.preferences.ambientMode
            );
            const ytId = activeCustom ? extractYouTubeId(activeCustom.url) : null;
            if (!activeCustom || !ytId) return null;
            return (
              <div className="yt-player-bar" style={{ marginBottom: 16 }}>
                <div className="yt-player-head" style={{ borderBottom: "none" }}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                    <span className="audio-eq-bars" aria-hidden="true">
                      <i />
                      <i />
                      <i />
                      <i />
                    </span>
                    Đang phát: <strong>{activeCustom.name}</strong>
                  </span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => onUpdatePreferences({ ambientMode: "silent" })}
                  >
                    Tắt nhạc
                  </button>
                </div>
              </div>
            );
          })()}

          <div className="altar-footer-bar">
            <div className="altar-audio-dock">
              <button
                type="button"
                className={`btn btn-sm ${user.preferences.soundEnabled ? "btn-secondary" : "btn-ghost"}`}
                onClick={() => {
                  const next = !user.preferences.soundEnabled;
                  if (next) audioEngine.playBell("start");
                  onUpdatePreferences({ soundEnabled: next });
                }}
                id="btn-toggle-bell"
                title="Bật/tắt chuông thiền khi bắt đầu & kết thúc"
              >
                {user.preferences.soundEnabled ? (
                  <Volume2 size={14} />
                ) : (
                  <VolumeX size={14} />
                )}
                Chuông: {user.preferences.soundEnabled ? "Bật" : "Tắt"}
              </button>

              <button
                type="button"
                className={`btn btn-sm ${
                  !activeLocalSoundId && user.preferences.ambientMode === "rain"
                    ? "btn-jade"
                    : "btn-ghost"
                }`}
                onClick={() => {
                  setActiveLocalSoundId(null);
                  const next =
                    user.preferences.ambientMode === "rain" ? "silent" : "rain";
                  audioEngine.setAmbient(next);
                  onUpdatePreferences({ ambientMode: next });
                }}
                id="btn-ambient-rain"
              >
                <CloudRain size={14} />
                Mưa rừng
              </button>

              <button
                type="button"
                className={`btn btn-sm ${
                  !activeLocalSoundId && user.preferences.ambientMode === "wind"
                    ? "btn-jade"
                    : "btn-ghost"
                }`}
                onClick={() => {
                  setActiveLocalSoundId(null);
                  const next =
                    user.preferences.ambientMode === "wind" ? "silent" : "wind";
                  audioEngine.setAmbient(next);
                  onUpdatePreferences({ ambientMode: next });
                }}
                id="btn-ambient-wind"
              >
                <Wind size={14} />
                Gió núi
              </button>

              <button
                type="button"
                className={`btn btn-sm ${showSoundDrawer ? "btn-secondary" : "btn-ghost"}`}
                onClick={() => setShowSoundDrawer((v) => !v)}
                id="btn-toggle-sound-drawer"
              >
                <Music size={14} />
                Âm luật ({(user.preferences.customSounds || []).length + localSounds.length})
              </button>
            </div>

            <div className="altar-status-hint">
              {isAmbientPlaying ? (
                <span className="ambient-live-pill">
                  <span className="audio-eq-bars" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                    <i />
                  </span>
                  <span>Đang phát nhạc nền</span>
                </span>
              ) : (
                <span className="kbd-hint-strip" title="Phím tắt: 1/2/3 đổi chế độ, F vào Tĩnh Tâm">
                  <kbd>1</kbd>
                  <kbd>2</kbd>
                  <kbd>3</kbd> đổi phiên · <kbd>F</kbd> Tĩnh Tâm
                </span>
              )}
            </div>
          </div>

          <ExamCountdownBar
            key={user.id}
            userId={user.id}
            today={todayVnKey}
            savedDeadlines={user.preferences.examDeadlines}
            savedEnrolledCoursesText={user.preferences.enrolledCoursesText}
            onPersistDeadlines={handlePersistDeadlines}
          />

          {showSoundDrawer && (
            <div
              className="stack-md"
              style={{
                width: "100%",
                marginTop: 16,
                paddingTop: 16,
                borderTop: "1px solid var(--border-subtle)",
                textAlign: "left",
              }}
            >
              <div className="row-wrap" style={{ justifyContent: "space-between" }}>
                <strong style={{ fontSize: "0.92rem" }}>Kho Âm Luật Tùy Chỉnh (Hỗ trợ YouTube & MP3)</strong>
                <label className="row-wrap" style={{ fontSize: "0.82rem", color: "var(--text-secondary)" }}>
                  <span>Âm lượng: {Math.round((user.preferences.ambientVolume ?? 0.6) * 100)}%</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round((user.preferences.ambientVolume ?? 0.6) * 100)}
                    onChange={(e) => {
                      const v = Number(e.target.value) / 100;
                      audioEngine.setVolume(v);
                      onUpdatePreferences({ ambientVolume: v });
                    }}
                    style={{ width: 110 }}
                  />
                </label>
              </div>

              {/* Local audio file picker */}
              <div className="row-wrap">
                <input
                  ref={localAudioInputRef}
                  type="file"
                  accept="audio/*"
                  multiple
                  style={{ display: "none" }}
                  onChange={(e) => {
                    const files = Array.from(e.target.files || []);
                    if (files.length === 0) return;
                    const added = files.map((file) => {
                      const blobUrl = URL.createObjectURL(file);
                      localSoundUrlsRef.current.push(blobUrl);
                      return {
                        id: `local_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                        name: file.name.replace(/\.[^/.]+$/, ""),
                        url: blobUrl,
                      };
                    });
                    setLocalSounds((prev) => [...prev, ...added]);
                    setActiveLocalSoundId(added[0].id);
                    if (user.preferences.ambientMode !== "silent") {
                      void onUpdatePreferences({ ambientMode: "silent" });
                    }
                    audioEngine.setAmbient(added[0].id, added[0].url);
                    onNotify(`Đang phát "${added[0].name}" (lặp vô hạn khi bế quan).`);
                    if (localAudioInputRef.current) localAudioInputRef.current.value = "";
                  }}
                />
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => localAudioInputRef.current?.click()}
                  id="btn-upload-local-sound"
                >
                  <Upload size={14} />
                  Chọn file nhạc từ máy (.mp3 / .wav / .ogg)
                </button>
              </div>

              {/* Add persistent YouTube or direct MP3 URL */}
              <form
                className="row-wrap"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const url = newSoundUrl.trim();
                  if (!url) return;
                  const ytId = extractYouTubeId(url);
                  const name = (
                    newSoundName.trim() ||
                    (ytId ? "Nhạc YouTube Cổ Phong" : "Âm Thanh Tùy Chỉnh")
                  ).slice(0, 40);
                  const item = {
                    id: `snd_${Date.now()}`,
                    name,
                    url,
                  };
                  const nextList = [...(user.preferences.customSounds || []), item];
                  setActiveLocalSoundId(null);
                  audioEngine.setAmbient(item.id, item.url);
                  await onUpdatePreferences({
                    customSounds: nextList,
                    ambientMode: item.id,
                  });
                  setNewSoundName("");
                  setNewSoundUrl("");
                  onNotify(
                    ytId
                      ? `Đã lưu & mở trình phát YouTube "${item.name}"!`
                      : `Đã thêm & đang phát "${item.name}"!`
                  );
                }}
              >
                <input
                  className="input"
                  style={{ flex: "1 1 140px" }}
                  placeholder="Tên bài (vd: Cổ Cầm Thiền)"
                  value={newSoundName}
                  onChange={(e) => setNewSoundName(e.target.value)}
                />
                <input
                  className="input"
                  style={{ flex: "2 1 220px" }}
                  placeholder="Dán link YouTube (youtube.com / youtu.be) hoặc .mp3"
                  value={newSoundUrl}
                  onChange={(e) => setNewSoundUrl(e.target.value)}
                  required
                />
                <button type="submit" className="btn btn-primary btn-sm" id="btn-add-url-sound">
                  <Plus size={14} />
                  Lưu & Phát
                </button>
              </form>

              {/* List of added sounds */}
              <div className="stack-sm">
                {localSounds.map((s) => {
                  const playing = activeLocalSoundId === s.id;
                  return (
                    <div key={s.id} className={`list-item ${playing ? "selected" : ""}`}>
                      <div className="list-item-main">
                        <div className="list-item-title">{s.name}</div>
                        <div className="list-item-sub">File từ máy tính (phiên hiện tại)</div>
                      </div>
                      <div className="row-wrap" style={{ gap: 6 }}>
                        <button
                          type="button"
                          className={`btn btn-sm ${playing ? "btn-jade" : "btn-ghost"}`}
                          onClick={() => {
                            if (playing) {
                              setActiveLocalSoundId(null);
                              audioEngine.stopAmbient();
                            } else {
                              setActiveLocalSoundId(s.id);
                              audioEngine.setAmbient(s.id, s.url);
                            }
                          }}
                        >
                          {playing ? "Đang phát (Tắt)" : "Phát"}
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => {
                            if (playing) {
                              setActiveLocalSoundId(null);
                              audioEngine.stopAmbient();
                            }
                            setLocalSounds((prev) => prev.filter((x) => x.id !== s.id));
                          }}
                          title="Xóa"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })}

                {(user.preferences.customSounds || []).map((s) => {
                  const playing = !activeLocalSoundId && user.preferences.ambientMode === s.id;
                  return (
                    <div key={s.id} className={`list-item ${playing ? "selected" : ""}`}>
                      <div className="list-item-main">
                        <div className="list-item-title">{s.name}</div>
                        <div className="list-item-sub" style={{ wordBreak: "break-all" }}>
                          Link đã lưu · {s.url.slice(0, 52)}
                          {s.url.length > 52 ? "..." : ""}
                        </div>
                      </div>
                      <div className="row-wrap" style={{ gap: 6 }}>
                        <button
                          type="button"
                          className={`btn btn-sm ${playing ? "btn-jade" : "btn-ghost"}`}
                          onClick={() => {
                            setActiveLocalSoundId(null);
                            if (playing) {
                              audioEngine.stopAmbient();
                              onUpdatePreferences({ ambientMode: "silent" });
                            } else {
                              audioEngine.setAmbient(s.id, s.url);
                              onUpdatePreferences({ ambientMode: s.id });
                            }
                          }}
                        >
                          {playing ? "Đang phát (Tắt)" : "Phát"}
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => {
                            const nextList = (user.preferences.customSounds || []).filter(
                              (x) => x.id !== s.id
                            );
                            if (playing) audioEngine.stopAmbient();
                            onUpdatePreferences({
                              customSounds: nextList,
                              ambientMode: playing ? "silent" : user.preferences.ambientMode,
                            });
                          }}
                          title="Xóa"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })}

                {localSounds.length === 0 && (user.preferences.customSounds || []).length === 0 && (
                  <p className="list-item-sub">
                    Chưa có âm thanh tùy chỉnh nào. Hãy chọn file <code>.mp3/.wav</code> từ máy hoặc dán link nhạc cổ phong để phát lặp khi bế quan!
                  </p>
                )}
              </div>
            </div>
          )}
        </section>

        {/* Right: Unified 3-Tab Companion Sanctuary Panel (Hidden in Zen Focus Mode) */}
        {!zenMode && (
          <aside className="surface companion-panel" aria-label="Bảng Đồng Hành Tu Luyện">
            <DailyVow key={user.id} user={user} today={todayVnKey}/>
            <div className="companion-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={sideTab === "tasks"}
                className={`companion-tab ${sideTab === "tasks" ? "active" : ""}`}
                onClick={() => setSideTab("tasks")}
                id="side-tab-tasks"
              >
                <ListChecks size={15} />
                <span>Nhiệm Vụ</span>
                <span className="companion-tab-count font-mono">{todoTasks.length}</span>
              </button>
              <button type="button" role="tab" aria-selected={sideTab==="journal"} className={`companion-tab ${sideTab==="journal"?"active":""}`} onClick={()=>setSideTab("journal")} id="side-tab-journal">Nhật ký</button>
              <button
                type="button"
                role="tab"
                aria-selected={sideTab === "stats"}
                className={`companion-tab ${sideTab === "stats" ? "active" : ""}`}
                onClick={() => setSideTab("stats")}
                id="side-tab-stats"
              >
                <BarChart3 size={15} />
                <span>Thống kê</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={sideTab === "fellows"}
                className={`companion-tab ${sideTab === "fellows" ? "active" : ""}`}
                onClick={() => setSideTab("fellows")}
                id="side-tab-fellows"
              >
                <span className="live-emerald-dot" aria-hidden="true" />
                <Users size={15} />
                <span>Bế Quan</span>
                <span className="companion-tab-count font-mono">{liveFellowsCount}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={sideTab === "leaderboard"}
                className={`companion-tab ${sideTab === "leaderboard" ? "active" : ""}`}
                onClick={() => setSideTab("leaderboard")}
                id="side-tab-leaderboard"
              >
                <Trophy size={15} />
                <span>Thiên Kiêu</span>
              </button>
            </div>

            <div key={sideTab} className="companion-body">
              {sideTab==="journal" && <Journal today={todayVnKey} revision={[user.totalFocusMinutes,...tasks.map(t=>t.id+t.status)].join("|")}/>}
              {sideTab === "stats" && (
                <ProgressStatsPanel
                  userId={user.id}
                  today={todayVnKey}
                  revision={`${user.totalFocusMinutes}|${user.totalCompletedSessions}`}
                  streakDays={user.streakDays}
                  currentExp={user.currentExp}
                  realmName={user.realm.fullName}
                  totalFocusMinutes={user.totalFocusMinutes}
                  totalCompletedSessions={user.totalCompletedSessions}
                  compact
                />
              )}
              {sideTab === "tasks" && (
                <div className="stack-md">
                  <div className="companion-subhead">
                    <div>
                      <h2>Tông Môn Nhiệm Vụ</h2>
                      <p className="surface-subtitle">
                        Nhấn vào nhiệm vụ để gắn trực tiếp vào phiên bế quan
                      </p>
                    </div>
                  </div>

                  <Planner today={todayVnKey} tasks={tasks} onSave={handlePlannerSave}/>
                  <form onSubmit={handleAddTask} className="task-add-bar">
                    <input
                      id="input-new-task"
                      className="input"
                      style={{ flex: 1, minWidth: 140 }}
                      placeholder="Thêm mục tiêu cần tập trung..."
                      value={newTaskTitle}
                      onChange={(e) => setNewTaskTitle(e.target.value)}
                    />
                    <input
                      type="number"
                      min={1}
                      max={20}
                      className="custom-min-input font-mono"
                      value={newTaskTarget}
                      onChange={(e) =>
                        setNewTaskTarget(Math.max(1, Number(e.target.value) || 1))
                      }
                      title="Dự kiến số phiên Pomodoro"
                      aria-label="Số phiên dự kiến"
                    />
                    <button
                      type="submit"
                      className="btn btn-primary btn-sm"
                      id="btn-add-task"
                    >
                      <Plus size={15} />
                      Thêm
                    </button>
                  </form>

                  <div className="stack-sm companion-scroll">
                    {todoTasks.length === 0 && doneTasks.length === 0 && (
                      <div className="companion-empty">
                        <Target size={24} opacity={0.45} />
                        <p>Chưa có nhiệm vụ nào. Hãy thêm một mục tiêu để tập trung bế quan!</p>
                      </div>
                    )}

                    {todoTasks.map((t) => {
                      const isAttached = selectedTaskId === t.id;
                      const pipCount = Math.min(8, Math.max(1, t.targetSessions));
                      const filledPips = Math.min(pipCount, t.completedSessions);
                      return (
                        <div
                          key={t.id}
                          className={`task-card-row ${isAttached ? "is-attached" : ""}`}
                        >
                          <div
                            className="task-card-main"
                            onClick={() => !isRunning && setSelectedTaskId(isAttached ? "" : t.id)}
                            title={isAttached ? "Nhấn để bỏ gắn" : "Nhấn để gắn vào phiên bế quan"}
                          >
                            <div className="task-card-title-row">
                              <span className="list-item-title">{t.title}</span>
                              {isAttached && (
                                <span className="task-attached-badge">Đang gắn</span>
                              )}
                            </div>
                            {t.category?.includes(" · ") && <small className="plan-tag">{t.category}</small>}
                            <div className="task-pips-row">
                              <div className="task-pips" aria-hidden="true">
                                {Array.from({ length: pipCount }).map((_, idx) => (
                                  <span
                                    key={idx}
                                    className={`task-pip ${idx < filledPips ? "is-done" : ""}`}
                                  />
                                ))}
                              </div>
                              <span className="task-pips-label font-mono">
                                {t.completedSessions}/{t.targetSessions} phiên
                              </span>
                            </div>
                          </div>
                          <div className="row-wrap" style={{ gap: 4, flexShrink: 0 }}>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm icon-only-btn"
                              onClick={() => handleToggleTask(t)}
                              title="Đánh dấu hoàn thành"
                            >
                              <CheckCircle2 size={15} />
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm icon-only-btn"
                              onClick={() => handleDeleteTask(t.id)}
                              title="Xóa nhiệm vụ"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      );
                    })}

                    {doneTasks.length > 0 && (
                      <div className="task-done-divider">
                        <span>Đã hoàn thành ({doneTasks.length})</span>
                      </div>
                    )}

                    {doneTasks.map((t) => (
                      <div key={t.id} className="task-card-row is-done">
                        <div className="task-card-main">
                          <div
                            className="list-item-title"
                            
                          >
                            {t.title}
                          </div>
                          <div className="list-item-sub">
                            ✓ Viên mãn · {t.completedSessions} phiên
                          </div>
                        </div>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm icon-only-btn"
                          onClick={() => handleDeleteTask(t.id)}
                          title="Xóa"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {sideTab === "fellows" && (
                <div className="stack-md">
                  <div className="companion-subhead">
                    <div>
                      <h2>Đạo Hữu Đang Bế Quan</h2>
                      <p className="surface-subtitle">
                        Ưu tiên đạo hữu thật đứng đầu cùng các đồng đạo đang tĩnh tọa
                      </p>
                    </div>
                  </div>

                  <div className="stack-sm companion-scroll">
                    {(() => {
                      const list: ActiveBotItem[] = [...activeBots];
                      const selfRemainingSec = computeSessionRemainingSec(activeSession);
                      if (
                        isRunning &&
                        activeSession &&
                        !list.some((b) => b.id === user.id)
                      ) {
                        const totalSecSelf = activeSession.plannedMinutes * 60;
                        const elapsedSelf = Math.max(0, totalSecSelf - selfRemainingSec);
                        list.unshift({
                          id: user.id,
                          daoHieu: user.daoHieu,
                          sectName: user.sect?.name || "Tán Tu",
                          sectColor: user.sect?.accentColor || "#9e3226",
                          realmName: user.realm.fullName,
                          tier: user.realm.tier,
                          archetype: "REAL_USER",
                          isRealUser: true,
                          plannedMinutes: activeSession.plannedMinutes,
                          elapsedSeconds: elapsedSelf,
                          remainingSeconds: selfRemainingSec,
                          activityText: activeSession.task
                            ? `Đang bế quan: ${activeSession.task.title}`
                            : "Đang tọa thiền hấp thu linh khí",
                        });
                      }
                      list.sort(
                        (a, b) => Number(Boolean(b.isRealUser)) - Number(Boolean(a.isRealUser))
                      );

                      return list.slice(0, 8).map((bot) => {
                        const totalBotSec = bot.plannedMinutes * 60;
                        const isMe = bot.id === user.id;
                        const liveElapsed = isMe
                          ? Math.max(0, totalBotSec - selfRemainingSec)
                          : (bot.elapsedSeconds + botTickSec) % totalBotSec;
                        const liveRem = Math.max(0, totalBotSec - liveElapsed);
                        const pct = Math.min(100, Math.round((liveElapsed / totalBotSec) * 100));
                        const bMm = String(Math.floor(liveRem / 60)).padStart(2, "0");
                        const bSs = String(liveRem % 60).padStart(2, "0");
                        const initial = (bot.daoHieu || "Đ").trim().charAt(0).toUpperCase();
                        return (
                          <div
                            key={bot.id}
                            className={`fellow-card ${bot.isRealUser ? "is-real" : ""}`}
                          >
                            <div
                              className="fellow-seal-avatar font-serif"
                              style={{
                                borderColor: bot.sectColor,
                                color: bot.sectColor,
                              }}
                              aria-hidden="true"
                            >
                              {initial}
                            </div>
                            <div className="fellow-card-body">
                              <div className="fellow-card-top">
                                <div className="bot-name-line">
                                  <strong style={{ fontSize: "0.88rem" }}>{bot.daoHieu}</strong>
                                  {isMe ? (
                                    <span className="tag">Bạn</span>
                                  ) : bot.isRealUser ? (
                                    <span className="tag">Thật</span>
                                  ) : null}
                                  <span className="tag">{bot.realmName}</span>
                                </div>
                                <span className="fellow-timer-pill font-mono">
                                  {bMm}:{bSs}
                                </span>
                              </div>
                              <div className="list-item-sub">
                                {bot.sectName} · {bot.activityText}
                              </div>
                              <div className="bot-progress-bar">
                                <div
                                  className="bot-progress-fill"
                                  style={{ width: `${pct}%`, background: bot.sectColor }}
                                />
                              </div>
                            </div>
                          </div>
                        );
                      });
                    })()}
                  </div>
                </div>
              )}

              {sideTab === "leaderboard" && (
                <div className="stack-md">
                  <div className="companion-subhead">
                    <div>
                      <h2>Thiên Kiêu Bảng</h2>
                      <p className="surface-subtitle">
                        Bảng vàng cao thủ tu luyện ({cultivatorLeaderboard.length} đạo hữu & Bot)
                      </p>
                    </div>
                  </div>

                  {/* Top 3 Podium Showcase */}
                  {cultivatorLeaderboard.length >= 3 && (
                    <div className="podium-grid">
                      {[cultivatorLeaderboard[1], cultivatorLeaderboard[0], cultivatorLeaderboard[2]].map(
                        (c) => {
                          const isFirst = c.rank === 1;
                          const isMe = c.id === user.id;
                          return (
                            <div
                              key={c.id}
                              className={`podium-card podium-rank-${c.rank} ${isMe ? "is-me" : ""}`}
                            >
                              <div className="podium-rank-badge font-mono">
                                {isFirst ? <Crown size={14} /> : `#${c.rank}`}
                              </div>
                              <div className="podium-name">{c.daoHieu}</div>
                              <div className="podium-realm">{c.realmName}</div>
                              <div className="podium-exp font-mono">
                                {c.currentExp.toLocaleString("vi-VN")} LK
                              </div>
                            </div>
                          );
                        }
                      )}
                    </div>
                  )}

                  <div className="stack-sm companion-scroll">
                    {cultivatorLeaderboard.slice(3, 10).map((c) => {
                      const isMe = c.id === user.id;
                      return (
                        <div
                          key={c.id}
                          className={`list-item ${isMe ? "selected" : ""}`}
                          style={{ padding: "8px 12px" }}
                        >
                          <div className="bot-name-line" style={{ minWidth: 0, flex: 1 }}>
                            <span
                              className="font-mono"
                              style={{
                                fontWeight: 700,
                                minWidth: 24,
                                color: "var(--text-secondary)",
                              }}
                            >
                              #{c.rank}
                            </span>
                            <span
                              className="sect-dot"
                              style={{ background: c.sectColor }}
                            />
                            <strong style={{ fontSize: "0.86rem" }}>{c.daoHieu}</strong>
                            {isMe && <span className="tag">Bạn</span>}
                          </div>
                          <div className="row-wrap" style={{ gap: 6, flexShrink: 0 }}>
                            <span className="tag">{c.realmName}</span>
                            <span
                              className="font-mono"
                              style={{ fontSize: "0.76rem", color: "var(--text-secondary)" }}
                            >
                              {c.currentExp.toLocaleString("vi-VN")}
                            </span>
                          </div>
                        </div>
                      );
                    })}

                    {/* Pin user's own rank right below if outside Top 10 */}
                    {(() => {
                      const myEntry = cultivatorLeaderboard.find((c) => c.id === user.id);
                      if (!myEntry || myEntry.rank <= 10) return null;
                      return (
                        <div
                          className="list-item selected"
                          style={{
                            padding: "9px 12px",
                            marginTop: 4,
                            borderColor: "var(--accent-gold)",
                          }}
                        >
                          <div className="bot-name-line" style={{ minWidth: 0, flex: 1 }}>
                            <span className="font-mono" style={{ fontWeight: 700, minWidth: 26 }}>
                              #{myEntry.rank}
                            </span>
                            <span
                              className="sect-dot"
                              style={{ background: myEntry.sectColor }}
                            />
                            <strong style={{ fontSize: "0.88rem" }}>{myEntry.daoHieu}</strong>
                            <span className="tag">Hạng của bạn</span>
                          </div>
                          <div className="row-wrap" style={{ gap: 6, flexShrink: 0 }}>
                            <span className="tag">{myEntry.realmName}</span>
                            <span className="font-mono" style={{ fontSize: "0.78rem" }}>
                              {myEntry.currentExp.toLocaleString("vi-VN")}
                            </span>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                </div>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
