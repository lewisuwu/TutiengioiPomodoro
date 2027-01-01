"use client";

import React, { useEffect, useRef, useState } from "react";
import { gallery } from "./gallery";
import { CompanionSprite } from "./CompanionSprite";
import { figure } from "./Figures";
import {
  SPIRIT_BEASTS,
  getSpiritBeast,
  isSpiritBeastArt,
} from "@/lib/spiritBeasts";
import { SpiritBeastMotion } from "./SpiritBeastMotion";

type CompanionEntry = {
  name: string;
  art: string;
  at: number;
  lore: string;
  badge?: string;
  motionLabel?: string;
};

const beastEntries: CompanionEntry[] = SPIRIT_BEASTS.map((b) => ({
  name: b.name,
  art: b.id,
  at: b.at,
  lore: b.lore,
  badge: `${b.rarity} · ${b.element}`,
  motionLabel: b.motionLabel,
}));

const originals: CompanionEntry[] = [
  { name: "Thanh Vân Hạc", art: "crane-jade", at: 0, lore: "Hạc ngậm sương mai, dẫn đường qua biển mây." },
  { name: "Băng Loan", art: "phoenix-frost", at: 25, lore: "Một tiếng ngân trên đỉnh tuyết, vạn niệm lắng xuống." },
  { name: "Xích Hoàng", art: "phoenix-fire", at: 100, lore: "Từ tro tàn, lửa mới lại bừng lên." },
  { name: "Kim Phượng", art: "phoenix-gold", at: 300, lore: "Cánh vàng rẽ mây, nắng tràn qua thiên môn." },
  { name: "Ngũ Sắc Thần Điểu", art: "phoenix-prism", at: 600, lore: "Năm sắc hòa làm một, soi sáng con đường phi thăng." },
  { name: "Đào Hoa Linh Hồ", art: "fox", at: 1200, lore: "Hồ ly giữ giấc mộng giữa rừng đào." },
  { name: "Tử Dạ Ảnh Nhẫn", art: "shadow", at: 2400, lore: "Khăn đỏ lướt qua màn sương, thân nhẹ như bóng." },
  { name: "Thanh Vân Kiếm Tiên", art: "sage", at: 4500, lore: "Ngự kiếm vượt ngàn tầng mây." },
  { name: "Thiên Cơ Thần Giáp", art: "titan", at: 7200, lore: "Giáp bạc, cánh lam, trái tim là một viên linh ngọc." },
  { name: "Tinh La Thiên Đế", art: "celestial-sovereign", at: 0, lore: "Chưởng quản tinh hà, nâng nhật nguyệt trong tay và vận chuyển vạn tinh theo ý chí Thiên Đạo.", badge: "THIÊN ĐẠO · VẠN TINH", motionLabel: "Chưởng tinh · Vạn tượng quy nguyên" },
];

const spirits: CompanionEntry[] = [...beastEntries, ...originals, ...gallery].sort(
  (a, b) => a.at - b.at
);

function Portrait({
  art,
  size = "card",
  mood = "idle",
  interactive = false,
}: {
  art: string;
  size?: "card" | "perch" | "preview";
  mood?: string;
  interactive?: boolean;
}) {
  if (isSpiritBeastArt(art)) {
    return (
      <SpiritBeastMotion
        art={art}
        size={size}
        mood={mood}
        interactive={interactive}
      />
    );
  }
  if (art === "celestial-sovereign") {
    return (
      <img
        src="/companions/celestial-sovereign.webp"
        alt=""
        loading="lazy"
        decoding="async"
        className={`companion-custom-art companion-custom-art-${size}`}
      />
    );
  }
  if (!art.startsWith("chibi")) {
    return <i style={{ backgroundImage: figure(art) }} />;
  }
  const i = Number(art.slice(5));
  if (size === "card") {
    return (
      <img
        src={`/cursors/${i}-80-0.png`}
        alt=""
        width={80}
        height={80}
        loading="lazy"
        decoding="async"
        className="companion-sprite"
      />
    );
  }
  return <CompanionSprite key={i} id={i} />;
}

const duration = (m: number) =>
  [m >= 60 ? Math.floor(m / 60) + " giờ" : "", m % 60 ? (m % 60) + " phút" : ""]
    .filter(Boolean)
    .join(" ") || "0 phút";

const lines = [
  "Bạn đang làm tốt lắm!",
  "Cố lên nào!",
  "Cứ từng bước một nhé!",
  "Vững tâm, đạo hữu!",
  "Một chút nữa thôi, bạn làm được!",
  "Mỗi phút đều là tiến bộ.",
];

const Thoughts = React.memo(function Thoughts() {
  const [line, show] = useState("");
  useEffect(() => {
    let previous = -1;
    let timer: ReturnType<typeof setTimeout>;
    function speak() {
      if (document.hidden) {
        timer = setTimeout(speak, 30000);
        return;
      }
      let index = Math.floor(
        Math.random() * (lines.length - (previous < 0 ? 0 : 1))
      );
      if (previous >= 0 && index >= previous) index++;
      previous = index;
      show(lines[index]);
      timer = setTimeout(() => {
        show("");
        timer = setTimeout(speak, 90000 + Math.random() * 90000);
      }, 5500);
    }
    timer = setTimeout(speak, 20000 + Math.random() * 15000);
    return () => clearTimeout(timer);
  }, []);
  return line ? <b className="thought">{line}</b> : null;
});

export const Guardian = React.memo(function Guardian({
  owner,
  minutes,
  running,
  master,
  rest,
  savedChoice,
  onPersistChoice,
}: {
  rest: boolean;
  master: boolean;
  owner: string;
  minutes: number;
  running: boolean;
  savedChoice?: string;
  onPersistChoice?: (art: string) => void;
}) {
  const key = "guardian.v1." + owner;
  const [choice, setChoice] = useState<string | null>(() => {
    if (savedChoice) return savedChoice;
    try {
      return localStorage.getItem(key) || SPIRIT_BEASTS[0].id;
    } catch {
      return SPIRIT_BEASTS[0].id;
    }
  });

  useEffect(() => {
    if (savedChoice && savedChoice !== choice) {
      setChoice(savedChoice);
      try {
        localStorage.setItem(key, savedChoice);
      } catch {
        // ignore storage errors
      }
    }
  }, [savedChoice, key]); // eslint-disable-line react-hooks/exhaustive-deps

  const [group, tab] = useState<"Linh Thú" | "Dị giới" | "Nguyên bản" | "Đã mở">("Linh Thú");
  const limit = master ? Infinity : minutes;
  const active =
    spirits.find((s) => s.art === choice && limit >= s.at) ?? beastEntries[0];
  const next = spirits.find((s) => s.at > limit);
  const [opened, open] = useState(false);
  const [reaction, react] = useState("");
  const [preview, view] = useState("");
  const [previewMood, setPreviewMood] = useState<"idle" | "focus" | "burst">("focus");
  const selected = spirits.find((s) => s.art === preview) ?? active;
  const selectedBeast = getSpiritBeast(selected.art);

  useEffect(() => {
    let timer = 0;
    const on = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail?.owner && detail.owner !== owner) return;
      react(e.type === "session16" ? "cheer" : detail);
      clearTimeout(timer);
      timer = window.setTimeout(() => react(""), 2300);
    };
    const chosen = () => {
      try {
        setChoice(localStorage.getItem(key));
      } catch {
        // ignore
      }
    };
    window.addEventListener("guardian16", chosen);
    window.addEventListener("session16", on);
    window.addEventListener("spirit16", on);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("guardian16", chosen);
      window.removeEventListener("session16", on);
      window.removeEventListener("spirit16", on);
    };
  }, [owner, key]);

  const book = useRef<HTMLDialogElement>(null);
  const currentMood =
    reaction ||
    (running ? (rest ? "rest" : "focus") : new Date().getHours() < 6 ? "sleep" : "idle");

  function selectCompanion(art: string) {
    setChoice(art);
    try {
      localStorage.setItem(key, art);
    } catch {
      // Session only
    }
    window.dispatchEvent(new Event("guardian16"));
    onPersistChoice?.(art);
    book.current?.close();
  }

  const shelfItems: CompanionEntry[] =
    group === "Linh Thú"
      ? beastEntries
      : group === "Dị giới"
        ? gallery
        : group === "Nguyên bản"
          ? originals
          : spirits.filter((s) => s.at <= limit);

  return (
    <>
      <button
        type="button"
        data-mood={currentMood}
        className={`spirit-perch ${isSpiritBeastArt(active.art) ? "is-spirit-beast" : ""}`}
        onPointerDown={(e) => {
          if (document.documentElement.dataset.motion !== "off") {
            e.currentTarget.animate(
              [{ scale: "0.88" }, { scale: "1.07" }, { scale: "1" }],
              240
            );
          }
        }}
        aria-label={"Mở Linh Thú & Bạn đồng hành, hộ pháp " + active.name}
        onClick={() => {
          open(true);
          view(active.art);
          book.current?.showModal();
        }}
      >
        <Portrait art={active.art} size="perch" mood={currentMood} />
        <span className="spirit-perch-label">
          {reaction === "cheer"
            ? "Giỏi lắm!"
            : running && !rest
              ? `${active.name} · Hộ pháp ✧`
              : `${active.name} ☾`}
        </span>
        {running && <Thoughts />}
      </button>

      <dialog
        ref={book}
        className="spirit-book spirit-book-enhanced"
        aria-label="Linh Thú & Bạn đồng hành"
        onKeyDown={(e) => e.stopPropagation()}
      >
        <form method="dialog">
          <button aria-label="Đóng">×</button>
        </form>
        <small>
          {master ? "THIÊN ĐẠO • ĐÃ MỞ TOÀN BỘ" : "LINH THÚ & ĐỒNG HÀNH"} •{" "}
          {minutes} PHÚT TU LUYỆN
        </small>
        <h2>Linh Thú & Bạn Đồng Hành</h2>

        <div className="preview16 spirit-preview-stage">
          <Portrait
            art={selected.art}
            size="preview"
            mood={previewMood}
            interactive
          />
          <div className="spirit-preview-meta">
            <div className="spirit-preview-head">
              <strong>{selected.name}</strong>
              {(selectedBeast || selected.badge) && (
                <span className="spirit-beast-pill">
                  {selectedBeast ? `${selectedBeast.rarity} · ${selectedBeast.element}` : selected.badge}
                </span>
              )}
            </div>
            <p className="spirit-preview-lore">{selected.lore}</p>
            <p className="spirit-preview-unlock">
              {limit >= selected.at
                ? "✦ Đã kết duyên"
                : `Cần ${duration(selected.at)} (hiện có ${duration(minutes)})`}
            </p>
            <progress
              value={Math.min(limit, selected.at || 1)}
              max={selected.at || 1}
            />
            <div className="spirit-preview-actions">
              {selectedBeast && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() =>
                    setPreviewMood((m) => (m === "focus" ? "burst" : "focus"))
                  }
                >
                  {previewMood === "burst" ? "Chế độ Hộ Pháp" : "✦ Bùng Nổ Linh Khí"}
                </button>
              )}
              <button
                type="button"
                className="btn btn-gold btn-sm"
                disabled={selected.at > limit}
                onClick={() => selectCompanion(selected.art)}
              >
                {active.art === selected.art
                  ? "Đang đồng hành"
                  : selected.at > limit
                    ? `Mở ở ${duration(selected.at)}`
                    : `Chọn ${selected.name}`}
              </button>
            </div>
          </div>
        </div>

        <p className="spirit-next-hint">
          {next
            ? "Còn " +
              duration(next.at - minutes) +
              " để kết duyên cùng " +
              next.name +
              "."
            : "Các linh thú và hộ pháp đã hội tụ. Chọn một linh thú đồng hành."}
        </p>

        <div className="spirit-tabs">
          {(["Linh Thú", "Dị giới", "Nguyên bản", "Đã mở"] as const).map(
            (label) => (
              <button
                type="button"
                key={label}
                aria-pressed={group === label}
                onClick={() => tab(label)}
              >
                {label}
                {label === "Linh Thú" && (
                  <em className="spirit-tab-badge">{beastEntries.length}</em>
                )}
              </button>
            )
          )}
        </div>

        <div className="spirit-shelf">
          {opened &&
            shelfItems.map((s) => (
              <button
                type="button"
                className={`spirit-entry ${isSpiritBeastArt(s.art) ? "is-beast-card" : ""}`}
                onPointerEnter={() => view(s.art)}
                onFocus={() => view(s.art)}
                key={s.art}
                disabled={s.at > limit}
                aria-pressed={active.art === s.art}
                onClick={() => selectCompanion(s.art)}
              >
                <Portrait art={s.art} size="card" />
                <span>
                  <b>{s.name}</b>
                  {s.motionLabel && (
                    <span className="spirit-motion-tag">{s.motionLabel}</span>
                  )}
                  <small>{s.lore}</small>
                </span>
                <em>
                  {s.at > limit
                    ? duration(s.at)
                    : active.art === s.art
                      ? "Đang chọn"
                      : "Chọn"}
                </em>
              </button>
            ))}
        </div>
      </dialog>
    </>
  );
});
