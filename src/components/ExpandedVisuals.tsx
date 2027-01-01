"use client";
import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  Map as MapIcon,
  AudioLines,
  BookOpen,
  Mountain,
  Camera,
  Drama,
  Gem,
  PawPrint,
  Sparkles,
  X,
} from "lucide-react";
import dynamic from "next/dynamic";
import { REALMS, SPIRIT_ELEMENTS, getVietnamDateKey } from "@/lib/realms";
import type { UserProfile, FocusSessionItem } from "@/lib/types";
import { adapt, load, totals, type Entry, type Subject, type Study } from "@/lib/study16";
import { audio16, mixDefault, tone16 } from "@/lib/sound16";
import { PointerPicker, CursorStatusLine, applyPointer } from "./Figures";
import { CompanionSprite } from "./CompanionSprite";
import { gallery, accessible } from "./gallery";
import { warm } from "./cursor16";
import {
  SPIRIT_BEASTS,
  getSpiritBeast,
  isSpiritBeastArt,
  isSpiritBeastUnlocked,
} from "@/lib/spiritBeasts";
import { SpiritBeastMotion } from "./SpiritBeastMotion";
import { ProgressStatsPanel } from "./ProgressStatsPanel";
import { SubjectBadgeIcon } from "./SubjectBadgeIcon";
import type { ExamDeadlineItem } from "@/lib/realms";

const NOTE_PROMPTS = [
  "Đã học được gì?",
  "Điểm chưa hiểu",
  "Mục tiêu tiếp theo",
] as const;

/**
 * Isolated lag-free knowledge journal editor: keeps instant local state per keystroke
 * and debounces syncing back to parent state / localStorage so typing is 0ms smooth.
 */
const KnowledgeJournalEditor = React.memo(function KnowledgeJournalEditor({
  noteId,
  initialValues,
  onCommit,
}: {
  noteId: string;
  initialValues: string[];
  onCommit: (noteId: string, values: string[]) => void;
}) {
  const [vals, setVals] = useState<[string, string, string]>(() => [
    initialValues[0] || "",
    initialValues[1] || "",
    initialValues[2] || "",
  ]);
  const textareaRefs = useRef<Array<HTMLTextAreaElement | null>>([]);
  useEffect(() => {
    const compact = window.innerWidth <= 540;
    const minHeight = compact ? 185 : 220;
    const maxRatio = compact ? 0.5 : 0.56;
    const maxHeight = Math.max(minHeight, Math.floor(window.innerHeight * maxRatio));
    textareaRefs.current.forEach((field) => {
      if (!field) return;
      field.style.height = "auto";
      const nextHeight = Math.min(Math.max(field.scrollHeight, minHeight), maxHeight);
      field.style.height = `${nextHeight}px`;
      field.style.overflowY = field.scrollHeight > maxHeight ? "auto" : "hidden";
    });
  }, [vals]);
  const latestRef = useRef<[string, string, string]>(vals);
  const dirtyRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const noteIdRef = useRef(noteId);

  // Flush any pending draft if noteId changes or component unmounts
  useEffect(() => {
    noteIdRef.current = noteId;
    const next: [string, string, string] = [
      initialValues[0] || "",
      initialValues[1] || "",
      initialValues[2] || "",
    ];
    setVals(next);
    latestRef.current = next;
    dirtyRef.current = false;
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      if (dirtyRef.current) {
        dirtyRef.current = false;
        onCommit(noteIdRef.current, [...latestRef.current]);
      }
    };
  }, [noteId]); // eslint-disable-line react-hooks/exhaustive-deps

  function handleChange(index: number, value: string) {
    const next: [string, string, string] = [...latestRef.current] as [string, string, string];
    next[index] = value;
    latestRef.current = next;
    dirtyRef.current = true;
    setVals(next);

    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      if (dirtyRef.current) {
        dirtyRef.current = false;
        onCommit(noteIdRef.current, [...latestRef.current]);
      }
    }, 320);
  }

  function flushNow() {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (dirtyRef.current) {
      dirtyRef.current = false;
      onCommit(noteIdRef.current, [...latestRef.current]);
    }
  }

  return (
    <div className="knowledge-journal-editor">
      {NOTE_PROMPTS.map((label, i) => (
        <label className="knowledge-journal-field" key={label}>
          {label}
          <textarea
            ref={(field) => { textareaRefs.current[i] = field; }}
            className="knowledge-journal-textarea"
            rows={7}
            maxLength={2500}
            value={vals[i]}
            onChange={(e) => handleChange(i, e.target.value)}
            onBlur={flushNow}
          />
        </label>
      ))}
    </div>
  );
});

function CursorSample({art, px}: {art:string; px:number}) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const asset = warm(art, String(px));
    let live = true;
    const show = () => {
      if (live) node.style.backgroundImage = 'url("' + asset.image.src + '")';
    };
    if (asset.ready) show();
    else void asset.decoded.then(show, () => {
      if (live) node.textContent = "Lỗi ảnh";
    });
    return () => { live = false; node.style.backgroundImage = ""; node.textContent = ""; };
  }, [art, px]);
  return <i ref={ref} aria-hidden style={{width:px,height:px}} />;
}

const Cinema = dynamic(() => import("./Cinema16").then((m) => m.Cinema16), {
  ssr: false,
});
const menu = [
  "Tiên đồ",
  "Động phủ",
  "Pháp bảo",
  "Đồng hành",
  "Học phủ",
  "Thiên âm",
  "Thiên kiếp",
];
const icons = [MapIcon, Mountain, Gem, PawPrint, BookOpen, AudioLines, Drama];
const scenery = (n: number) => "url('/images/realms/realm-" + n + ".webp')";
const regions = Array.from({ length: 10 }, (_, i) =>
  REALMS.filter((r) => r.majorIndex === i + 1),
);
const lands = [
  "Linh Sơn",
  "Trúc Lâm",
  "Hàn Băng Động",
  "Tinh Hà",
  "Thượng Cổ Di Tích",
];
const relics = [
  ["劍", "Thanh Vân Kiếm", 60, "Kiếm quang dẫn lối"],
  ["珠", "Hải Nguyệt Châu", 300, "Lưu giữ ánh trăng"],
  ["燈", "Trường Minh Đăng", 600, "Giữ lửa đạo tâm"],
] as const;
const rootNames = ["Mộc", "Kim", "Thủy", "Hỏa", "Thổ"];
const colors = ["#71d69b", "#e8c46d", "#76d9ff", "#ff896b", "#d9ae83"];
const levels = ["low", "medium", "high", "ultra"];
const library = ["C++", "Giải tích", "English", "Nghiên cứu khoa học"].map(
  (name, i) => ({ id: "dao" + i, name }),
);
type Deadline = { id: string; name: string; date: string; done: boolean };
const defaults = {
  quality: "auto",
  scene: "realm",
  weather: "auto",
  element: "Thủy",
  artifact: "none",
  place: 1,
  title: "",
  subject: "",
  subjects: library as Subject[],
  goal: 60,
  tasks: [] as Deadline[],
  notes: {} as Record<string, string[]>,
  mix: mixDefault,
  flash: true,
  camera: true,
  motion: true,
  ceremony: true,
  trim: "",
};

function normalizeSubjectAlias(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .trim()
    .toLocaleLowerCase("vi")
    .replace(/\s+/g, "");
}

function isOpaqueSubjectKey(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value) ||
    /^(?:crs|course|subject)[_-][a-z0-9_-]{6,}$/i.test(value);
}

function mergeSubjectLists(...sources: unknown[]): Subject[] {
  const byId = new Map<string, Subject>();
  for (const source of sources) {
    if (!Array.isArray(source)) continue;
    for (const value of source) {
      if (!value || typeof value !== "object") continue;
      const item = value as Record<string, unknown>;
      const id = typeof item.id === "string" ? item.id.trim() : "";
      const name = typeof item.name === "string" ? item.name.trim() : "";
      if (!id || !name) continue;
      const previous = byId.get(id);
      byId.set(id, {
        id,
        name,
        ...(typeof item.archived === "boolean"
          ? { archived: item.archived }
          : previous?.archived !== undefined
            ? { archived: previous.archived }
            : {}),
      });
    }
  }
  return Array.from(byId.values());
}
function Relic({ n, rank }: { n: number; rank: number }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 120 120"
      width="90"
      height="90"
      fill="#103e4d"
      stroke={rank > 1 ? "#ffe79c" : "#aae8e7"}
      strokeWidth="2"
    >
      {Array.from({ length: rank }, (_, i) => (
        <path
          key={i}
          transform={"rotate(" + i * 30 + " 60 60)"}
          fill="none"
          opacity=".45"
          d="M60 5L115 60 60 115 5 60Z"
        />
      ))}
      {n === 0 ? (
        <g transform="rotate(33 60 60)">
          <path d="M60 6L69 28 64 76 82 72 69 84 63 81 64 104 56 104 57 81 51 84 38 72 56 76 51 28Z" />
          <path stroke="#fff" d="M60 14V78" />
        </g>
      ) : n === 1 ? (
        <>
          <circle cx="60" cy="53" r="32" fill="#1e6883" />
          <path
            d="M48 32Q22 65 67 75Q37 78 48 32M27 80Q60 97 93 80L71 97H49Z"
            fill="#cefdfb"
          />
        </>
      ) : (
        <>
          <path
            fill="#94412d"
            d="M42 27H78L91 65 76 84H44L29 65ZM34 27L60 13 86 27ZM50 84V98M60 84V109M70 84V98"
          />
          <path fill="#ffdf89" d="M60 34Q91 78 60 74Q34 74 60 34" />
        </>
      )}
    </svg>
  );
}
export function ExpandedVisuals({
  user,
  session,
  onUpdatePreferences,
  onPreview,
  onOpenThienCo,
  thienCoActive,
}: {
  user: UserProfile;
  session: FocusSessionItem | null;
  onUpdatePreferences?: (partial: Record<string, unknown>, immediate?: boolean, silent?: boolean) => Promise<void>;
  onPreview: (major: number, outcome: "success" | "fail") => void;
  onOpenThienCo?: () => void;
  thienCoActive?: boolean;
}) {
  const key = "v16." + user.id,
    realm = Math.max(1, user.realm.majorIndex),
    master = !!user.isThienDao,
    minutes = user.totalFocusMinutes;
  const [presentationAllowed, allowPresentation] = useState(false);
  const canPresent = master && presentationAllowed;
  useEffect(() => {
    if (!master) return;
    const controller = new AbortController();
    void fetch("/api/admin/presentation", { signal: controller.signal, cache: "no-store" })
      .then(response => allowPresentation(response.ok && !controller.signal.aborted))
      .catch(() => {});
    return () => controller.abort();
  }, [master, user.id]);
  const [p, set] = useState(() => {
    const old = load(
      "v15.visual." + user.id,
      {} as Partial<typeof defaults> & { ambient?: string },
    );
    const saved = load(key, {} as Partial<typeof defaults>);
    const serverTasks = Array.isArray(user.preferences.examDeadlines)
      ? user.preferences.examDeadlines
      : [];
    const localTasks = Array.isArray(saved.tasks) ? saved.tasks : [];
    const mergedTaskMap: Record<string, ExamDeadlineItem> = {};
    for (const t of localTasks) mergedTaskMap[t.id] = t;
    for (const t of serverTasks) mergedTaskMap[t.id] = t;
    const mergedTasks: ExamDeadlineItem[] = Object.values(mergedTaskMap).sort((a, b) =>
      a.date.localeCompare(b.date)
    );
    // Keep built-in, v15 and current custom subjects together. An older or partially
    // written localStorage object must never replace the subject library with null/[].
    const mergedSubjects = mergeSubjectLists(defaults.subjects, old.subjects, saved.subjects);
    return {
      ...defaults,
      ...old,
      ...saved,
      subjects: mergedSubjects,
      tasks: mergedTasks,
      goal: load("tienlo:goal:" + user.id, 60),
      mix: { ...mixDefault, land: old.ambient || "off", ...saved.mix },
    };
  });
  const [dayTime, setDayTime] = useState(() => ({
      today: getVietnamDateKey(new Date()),
      isNight: new Date().getHours() < 6 || new Date().getHours() >= 18,
    })),
    [scenic, setShot] = useState(false),
    [auto, setAuto] = useState(2),
    [panel, change] = useState(0),
    [zone, visit] = useState(realm);
  const atmosphereRef = useRef<HTMLDivElement | null>(null);
  const shot = canPresent && scenic;
  const [size, chooseSize] = useState(() => load("cursor-size." + user.id, 64));
  const [beastArt, pickBeast] = useState(() => {
    const pref = user.preferences.selectedCompanion;
    if (pref && isSpiritBeastArt(pref)) return pref;
    try {
      const saved = localStorage.getItem("guardian.v1." + user.id);
      if (saved && isSpiritBeastArt(saved)) return saved;
    } catch {
      // ignore
    }
    return SPIRIT_BEASTS[0].id;
  });
  const [beastMood, setBeastMood] = useState<"focus" | "burst">("focus");
  const [art, pick] = useState(() => {
      try {
        const stored = localStorage.getItem("guardian.v1." + user.id);
        return stored && stored.startsWith("chibi") ? stored : "chibi0";
      } catch {
        return "chibi0";
      }
    }),
    [data, receive] = useState<Study>(),
    [error, warn] = useState(""),
    [chosenDay, day] = useState(""),
    [noteID, write] = useState("");
  useEffect(() => {
    const sync = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail.owner !== user.id) return;
      chooseSize(Number(detail.size));
    };
    window.addEventListener("cursor-applied", sync);
    return () => window.removeEventListener("cursor-applied", sync);
  }, [user.id]);
  const [ceremony, show] = useState<{
      heading: string;
      desc: string;
      id?: string;
    }>(),
    [flight, fly] = useState(0);
  const ref = useRef<HTMLDialogElement>(null);
  const [visible, display] = useState(false);

  const selectedBeast = getSpiritBeast(beastArt) ?? SPIRIT_BEASTS[0];
  const beastReady = isSpiritBeastUnlocked(selectedBeast.id, minutes, master);
  const friend = gallery.find((x) => x.art === art) ?? gallery[0];
  const ready = accessible(friend.art, minutes, master);
  const update = React.useCallback(
    (partial: Partial<typeof defaults>) =>
      set((prev) => ({ ...prev, ...partial })),
    []
  );
  const updateDeadlines = React.useCallback(
    (nextTasks: ExamDeadlineItem[]) => {
      const sorted = [...nextTasks].sort((a, b) => a.date.localeCompare(b.date));
      set((prev) => ({ ...prev, tasks: sorted }));
      window.dispatchEvent(
        new CustomEvent("deadlines16", { detail: { owner: user.id, tasks: sorted } })
      );
      void onUpdatePreferences?.({ examDeadlines: sorted });
    },
    [user.id, onUpdatePreferences]
  );
  const commitJournalNote = React.useCallback((id: string, values: string[]) => {
    set((prev) => ({ ...prev, notes: { ...prev.notes, [id]: values } }));
  }, []);
  const today = dayTime.today,
    stats = useMemo(() => totals(data?.rows || [], today), [data, today]);
  useEffect(() => {
    const sync = () =>
      set((prev) => ({ ...prev, goal: load("tienlo:goal:" + user.id, 60) }));
    const syncDeadlines = (e: Event) => {
      const detail = (e as CustomEvent<{ owner?: string; tasks?: ExamDeadlineItem[] }>).detail;
      if (detail?.owner && detail.owner !== user.id) return;
      if (Array.isArray(detail?.tasks)) {
        set((prev) => {
          if (JSON.stringify(prev.tasks) === JSON.stringify(detail.tasks)) return prev;
          return { ...prev, tasks: detail.tasks! };
        });
      }
    };
    window.addEventListener("goal16", sync);
    window.addEventListener("deadlines16", syncDeadlines);
    return () => {
      window.removeEventListener("goal16", sync);
      window.removeEventListener("deadlines16", syncDeadlines);
    };
  }, [user.id]);
  const [month, selectMonth] = useState(today.slice(0, 7));
  const running =
    session?.status === "IN_PROGRESS" &&
    session.mode === "FOCUS" &&
    !session.pausedAt;
  const quality = p.quality === "auto" ? levels[auto] : p.quality;
  const weather =
    p.weather === "auto"
      ? dayTime.isNight
        ? "stars"
        : "mist"
      : p.weather;
  const zoneArt = p.scene.startsWith("land")
    ? [1, 2, 5, 9, 6][Number(p.scene.slice(4))]
    : Number(p.scene);
  const landscape =
    zoneArt > 0 && (p.scene.startsWith("land") || zoneArt <= realm)
      ? zoneArt
      : realm;
  const retreat = Number(p.scene.slice(4));
  const backdrop =
    p.scene.startsWith("land") && retreat > 0 && retreat < 5
      ? "url('/images/realms/retreat-" + retreat + ".webp')"
      : scenery(landscape);
  const element = Math.max(0, rootNames.indexOf(p.element));
  const relic = relics.findIndex(
    ([id, , need]) => p.artifact === id && (master || minutes >= need),
  );
  const rank = (min: number) =>
    1 + Number(minutes >= min * 2) + Number(minutes >= min * 5);
  const subjectNameAliases = useMemo(() => {
    const aliases = new Map<string, string>();
    const add = (alias: unknown, name: unknown) => {
      if (typeof alias !== "string" || typeof name !== "string") return;
      const key = alias.trim();
      const label = name.trim();
      if (!key || !label) return;
      aliases.set(key, label);
      aliases.set(normalizeSubjectAlias(key), label);
    };

    for (const subject of p.subjects) {
      add(subject.id, subject.name);
      add(subject.name, subject.name);
    }
    for (const course of user.preferences.gpaProfile?.courses ?? []) {
      const name = typeof course.name === "string" ? course.name.trim() : "";
      if (!name) continue;
      add(course.id, name);
      add(course.courseCode, name);
      add(name, name);
    }
    for (const slot of user.preferences.studyPlannerProfile?.sessions ?? []) {
      const name = typeof slot.courseName === "string" ? slot.courseName.trim() : "";
      if (!name) continue;
      add(slot.courseCode, name);
      add(name, name);
    }
    return aliases;
  }, [p.subjects, user.preferences.gpaProfile?.courses, user.preferences.studyPlannerProfile?.sessions]);

  const nameOf = React.useCallback((id?: string | null) => {
    const raw = typeof id === "string" ? id.trim() : "";
    if (!raw) return "Chưa phân môn";
    const normalized = normalizeSubjectAlias(raw);
    if (normalized === "chuaphanmon" || normalized === "unclassified") return "Chưa phân môn";
    const resolved = subjectNameAliases.get(raw) ?? subjectNameAliases.get(normalized);
    if (resolved) return resolved;
    return isOpaqueSubjectKey(raw) ? "Chưa phân môn" : raw;
  }, [subjectNameAliases]);
  const badges: [string, boolean, string][] = [
    ["Sơ Nhập Tiên Lộ", true, "Khởi hành"],
    ["Thập Thời Tĩnh Tâm", minutes >= 600, "10 giờ"],
    ["Bách Thời Khổ Tu", minutes >= 6000, "100 giờ"],
    ["Thất Nhật Định Tâm", user.streakDays >= 7, "Chuỗi 7 ngày"],
    ["Bách Phiên Kỷ Luật", user.totalCompletedSessions >= 100, "100 phiên"],
    [
      "Vấn Đạo",
      Object.entries(stats.subjects).some(([id, v]) => id && v >= 300),
      "5 giờ một môn",
    ],
    ["Kim Đan Chân Nhân", realm >= 3, "Kết Đan Kỳ"],
  ];
  const title =
    badges.find(([id, ok]) => ok && id === p.title)?.[0] ||
    badges[minutes >= 6000 ? 2 : minutes >= 600 ? 1 : 0][0];
  const owned = badges
    .filter((x) => x[1])
    .map((x) => x[0])
    .join("|");
  const note = data?.rows.find((x) => x.id === noteID) ?? data?.rows[0];
  const selectedDaySessions = useMemo(() => {
    const groups = new Map<string, { key: string; subject: string; minutes: number; rows: Entry[] }>();
    const selectedDate = chosenDay || today;
    for (const row of data?.rows ?? []) {
      if (row.date !== selectedDate) continue;
      const subject = nameOf(row.subject || row.code);
      const key = normalizeSubjectAlias(subject) || "chuaphanmon";
      const group = groups.get(key) ?? { key, subject, minutes: 0, rows: [] };
      group.minutes += Math.max(0, Number(row.minutes) || 0);
      group.rows.push(row);
      groups.set(key, group);
    }
    return Array.from(groups.values()).sort((a, b) =>
      b.minutes - a.minutes || a.subject.localeCompare(b.subject, "vi")
    );
  }, [data?.rows, chosenDay, today, nameOf]);
  const selected = regions[zone - 1][0];
  function open(i: number) {
    if (i === 6 && !canPresent) return;
    if (i === 3) chooseSize(load("cursor-size." + user.id, 64));
    display(true);
    change(i);
    ref.current?.showModal();
    ref.current?.scrollTo(0, 0);
  }
  function travel(i: number) {
    if (i > user.realm.majorIndex) return;
    update({ scene: String(i) });
    ref.current?.close();
    fly(11);
  }
  function preview(fail: boolean) {
    if (!canPresent) return;
    ref.current?.close();
    onPreview(zone, fail ? "fail" : "success");
  }
  useEffect(() => {
    const id = setInterval(() => {
      const now = new Date();
      const nextToday = getVietnamDateKey(now);
      const nextNight = now.getHours() < 6 || now.getHours() >= 18;
      setDayTime((prev) =>
        prev.today === nextToday && prev.isNight === nextNight
          ? prev
          : { today: nextToday, isNight: nextNight },
      );
    }, 60_000);
    return () => clearInterval(id);
  }, []);
  const latestPRef = useRef(p);
  latestPRef.current = p;
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(key, JSON.stringify(latestPRef.current));
      } catch {
        queueMicrotask(() => warn("Không thể lưu tùy chọn trên máy này."));
      }
    }, 280);
    return () => {
      clearTimeout(timer);
    };
  }, [p, key]);
  useEffect(() => {
    return () => {
      try {
        localStorage.setItem(key, JSON.stringify(latestPRef.current));
      } catch {
        // ignore
      }
    };
  }, [key]);
  useEffect(() => audio16(p.mix), [p.mix]);
  const studyLoadedRef = useRef(false);
  useEffect(() => {
    // Keep /api/study off the critical login path: load immediately when the dialog
    // opens, or lazily after idle once the dashboard has settled.
    let idleTimer: ReturnType<typeof setTimeout> | null = null;
    const ab = new AbortController();
    const runFetch = () => {
      studyLoadedRef.current = true;
      fetch("/api/study", { signal: ab.signal, cache: "no-store" })
        .then((r) => r.json())
        .then((result) => {
          if (result.owner === user.id) receive(result);
          else warn("Không đọc được sổ học.");
        })
        .catch(() => {
          if (!ab.signal.aborted) warn("Mất kết nối với Học phủ.");
        });
    };
    if (visible || studyLoadedRef.current) {
      runFetch();
    } else {
      idleTimer = setTimeout(runFetch, 4000);
    }
    return () => {
      if (idleTimer) clearTimeout(idleTimer);
      ab.abort();
    };
  }, [user.id, user.totalCompletedSessions, user.realmLevel, minutes, visible]);
  useEffect(() => {
    if (!data) return;
    try {
      const old = load<string[]>(key + ".badges", []),
        ids = owned.split("|"),
        fresh = ids.filter((id) => !old.includes(id));
      if (fresh.length) {
        localStorage.setItem(
          key + ".badges",
          JSON.stringify([...old, ...fresh]),
        );
        if (old.length && p.ceremony)
          queueMicrotask(() =>
            show({ heading: "Thiên Đạo Sắc Phong", desc: fresh.join(" · ") }),
          );
      }
      const seen = load(key + ".zones", 0);
      if (realm > seen) {
        localStorage.setItem(key + ".zones", String(realm));
        if (seen) queueMicrotask(() => fly(11));
      }
    } catch {}
  }, [data, owned, key, realm, p.ceremony]);
  useEffect(() => {
    const complete = (e: Event) => {
      const x = (e as CustomEvent).detail;
      if (x.owner !== user.id || x.mode !== "FOCUS") return;
      write(x.session.id);
      if (p.ceremony) {
        const rewardText =
          typeof x.expEarned === "number" && typeof x.stonesEarned === "number"
            ? ` · +${x.expEarned} EXP · +${x.stonesEarned} Linh Thạch`
            : " · Đang ghi nhận Linh Khí…";
        show({
          heading: "Xuất quan viên mãn",
          desc:
            nameOf(x.session.subjectCode) +
            " · " +
            x.session.plannedMinutes +
            " phút" +
            rewardText,
          id: x.session.id,
        });
      }
    };
    window.addEventListener("session16", complete);
    return () => window.removeEventListener("session16", complete);
  }, [p.ceremony, user.id, nameOf]);
  useEffect(() => {
    if (!ceremony) return;
    tone16("ui", 880);
    // Completion edict (has ceremony.id) stays open until the user explicitly closes it or starts Điều tức.
    if (ceremony.id) return;
    const t = setTimeout(() => show(undefined), 6500);
    return () => clearTimeout(t);
  }, [ceremony]);
  useEffect(() => {
    if (!flight) return;
    const t = setTimeout(() => fly(0), flight === 11 ? 1550 : 4300);
    return () => clearTimeout(t);
  }, [flight]);
  useEffect(() => {
    const root = document.documentElement;
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShot(false);
        fly(0);
        show(undefined);
      }
    };
    const hidden = () => root.classList.toggle("v15-hidden", document.hidden);
    window.addEventListener("keydown", esc);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      window.removeEventListener("keydown", esc);
      document.removeEventListener("visibilitychange", hidden);
      root.classList.remove("v15-hidden");
    };
  }, []);
  useEffect(() => {
    if (p.quality !== "auto") return;
    let raf = 0,
      frames = 0,
      start = 0,
      streak = 0,
      tier = 2,
      samples = 0;
    const sample = (t: number) => {
      if (!start || document.hidden || t - start > 5000) {
        start = t;
        frames = 0;
      }
      frames++;
      if (t - start >= 2200) {
        [tier, streak] = adapt(tier, (frames * 1000) / (t - start), streak);
        setAuto(tier);
        start = t;
        frames = 0;
        samples++;
        if (samples >= 3) return;
      }
      raf = requestAnimationFrame(sample);
    };
    raf = requestAnimationFrame(sample);
    return () => cancelAnimationFrame(raf);
  }, [p.quality]);
  useEffect(() => {
    const root = document.documentElement;
    Object.assign(root.dataset, {
      v15Quality: quality,
      v15Shot: shot ? "on" : "off",
      v15Scene: p.scene === "original" ? "original" : "realm",
      camera: p.camera ? "on" : "off",
      flash: p.flash ? "on" : "off",
      motion:
        p.motion && !matchMedia("(prefers-reduced-motion:reduce)").matches
          ? "on"
          : "off",
      trim: master || minutes >= 60 ? p.trim : "",
    });
    root.dataset.retreat = p.scene.startsWith("land") ? p.scene : "";
    root.style.setProperty("--v15-element", colors[element]);
    root.style.setProperty("--v15-realm-art", backdrop);
    return () => {
      for (const k of [
        "v15Quality",
        "v15Shot",
        "v15Scene",
        "camera",
        "flash",
        "motion",
        "trim",
        "retreat",
      ])
        delete root.dataset[k];
      root.style.removeProperty("--v15-element");
      root.style.removeProperty("--v15-realm-art");
    };
  }, [
    quality,
    p.scene,
    p.camera,
    p.flash,
    p.motion,
    p.trim,
    minutes,
    master,
    shot,
    element,
    backdrop,
  ]);
  const next = user.nextRealm?.majorIndex;
  useEffect(() => {
    if (next) {
      const img = new Image();
      img.src = "/images/realms/realm-" + next + ".webp";
    }
  }, [next]);
  useEffect(() => {
    const old = document.title;
    const link = document.createElement("link");
    link.rel = "icon";
    link.dataset.v15Icon = "true";
    document.head.append(link);
    return () => {
      document.title = old;
      link.remove();
    };
  }, []);
  useEffect(() => {
    const updateDomTick = () => {
      const link = document.head.querySelector<HTMLLinkElement>(
        "link[data-v15-icon]",
      );
      const nowMs = Date.now();
      const activeInProgress = session && session.status === "IN_PROGRESS";
      const sec = activeInProgress
        ? Math.max(
            0,
            Math.ceil(
              (Date.parse(session.startedAt) +
                session.plannedMinutes * 60000 -
                (session.pausedAt ? Date.parse(session.pausedAt) : nowMs)) /
                1000,
            ),
          )
        : null;
      document.title =
        sec === null
          ? "Tĩnh Tâm Tiên Lộ"
          : `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")} · Tu luyện`;
      const glyph = sec === null ? "道" : "靜";
      if (link && link.dataset.glyph !== glyph) {
        link.dataset.glyph = glyph;
        link.href =
          "data:image/svg+xml," +
          encodeURIComponent(
            `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#142239"/><circle cx="32" cy="32" r="23" fill="none" stroke="#e7ca83" stroke-width="4"/><text x="32" y="44" text-anchor="middle" font-size="32" fill="#e7ca83">${glyph}</text></svg>`,
          );
      }
      if (atmosphereRef.current) {
        const nextRatio =
          activeInProgress && session.mode === "FOCUS" && !session.pausedAt
            ? Math.max(
                0,
                Math.min(
                  1,
                  (nowMs - Date.parse(session.startedAt)) /
                    (session.plannedMinutes * 60000),
                ),
              )
            : 0;
        atmosphereRef.current.style.setProperty("--v15-power", String(nextRatio));
      }
    };
    updateDomTick();
    if (!session || session.status !== "IN_PROGRESS" || session.pausedAt) return;
    const id = setInterval(updateDomTick, 1000);
    return () => clearInterval(id);
  }, [session]);
  return (
    <>
      <div
        ref={atmosphereRef}
        aria-hidden
        className={
          "v15-atmosphere weather-" + weather + (running ? " v15-running" : "")
        }
        style={{ "--v15-power": 0 } as React.CSSProperties}
      >
        <div className="v15-aura" />
        <div className={"root-aura16 el" + element}>
          {Array.from({ length: Math.min(8, 2 + realm) }, (_, i) => (
            <b
              key={i}
              style={{ rotate: (i * 360) / Math.min(8, 2 + realm) + "deg" }}
            />
          ))}
        </div>
        <div className="v15-sky" />
        {Array.from(
          { length: [0, 8, 16, 28][levels.indexOf(quality)] },
          (_, i) => (
            <i
              key={i}
              style={{
                left: ((i * 37) % 100) + "%",
                top: ((i * 23) % 100) + "%",
                animationDelay: "-" + (i % 9) + "s",
              }}
            />
          ),
        )}
        {shot && (
          <div className="scenic16">
            <div />
            <div />
            <div />
          </div>
        )}
        {running && (
          <div className="v15-formation">
            <span />
            <span />
            <span />
          </div>
        )}
        {relic >= 0 && (
          <div
            className="placed16"
            style={{ left: [3, 47, 89][p.place] + "%" }}
          >
            <Relic n={relic} rank={rank(relics[relic][2])} />
          </div>
        )}
      </div>
      {flight > 0 && (
        <>
          <Cinema
            idx={flight}
            duration={flight === 11 ? 1500 : 4200}
            sound={user.preferences.soundEnabled}
          />
          <button className="skip16" onClick={() => fly(0)}>
            Bỏ qua
          </button>
        </>
      )}
      {ceremony && (
        <aside className="edict16" role="status">
          <strong>{ceremony.heading}</strong>
          <p>{ceremony.desc}</p>
          <div className="edict16-actions">
            {ceremony.id && (
              <>
                <button
                  type="button"
                  className="edict16-break-btn"
                  onClick={() => {
                    show(undefined);
                    window.dispatchEvent(new CustomEvent("start-break16"));
                  }}
                >
                  Bắt đầu điều tức ({user.preferences.shortBreakMinutes || 5}p)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    open(4);
                    show(undefined);
                  }}
                >
                  Ghi nhật ký
                </button>
              </>
            )}
            <button type="button" onClick={() => show(undefined)}>
              Đóng
            </button>
          </div>
        </aside>
      )}
      <div className="v15-controls tools16">
        {!shot && (
          <>
            <span className="title16">{title}</span>
            {menu.map((name, i) => {
              if (i === 6 && !canPresent) return null;
              const Icon = icons[i];
              return (
                <button key={name} data-panel={i} onClick={() => open(i)}>
                  <Icon size={15} />
                  {name}
                </button>
              );
            })}
          </>
        )}
        {canPresent && <button className="scenic-toggle" title="Thưởng ngoạn phong cảnh" onClick={() => setShot(!shot)}>
          <Camera size={15} />
          {shot ? "Thoát" : "Ngắm cảnh"}
        </button>}
      </div>
      {error && (
        <div role="alert" className="stage16 error16">
          {error}
          <button onClick={() => warn("")}>Đóng</button>
        </div>
      )}
      <dialog
        className="atlas16"
        aria-label={menu[panel]}
        ref={ref}
        onClose={() => display(false)}
      >
        {visible && (
          <>
            <header>
              <span>萬 · VẠN GIỚI TIÊN ĐỒ</span>
              <h2>{menu[panel]}</h2>
              <button aria-label="Đóng" onClick={() => ref.current?.close()}>
                <X size={20} />
              </button>
            </header>
            {panel === 0 && (
              <>
                <div className="map16">
                  {regions.map(([r], i) => (
                    <button
                      key={i}
                      style={{
                        backgroundImage:
                          "linear-gradient(#00242a20,#031625ed)," +
                          scenery(i + 1),
                      }}
                      aria-pressed={zone === i + 1}
                      onClick={() => visit(i + 1)}
                    >
                      <small>
                        {String(i + 1).padStart(2, "0")} ·{" "}
                        {r.majorIndex === user.realm.majorIndex
                          ? "Hiện tại"
                          : r.majorIndex <= user.realm.majorIndex
                            ? "Đã mở"
                            : "Xem trước"}
                      </small>
                      {r.majorName}
                    </button>
                  ))}
                </div>
                <section
                  className="land16"
                  style={{
                    backgroundImage:
                      "linear-gradient(90deg,#001620ef,transparent)," +
                      scenery(zone),
                  }}
                >
                  <h3>{selected.majorName}</h3>
                  <p>{selected.lore}</p>
                  <button
                    disabled={zone > user.realm.majorIndex}
                    onClick={() => travel(zone)}
                  >
                    Đến vùng này
                  </button>{" "}
                  {canPresent && <button onClick={() => preview(false)}>Xem thiên kiếp</button>}
                </section>
                {regions[zone - 1].map((r) => (
                  <div key={r.level} className="row16">
                    <span>{r.fullName}</span>
                    <progress
                      max={r.requiredExp || 1}
                      value={r.requiredExp ? user.currentExp : 1}
                    />
                    <small>
                      {r.level === user.realmLevel ? "Đang tu · " : ""}
                      {r.requiredExp.toLocaleString("vi-VN")} EXP
                    </small>
                  </div>
                ))}
                <h3>Nhật ký tiên lộ</h3>
                {data && !data.log.length && (
                  <p>Chưa ghi nhận lần chuyển cảnh giới nào.</p>
                )}
                {data?.log.map((l) => (
                  <p key={l.id}>
                    {new Date(l.createdAt).toLocaleString("vi-VN")} ·{" "}
                    {l.message}
                  </p>
                ))}
              </>
            )}
            {panel === 1 && (
              <>
                <section
                  className="land16"
                  style={{
                    backgroundImage:
                      "linear-gradient(90deg,#041221ba,transparent)," +
                      backdrop,
                  }}
                >
                  <h3>
                    {p.scene.startsWith("land")
                      ? "Bí cảnh tu luyện"
                      : regions[landscape - 1]?.[0].majorName}
                  </h3>
                  <p>
                    {p.scene.startsWith("land")
                      ? lands[Number(p.scene.slice(4))]
                      : "Động thiên của " + user.daoHieu}
                  </p>
                  {canPresent && <button
                    onClick={() => {
                      ref.current?.close();
                      setShot(true);
                    }}
                  >
                    Thưởng ngoạn
                  </button>}
                </section>
                <div className="cols16">
                  <label>
                    Không gian
                    <select
                      value={p.scene}
                      onChange={(e) => {
                        update({ scene: e.target.value });
                        fly(11);
                        ref.current?.close();
                      }}
                    >
                      <option value="realm">Theo cảnh giới</option>
                      <option value="original">Theo giao diện</option>
                      {lands.map((v, i) => (
                        <option value={"land" + i} key={v}>
                          {v}
                        </option>
                      ))}
                      {regions.slice(0, user.realm.majorIndex).map(([r]) => (
                        <option key={r.level} value={r.majorIndex}>
                          {r.majorName}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Thiên tượng
                    <select
                      value={p.weather}
                      onChange={(e) => update({ weather: e.target.value })}
                    >
                      {[
                        "auto",
                        "rain",
                        "snow",
                        "petals",
                        "stars",
                        "mist",
                        "firefly",
                        "off",
                      ].map((v, i) => (
                        <option key={v} value={v}>
                          {
                            [
                              "Ngày đêm tự động",
                              "Mưa",
                              "Tuyết",
                              "Đào hoa",
                              "Tinh hà",
                              "Sương",
                              "Đom đóm",
                              "Trời trong",
                            ][i]
                          }
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <h3>Linh căn · hào quang trang trí</h3>
                {SPIRIT_ELEMENTS.map((e, i) => (
                  <button
                    className="root16"
                    key={e.code}
                    aria-pressed={element === i}
                    onClick={() => update({ element: rootNames[i] })}
                  >
                    <b style={{ color: colors[i] }}>
                      {["木", "金", "水", "火", "土"][i]}
                    </b>
                    {e.name}
                  </button>
                ))}
                <p>{SPIRIT_ELEMENTS[element].description}</p>
                <h3>Hiển thị · {quality}</h3>
                {["auto", ...levels].map((v) => (
                  <button
                    key={v}
                    aria-pressed={p.quality === v}
                    onClick={() => update({ quality: v })}
                  >
                    {v}
                  </button>
                ))}
                {(["motion", "camera", "flash", "ceremony"] as const).map(
                  (k, i) => (
                    <label className="line16" key={k}>
                      <input
                        type="checkbox"
                        checked={p[k]}
                        onChange={() => update({ [k]: !p[k] })}
                      />
                      {
                        [
                          "Chuyển động",
                          "Chuyển động máy quay",
                          "Ánh chớp và lớp hiệu ứng mạnh",
                          "Lễ hoàn thành và sắc phong",
                        ][i]
                      }
                    </label>
                  ),
                )}
              </>
            )}
            {panel === 2 && (
              <>
                <div className="cols16">
                  {relics.map(([id, n, min, desc], i) => (
                    <button
                      className="relic16"
                      aria-pressed={relic === i}
                      disabled={!master && minutes < min}
                      key={id}
                      onClick={() => {
                        update({ artifact: id === p.artifact ? "none" : id });
                        tone16("ui", 523);
                      }}
                    >
                      <Relic n={i} rank={rank(min)} />
                      <strong>{n}</strong>
                      <small>{desc}</small>
                      {relic === i
                        ? "Tháo"
                        : !master && minutes < min
                          ? "Cần " + min / 60 + " giờ"
                          : "Trang bị"}{" "}
                      · Bậc {rank(min)}
                    </button>
                  ))}
                </div>
                <p>
                  Pháp bảo thêm một tầng ấn khi đạt gấp đôi và gấp năm mốc mở
                  khóa.
                </p>
                {["Bên trái", "Chính giữa", "Bên phải"].map((v, i) => (
                  <button
                    key={v}
                    aria-pressed={p.place === i}
                    onClick={() => update({ place: i })}
                  >
                    {v}
                  </button>
                ))}
                <h3>Danh hiệu · {title}</h3>
                {badges.map(([v, ok, desc]) => (
                  <button
                    key={v}
                    disabled={!ok}
                    aria-pressed={title === v}
                    onClick={() => {
                      update({ title: v });
                      show({ heading: "Sắc phong · Xem lại", desc: v });
                      ref.current?.close();
                    }}
                  >
                    {v} · {desc}
                  </button>
                ))}
              </>
            )}
            {panel === 3 && (
              <>
                <h3>✦ Linh Thú Tiên Giới ({SPIRIT_BEASTS.length} Thần Thú Chuyển Động)</h3>
                <div className="preview16 spirit-preview-stage">
                  <SpiritBeastMotion
                    art={selectedBeast.id}
                    size="preview"
                    mood={beastMood}
                    interactive
                  />
                  <div className="spirit-preview-meta">
                    <div className="spirit-preview-head">
                      <h3>{selectedBeast.name}</h3>
                      <span className="spirit-beast-pill">
                        {selectedBeast.rarity} · {selectedBeast.element}
                      </span>
                    </div>
                    <p className="spirit-preview-lore">{selectedBeast.lore}</p>
                    <p>
                      {beastReady
                        ? "✦ Đã kết duyên"
                        : `${minutes} / ${selectedBeast.at} phút`}{" "}
                      · Đồng hành {stats.friends[selectedBeast.id] || 0} phút
                    </p>
                    <progress
                      value={
                        master
                          ? 1
                          : Math.min(1, minutes / Math.max(1, selectedBeast.at))
                      }
                      max={1}
                    />
                    <div className="spirit-preview-actions">
                      <button
                        type="button"
                        onClick={() =>
                          setBeastMood((m) => (m === "focus" ? "burst" : "focus"))
                        }
                      >
                        {beastMood === "burst" ? "Tư thế Hộ Pháp" : "✦ Bùng Nổ Linh Khí"}
                      </button>
                      <button
                        type="button"
                        disabled={!beastReady}
                        onClick={() => {
                          try {
                            localStorage.setItem(
                              "guardian.v1." + user.id,
                              selectedBeast.id,
                            );
                          } catch {
                            // ignore
                          }
                          window.dispatchEvent(new Event("guardian16"));
                          void onUpdatePreferences?.({
                            selectedCompanion: selectedBeast.id,
                          });
                          tone16("ui", 660);
                          ref.current?.close();
                        }}
                      >
                        Triệu Hồi Đồng Hành
                      </button>
                    </div>
                  </div>
                </div>
                <div className="friends16 beast-grid16">
                  {SPIRIT_BEASTS.map((b) => {
                    const unlocked = isSpiritBeastUnlocked(b.id, minutes, master);
                    return (
                      <button
                        type="button"
                        key={b.id}
                        className="beast-card16"
                        aria-pressed={selectedBeast.id === b.id}
                        onClick={() => pickBeast(b.id)}
                      >
                        <SpiritBeastMotion art={b.id} size="card" />
                        <strong>{b.name}</strong>
                        <small>
                          {unlocked ? b.motionLabel : `🔒 ${b.at}p`}
                        </small>
                      </button>
                    );
                  })}
                </div>

                <h3>Dị Giới Đồng Hành & Pháp Khí Con Trỏ</h3>
                <div className="preview16">
                  <CompanionSprite id={Number(friend.art.slice(5))} />
                  <div>
                    <h3>{friend.name}</h3>
                    <p>
                      {ready ? "Đã mở" : minutes + " / " + friend.at + " phút"}{" "}
                      · Đồng hành {stats.friends[friend.art] || 0} phút
                    </p>
                    <progress
                      value={
                        master
                          ? 1
                          : Math.min(1, minutes / Math.max(1, friend.at))
                      }
                      max={1}
                    />
                    <div>
                      <button
                        disabled={!ready}
                        onClick={() => {
                          localStorage.setItem(
                            "guardian.v1." + user.id,
                            friend.art,
                          );
                          window.dispatchEvent(new Event("guardian16"));
                          void onUpdatePreferences?.({
                            selectedCompanion: friend.art,
                          });
                          tone16("ui", 660);
                          ref.current?.close();
                        }}
                      >
                        Đồng hành
                      </button>
                      <button
                        disabled={!ready}
                        onClick={() => {
                          try {
                            localStorage.setItem("pointer." + user.id, friend.art);
                          } catch {
                            warn("Không lưu được con trỏ.");
                          }
                          applyPointer(user.id, friend.art, minutes, master);
                          void onUpdatePreferences?.({ cursorArt: friend.art }, false, true);
                        }}
                      >
                        Dùng làm chuột
                      </button>
                    </div>
                  </div>
                </div>
                <CursorStatusLine />
                <div className="size16">
                  <small>Thử kích thước thật · Nhấn để dùng</small>
                  {[48, 64, 80].map((n) => (
                    <button
                      disabled={!ready}
                      key={n}
                      aria-pressed={size === n}
                      onPointerEnter={() =>
                        ready && warm(friend.art, String(n))
                      }
                      onClick={() => {
                        chooseSize(n);
                        try {
                          localStorage.setItem(
                            "cursor-size." + user.id,
                            String(n),
                          );
                          localStorage.setItem(
                            "pointer." + user.id,
                            friend.art,
                          );
                        } catch {
                          warn("Không lưu được con trỏ.");
                        }
                        applyPointer(user.id, friend.art, minutes, master);
                        void onUpdatePreferences?.({ cursorArt: friend.art, cursorSize: String(n) }, false, true);
                      }}
                    >
                      <CursorSample art={friend.art} px={n} />
                      {n} px
                    </button>
                  ))}
                </div>
                <div className="friends16">
                  {gallery.map((x) => (
                    <button
                      type="button"
                      data-companion-id={x.art}
                      aria-pressed={friend.art === x.art}
                      key={x.art}
                      onPointerEnter={() => {
                        if (master || minutes >= x.at)
                          warm(
                            x.art,
                            localStorage.getItem("cursor-size." + user.id) ||
                              "64",
                          );
                      }}
                      onClick={() => pick(x.art)}
                    >
                      <img
                        src={`/cursors/${Number(x.art.slice(5))}-80-0.png`}
                        alt=""
                        width={80}
                        height={80}
                        loading="lazy"
                        decoding="async"
                        className="companion-sprite"
                      />
                      <small>
                        {x.name.split(" •")[0]} · {x.at / 60}h
                      </small>
                    </button>
                  ))}
                </div>
                <button
                  disabled={!master && minutes < 60}
                  aria-pressed={p.trim === "gold"}
                  onClick={() => update({ trim: p.trim ? "" : "gold" })}
                >
                  Vầng kim quang · 1 giờ
                </button>
                <PointerPicker
                  key={user.id}
                  owner={user.id}
                  minutes={minutes}
                  master={master}
                  savedCursor={user.preferences.cursorArt}
                  savedSize={user.preferences.cursorSize}
                  savedFx={user.preferences.cursorFx}
                  onPersistCursor={(patch) => {
                    void onUpdatePreferences?.(patch, false, true);
                  }}
                />
              </>
            )}
            {panel === 4 && (
              <>
                <div className="cols16">
                  <label>
                    Nhật khóa · phút mỗi ngày
                    <input
                      min="1"
                      max="720"
                      type="number"
                      value={p.goal || ""}
                      onChange={(e) => {
                        const goal = Math.max(
                          0,
                          Math.min(720, Math.round(+e.target.value)),
                        );
                        update({ goal });
                        if (goal) {
                          try {
                            localStorage.setItem(
                              "tienlo:goal:" + user.id,
                              String(goal),
                            );
                            window.dispatchEvent(new Event("goal16"));
                          } catch {
                            warn("Không lưu được mục tiêu.");
                          }
                        }
                      }}
                      onBlur={() => {
                        if (!p.goal)
                          update({ goal: load("tienlo:goal:" + user.id, 60) });
                      }}
                    />
                    <progress max={p.goal || 1} value={stats.periods[0]} />
                  </label>
                  <label>
                    Công pháp phiên tới
                    <select
                      value={p.subject}
                      onChange={(e) => update({ subject: e.target.value })}
                    >
                      <option value="">Không phân môn</option>
                      {p.subjects
                        .filter((s) => !s.archived)
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                    </select>
                  </label>
                </div>
                {session && (
                  <p>Phiên đang chạy · {nameOf(session.subjectCode)}</p>
                )}
                {data ? (
                  <>
                    <div className="stats16">
                      {stats.periods.map((n, i) => (
                        <div key={i}>
                          {["Hôm nay", "Tuần này", "Tháng này", "Năm nay"][i]}
                          <strong>{n} phút</strong>
                        </div>
                      ))}
                    </div>
                    <ProgressStatsPanel
                      userId={user.id}
                      today={today}
                      externalRows={data.rows}
                    />
                  </>
                ) : (
                  <p>Chưa có dữ liệu từ máy chủ.</p>
                )}
                <h3>Độ thuần thục</h3>
                <form
                  className="row16 subject-add-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const form = e.currentTarget;
                    const name = String(new FormData(form).get("subject") ?? "").trim();
                    if (!name) return;
                    const normalized = normalizeSubjectAlias(name);
                    if (p.subjects.some((subject) => normalizeSubjectAlias(subject.name) === normalized)) {
                      warn("Môn học này đã có trong danh sách.");
                      return;
                    }
                    const id = crypto.randomUUID();
                    update({
                      subjects: [...p.subjects, { id, name }],
                      subject: id,
                    });
                    warn("");
                    form.reset();
                  }}
                >
                  <input
                    type="text"
                    placeholder="Tên môn học mới (ví dụ: Linear Algebra)"
                    aria-label="Tên môn học mới"
                    name="subject"
                    maxLength={64}
                    autoComplete="off"
                    required
                  />
                  <button type="submit">Thêm môn</button>
                </form>
                {p.subjects.map((s) => (
                  <div key={s.id} className="row16">
                    <input
                      aria-label="Tên môn"
                      maxLength={64}
                      defaultValue={s.name}
                      onBlur={(e) => {
                        const name = e.target.value.trim() || s.name;
                        e.target.value = name;
                        update({
                          subjects: p.subjects.map((x) =>
                            x.id === s.id ? { ...x, name } : x,
                          ),
                        });
                      }}
                    />
                    <small>{stats.subjects[s.id] || 0} phút</small>
                    <button
                      type="button"
                      onClick={() =>
                        update({
                          subject: p.subject === s.id ? "" : p.subject,
                          subjects: p.subjects.map((x) =>
                            x.id === s.id ? { ...x, archived: !x.archived } : x,
                          ),
                        })
                      }
                    >
                      {s.archived ? "Phục hồi" : "Lưu trữ"}
                    </button>
                  </div>
                ))}
                <h3>Lịch thi và hạn nộp</h3>
                <form
                  className="row16"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const form = new FormData(e.currentTarget),
                      name = String(form.get("name")).trim(),
                      date = String(form.get("date"));
                    if (name && date) {
                      updateDeadlines([
                        ...p.tasks,
                        {
                          id: crypto.randomUUID(),
                          name,
                          date,
                          done: false,
                          source: "manual",
                          kind: "event",
                          updatedAt: new Date().toISOString(),
                        },
                      ]);
                      e.currentTarget.reset();
                    }
                  }}
                >
                  <input
                    name="name"
                    placeholder="Tên bài thi, bài tập"
                    required
                    maxLength={100}
                  />
                  <input aria-label="Hạn" type="date" name="date" required />
                  <button>Thêm lịch</button>
                </form>
                {p.tasks.map((t) => {
                  const left = Math.round(
                    (Date.parse(t.date + "T00:00:00Z") -
                      Date.parse(today + "T00:00:00Z")) /
                      86400000
                  );
                  return (
                    <div className="row16" key={t.id}>
                      <label style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                        <input
                          type="checkbox"
                          checked={t.done}
                          onChange={() =>
                            updateDeadlines(
                              p.tasks.map((x) =>
                                x === t ? { ...x, done: !t.done } : x,
                              ),
                            )
                          }
                        />
                        <SubjectBadgeIcon
                          courseCode={t.courseCode}
                          name={t.name}
                          kind={t.kind}
                          size={14}
                        />
                        {t.courseCode && (
                          <span className="exam-code-badge font-mono">{t.courseCode}</span>
                        )}
                        <span>{t.name}</span>
                      </label>
                      <small>
                        {t.date}
                        {t.examTime ? ` · ${t.examTime}` : ""}
                        {t.room ? ` · ${t.room}` : ""} ·{" "}
                        {t.done
                          ? "Đã xong"
                          : left < 0
                            ? "Đã qua " + -left + " ngày"
                            : left
                              ? "Còn " + left + " ngày"
                              : "Hôm nay"}
                      </small>
                      <button
                        onClick={() =>
                          updateDeadlines(p.tasks.filter((x) => x !== t))
                        }
                      >
                        Xóa
                      </button>
                    </div>
                  );
                })}
                <h3>Dấu chân tu luyện</h3>
                <input
                  type="month"
                  aria-label="Tháng"
                  value={month}
                  onChange={(e) => {
                    if (e.target.value) {
                      selectMonth(e.target.value);
                      day("");
                    }
                  }}
                />
                <div className="heat16">
                  {Array.from(
                    {
                      length: new Date(
                        Date.UTC(+month.slice(0, 4), +month.slice(5), 0),
                      ).getUTCDate(),
                    },
                    (_, i) => {
                      const d = month + "-" + String(i + 1).padStart(2, "0"),
                        n = stats.days[d] || 0;
                      return (
                        <button
                          key={d}
                          style={{
                            background:
                              "rgba(51,181,146," +
                              Math.min(0.72, 0.06 + n / 180) +
                              ")",
                          }}
                          aria-pressed={chosenDay === d}
                          onClick={() => day(d)}
                          title={n + " phút"}
                        >
                          {i + 1}
                        </button>
                      );
                    },
                  )}
                </div>
                <p>
                  {chosenDay || today} · {stats.days[chosenDay || today] || 0}{" "}
                  phút
                </p>
                <div className="study-subject-session-groups">
                  {selectedDaySessions.length === 0 ? (
                    <p>Ngày này chưa có phiên học.</p>
                  ) : selectedDaySessions.map((group) => (
                    <details key={group.key} className="study-subject-session-group">
                      <summary>
                        <span>{group.subject}</span>
                        <strong>{group.minutes} phút</strong>
                        <small>{group.rows.length} phiên</small>
                      </summary>
                      <div className="study-subject-session-details">
                        {group.rows.map((row) => (
                          <button
                            type="button"
                            key={row.id}
                            aria-pressed={note === row}
                            onClick={() => write(row.id)}
                            title={row.taskTitle?.trim() || "Phiên không gắn nhiệm vụ"}
                          >
                            <span>{row.taskTitle?.trim() || "Phiên không gắn nhiệm vụ"}</span>
                            <strong>{row.minutes} phút</strong>
                          </button>
                        ))}
                      </div>
                    </details>
                  ))}
                </div>
                <h3>Nhật ký kiến thức</h3>
                {note ? (
                  <>
                    <p>
                      {note.date} · {nameOf(note.code)} · {note.minutes} phút
                    </p>
                    <KnowledgeJournalEditor
                      noteId={note.id}
                      initialValues={p.notes[note.id] || []}
                      onCommit={commitJournalNote}
                    />
                  </>
                ) : (
                  <p>Hoàn thành một phiên tập trung để ghi chú.</p>
                )}
                <small>
                  Sổ tay, tên môn, lịch và mục tiêu lưu trên trình duyệt theo
                  tài khoản. Phiên học, mã môn và phút đồng hành lưu trên máy
                  chủ.
                </small>
              </>
            )}
            {panel === 5 && (
              <>
                <label className="line16">
                  <input
                    type="checkbox"
                    checked={p.mix.mute}
                    onChange={() =>
                      update({ mix: { ...p.mix, mute: !p.mix.mute } })
                    }
                  />{" "}
                  Tắt tiếng tổng hợp
                </label>
                <label>
                  Âm cảnh
                  <select
                    value={p.mix.land}
                    onChange={(e) =>
                      update({ mix: { ...p.mix, land: e.target.value } })
                    }
                  >
                    {["off", "wind", "rain", "stream", "bamboo"].map((v, i) => (
                      <option key={v} value={v}>
                        {["Tắt", "Gió", "Mưa", "Suối", "Rừng trúc"][i]}
                      </option>
                    ))}
                  </select>
                </label>
                {(["music", "ambient", "cinema", "ui", "bell"] as const).map(
                  (k, i) => (
                    <label key={k} className="line16">
                      {
                        [
                          "Đàn ngũ cung",
                          "Môi trường",
                          "Hoạt cảnh",
                          "Pháp bảo",
                          "Chuông phiên",
                        ][i]
                      }{" "}
                      · {p.mix[k]}%
                      <input
                        type="range"
                        value={p.mix[k]}
                        onChange={(e) =>
                          update({ mix: { ...p.mix, [k]: +e.target.value } })
                        }
                      />
                    </label>
                  ),
                )}
                <button onClick={() => tone16("bell", 523)}>Thử chuông</button>
                <p>
                  Âm thanh phiên và độ kiếp còn tuân theo thiết lập âm thanh
                  trong Cài đặt. Nhạc ngoài của V15 dùng bộ điều khiển riêng.
                </p>
              </>
            )}
            {panel === 6 && canPresent && (
              <>
                <div
                  className="land16"
                  style={{
                    backgroundImage:
                      "linear-gradient(90deg,#02162eee,transparent)," +
                      scenery(zone),
                  }}
                >
                  <h3>{selected.majorName}</h3>
                  <p>
                    {
                      [
                        "Linh khí ngưng tụ",
                        "Huyền Ngọc Đạo Kiếp",
                        "Kim Đan Hỏa Kiếp",
                        "Tâm Ma Huyễn Cảnh",
                        "Thiên Địa Cộng Hưởng",
                        "Hư Không Phá Toái",
                        "Vạn Kiếm Quy Tông",
                        "Tứ Tượng Hộ Đạo",
                        "Cửu Thiên Thần Lôi",
                        "Thiên Môn Khai Mở",
                      ][zone - 1]
                    }
                  </p>
                </div>
                <div className="cols16">
                  <label>
                    Thiên kiếp
                    <select
                      value={zone}
                      onChange={(e) => visit(+e.target.value)}
                    >
                      {regions.map(([r]) => (
                        <option key={r.level} value={r.majorIndex}>
                          {r.majorName}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Đồ họa
                    <select
                      value={p.quality}
                      onChange={(e) => update({ quality: e.target.value })}
                    >
                      {["auto", ...levels].map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <button onClick={() => preview(false)}>Xem thành công</button>{" "}
                <button onClick={() => preview(true)}>Xem thất bại</button>{" "}
                <button
                  onClick={() => {
                    ref.current?.close();
                    fly(11);
                  }}
                >
                  Ngự kiếm
                </button>
                {master && (
                  <button
                    onClick={() => {
                      ref.current?.close();
                      fly(12);
                    }}
                  >
                    Thiên Đạo · Kim Long
                  </button>
                )}
                <p>
                  Xem thử không tiêu hao linh thạch hoặc thay đổi cảnh giới.
                </p>
              </>
            )}
          </>
        )}
      </dialog>
    </>
  );
}
