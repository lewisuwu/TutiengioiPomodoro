"use client";

import React, { useState, useEffect } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Mountain,
  Target,
  Check,
} from "lucide-react";
import type { UserProfile } from "@/lib/types";
import { getVietnamDateKey } from "@/lib/realms";

const landscapes = [
  "Bích Ngọc Tiên Cốc",
  "Huyền Ngọc Đài",
  "Đan Hỏa Cốc",
  "Vạn Kiếm Sơn",
  "Thái Cực Điện",
  "Ngũ Sắc Hư Không",
  "Nhật Nguyệt Sơn",
  "Ngân Hà Kiều",
  "Cửu Thiên Lôi Hải",
  "Nam Thiên Môn",
];

const EXTRA_LANDSCAPE_ID = 11;
const EXTRA_LANDSCAPE_NAME = "Mộng Ảnh Tiên Cảnh";
const EXTRA_LANDSCAPE_IMAGE =
  "https://i.pinimg.com/736x/ee/01/b8/ee01b8cc3754bf6c89a9f4ca624a59e0.jpg";

function read(key: string, fallback: number, max: number) {
  try {
    const n = Number(localStorage.getItem(key));
    if (Number.isInteger(n) && n >= 1 && n <= max) return n;
  } catch {}
  return fallback;
}
function save(key: string, value: number) {
  try {
    localStorage.setItem(key, String(value));
  } catch {}
}

export const Garden = React.memo(function Garden({
  user,
  progress,
  running,
}: {
  user: UserProfile;
  progress: number;
  running: boolean;
}) {
  const key = "tienlo:scene:" + user.id;
  const limit = user.isThienDao ? 10 : Math.min(10, Math.max(1, user.realm.majorIndex));
  const defaultScene = Math.min(10, Math.max(1, user.realm.majorIndex));
  // Keep realm-locked landscapes locked, but make the user-added scene available to everyone.
  const availableScenes = [
    ...Array.from({ length: limit }, (_, index) => index + 1),
    EXTRA_LANDSCAPE_ID,
  ];
  const [scene, setScene] = useState(() => read(key, defaultScene, EXTRA_LANDSCAPE_ID));
  const [auto, setAuto] = useState(() => read(key, 0, EXTRA_LANDSCAPE_ID) === 0);
  const current = auto || !availableScenes.includes(scene) ? defaultScene : scene;
  const currentName =
    current === EXTRA_LANDSCAPE_ID ? EXTRA_LANDSCAPE_NAME : landscapes[current - 1];
  const currentImage =
    current === EXTRA_LANDSCAPE_ID
      ? EXTRA_LANDSCAPE_IMAGE
      : `/images/realms/realm-${current}.webp`;

  function move(step: number) {
    const index = availableScenes.indexOf(current);
    const nextIndex = (index + step + availableScenes.length) % availableScenes.length;
    const nextScene = availableScenes[nextIndex];
    setScene(nextScene);
    setAuto(false);
    save(key, nextScene);
  }

  return (
    <div className="dao-garden" data-live={running}>
      <div
        key={current}
        className="dao-view"
        style={{
          // A local image sits beneath the Pinterest image as a visual fallback if the CDN is unavailable.
          backgroundImage: current === EXTRA_LANDSCAPE_ID
            ? `url("${EXTRA_LANDSCAPE_IMAGE}"), url("/images/realms/realm-1.webp")`
            : `url("${currentImage}")`,
        }}
      />
      <div aria-hidden="true" className="dao-fireflies">
        {Array.from({ length: 15 }, (_, i) => (
          <i
            key={i}
            style={{
              left: ((i * 37) % 98) + "%",
              bottom: ((i * 29) % 64) + "%",
              animationDelay: -i * 1.37 + "s",
            }}
          />
        ))}
      </div>
      <div className="dao-picker">
        <button disabled={availableScenes.length <= 1} aria-label="Phong cảnh trước" onClick={() => move(-1)}>
          <ChevronLeft size={16} />
        </button>
        <button
          aria-label="Theo cảnh giới hiện tại"
          aria-pressed={auto}
          title="Trở về phong cảnh theo cảnh giới hiện tại"
          onClick={() => {
            setAuto(true);
            save(key, 0);
          }}
        >
          <Mountain size={15} />
          <span aria-live="polite">{currentName}</span>
          {auto && <Check size={13} />}
        </button>
        <button disabled={availableScenes.length <= 1} aria-label="Phong cảnh tiếp theo" onClick={() => move(1)}>
          <ChevronRight size={16} />
        </button>
      </div>
      {running && (
        <div className="dao-phases" aria-label="Tiến độ phiên">
          {["Nhập định", "Tụ khí", "Vận công", "Quy nguyên"].map((s, i) => (
            <span className={progress >= i / 4 ? "lit" : ""} key={s}>
              {s}
            </span>
          ))}
        </div>
      )}
    </div>
  );
});

function formatCultivatedTime(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes || 0));
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  if (hours === 0) return `${mins} phút`;
  if (mins === 0) return `${hours.toLocaleString("vi-VN")} giờ`;
  return `${hours.toLocaleString("vi-VN")} giờ ${mins} phút`;
}

export const DailyVow = React.memo(function DailyVow({
  user,
  today,
}: {
  user: UserProfile;
  today: string;
}) {
  const key = "tienlo:goal:" + user.id;
  const [goal, setGoal] = useState(() => read(key, 60, 720));
  useEffect(()=>{const sync=()=>setGoal(read(key,60,720));window.addEventListener("goal16",sync);return()=>window.removeEventListener("goal16",sync)},[key]);
  const [edit, setEdit] = useState(false);
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = getVietnamDateKey(
      new Date(Date.parse(today + "T12:00:00+07:00") - (6 - i) * 86400000),
    );
    return {
      date,
      minutes: user.dailyStats.find((d) => d.date === date)?.minutes || 0,
    };
  });
  const done = days[6].minutes;
  const total = days.reduce((sum, d) => sum + d.minutes, 0);
  const lifetimeMinutes = Math.max(0, Math.round(user.totalFocusMinutes || 0));
  const lifetimeSessions = Math.max(0, Math.round(user.totalCompletedSessions || 0));
  return (
    <section className="daily-vow">
      <div className="vow-head">
        <strong>
          <Target size={16} /> Tâm nguyện hôm nay
        </strong>
        <button className="btn btn-ghost btn-sm" onClick={() => setEdit(!edit)}>
          {edit ? "Đóng" : "Đặt mục tiêu"}
        </button>
      </div>
      {edit ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const n = Number(new FormData(e.currentTarget).get("goal"));
            setGoal(n);
            save(key, n);window.dispatchEvent(new Event("goal16"));
            setEdit(false);
          }}
        >
          <label>
            Phút mỗi ngày{" "}
            <input
              className="input"
              name="goal"
              type="number"
              required
              min="1"
              max="720"
              defaultValue={goal}
            />
          </label>
          <button className="btn btn-primary btn-sm">Lưu</button>
        </form>
      ) : (
        <>
          <div className="vow-count">
            <b>{done}</b> / {goal} phút{" "}
            <span>
              {done >= goal ? "✦ Viên mãn" : "Còn " + (goal - done) + " phút"}
            </span>
          </div>
          <progress
            value={Math.min(goal, done)}
            max={goal}
            aria-label="Mục tiêu hôm nay"
          />
        </>
      )}
      <div className="vow-week">
        {days.map(({ date, minutes }) => (
          <div key={date} title={date + " · " + minutes + " phút"}>
            <b>{minutes || "–"}</b>
            <i style={{ height: 4 + 28 * Math.min(1, minutes / goal) }} />
            {date === today ? "Nay" : date.slice(8) + "/" + date.slice(5, 7)}
          </div>
        ))}
      </div>
      <div className="vow-meta-row">
        <small>7 ngày qua · {total.toLocaleString("vi-VN")} phút bế quan</small>
        <div className="vow-lifetime" aria-label="Tổng thời gian đã tu luyện">
          <span className="vow-lifetime-label">Đã tu luyện</span>
          <strong>{formatCultivatedTime(lifetimeMinutes)}</strong>
          <small>({lifetimeMinutes.toLocaleString("vi-VN")} phút · {lifetimeSessions.toLocaleString("vi-VN")} phiên)</small>
        </div>
      </div>
    </section>
  );
});
