"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import type { TaskItem } from "@/lib/types";

const periods = ["Sáng", "Chiều & tối"] as const;

export const Planner = React.memo(function Planner({
  today,
  tasks,
  onSave,
}: {
  today: string;
  tasks: TaskItem[];
  onSave: (rows: TaskItem[]) => void;
}) {
  const book = useRef<HTMLDialogElement>(null);
  const [draft, write] = useState<[string, string]>(["", ""]);
  const [selectedDay, setSelectedDay] = useState(today);
  useEffect(() => setSelectedDay(today), [today]);
  const [targets, target] = useState<Record<string, number>>({});
  const [saving, save] = useState(false);
  const [error, warn] = useState("");

  // Stable key by period:lineIndex so typing in textarea NEVER unmounts/remounts <select> DOM nodes!
  const entries = useMemo(
    () =>
      draft.flatMap((text, periodIdx) =>
        text
          .split("\n")
          .map((line, index) => ({
            title: line.trim(),
            period: periods[periodIdx],
            key: `${periodIdx}:${index}`,
          }))
          .filter((entry) => entry.title)
      ),
    [draft]
  );

  const plan = useMemo(
    () =>
      entries.map(({ title, period, key }) => ({
        title,
        period,
        targetSessions: targets[key] ?? 1,
      })),
    [entries, targets]
  );

  const totalSessions = useMemo(
    () => plan.reduce((n, t) => n + t.targetSessions, 0),
    [plan]
  );

  async function submit() {
    if (saving) return;
    if (!selectedDay || selectedDay < today) {
      return warn("Vui lòng chọn hôm nay hoặc một ngày trong tương lai.");
    }
    if (plan.length > 40 || plan.some((t) => t.title.length > 120)) {
      return warn("Tối đa 40 việc mỗi lần, 120 ký tự mỗi dòng.");
    }
    save(true);
    warn("");
    try {
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan, day: selectedDay }),
      });
      if (!res.ok) throw Error();
      onSave((await res.json()).tasks);
      write(["", ""]);
      target({});
      book.current?.close();
    } catch {
      warn("Chưa xác nhận được kế hoạch. Kiểm tra danh sách trước khi lưu lại.");
    } finally {
      save(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className="open-scroll"
        onClick={() => book.current?.showModal()}
      >
        ✧　Lập kế hoạch sáng & chiều tối　↗
      </button>
      <dialog
        className="day-scroll"
        ref={book}
        aria-label="Sổ tu luyện"
        onKeyDown={(e) => e.stopPropagation()}
        onCancel={(e) => {
          if (saving) e.preventDefault();
        }}
      >
        <header>
          <button
            type="button"
            aria-label="Đóng"
            disabled={saving}
            onClick={() => book.current?.close()}
          >
            ×
          </button>
          <small>NHẬT TRÌNH　/　{selectedDay.split("-").reverse().join(".")}</small>
          <h2>Sổ tu luyện</h2>
          <p>Mỗi dòng là một nhiệm vụ mới.</p>
        </header>
        <div className="planner-date-field">
          <label htmlFor="planner-task-day">Ngày thực hiện nhiệm vụ</label>
          <input
            id="planner-task-day"
            type="date"
            className="input"
            value={selectedDay}
            min={today}
            disabled={saving}
            onChange={(e) => setSelectedDay(e.target.value)}
          />
          <small>{selectedDay === today ? "Kế hoạch cho hôm nay" : selectedDay === new Date(new Date(today + "T00:00:00").getTime() + 86400000).toLocaleDateString("en-CA") ? "Kế hoạch cho ngày mai" : "Kế hoạch cho ngày đã chọn"}</small>
        </div>
        <div className="leaves">
          {periods.map((period, i) => (
            <section key={period}>
              <h3>
                {i ? "☾" : "☀"}　{period}
              </h3>
              {tasks
                .filter((t) => t.category === selectedDay + " · " + period)
                .map((t) => (
                  <p key={t.id}>
                    {t.status === "DONE" ? "✓" : "◇"} {t.title} ·{" "}
                    {t.completedSessions}/{t.targetSessions} phiên
                  </p>
                ))}
              <textarea
                aria-label={"Việc mới " + period}
                disabled={saving}
                value={draft[i]}
                placeholder={
                  i
                    ? "Làm bài tập Git\nLuyện nói tiếng Anh"
                    : "Ôn vòng lặp C++\nGiải bài tích phân"
                }
                onChange={(e) => {
                  const val = e.target.value;
                  write((prev) => (i === 0 ? [val, prev[1]] : [prev[0], val]));
                }}
              />
              {entries
                .filter((entry) => entry.period === period)
                .map((entry) => (
                  <label className="planner-session-row" key={entry.key}>
                    <span>{entry.title}</span>
                    <select
                      aria-label={`Số phiên cho ${entry.title}`}
                      disabled={saving}
                      value={targets[entry.key] ?? 1}
                      onChange={(e) => {
                        const num = Number(e.target.value);
                        target((old) => ({ ...old, [entry.key]: num }));
                      }}
                    >
                      {Array.from({ length: 20 }, (_, index) => (
                        <option key={index} value={index + 1}>
                          {index + 1} phiên
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
            </section>
          ))}
        </div>
        {error && <p role="alert">{error}</p>}
        <footer>
          <span>
            {plan.length} việc mới · {totalSessions} phiên
          </span>
          <button
            type="button"
            disabled={!plan.length || saving}
            onClick={submit}
          >
            {saving ? "Đang lưu…" : "Lưu kế hoạch"}
          </button>
        </footer>
      </dialog>
    </>
  );
});
