"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Calendar, CheckCircle2, Clock3, Flame, Footprints, Layers3, Sparkles } from "lucide-react";
import type { UserProfile } from "@/lib/types";

type CompletedStudyRow = {
  id: string;
  date: string;
  minutes: number;
  code: string | null;
  taskTitle: string | null;
};

type PlannerNotebookRow = {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  courseCode: string;
  courseName: string;
  goal: string;
  focusType: string;
  savedAt: string;
};

type FootprintGroup = {
  title: string;
  sessions: number;
  minutes: number;
  latestDate: string;
};

export function AcademyStudyFootprint({ user }: { user?: UserProfile }) {
  const [rows, setRows] = useState<CompletedStudyRow[]>([]);
  const [plannerRows, setPlannerRows] = useState<PlannerNotebookRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/study", { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Không tải được dấu chân tu luyện.");
        const data = await response.json();
        if (!controller.signal.aborted) {
          setRows(Array.isArray(data.rows) ? data.rows : []);
          setPlannerRows(Array.isArray(data.plannerRows) ? data.plannerRows : []);
          setFailed(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  const groups = useMemo(() => {
    const map = new Map<string, FootprintGroup>();
    for (const row of rows) {
      const title = row.taskTitle?.trim() || "Other";
      const current = map.get(title) ?? {
        title,
        sessions: 0,
        minutes: 0,
        latestDate: row.date,
      };
      current.sessions += 1;
      current.minutes += row.minutes;
      if (row.date > current.latestDate) current.latestDate = row.date;
      map.set(title, current);
    }
    return Array.from(map.values()).sort((a, b) => {
      if (a.title === "Other") return 1;
      if (b.title === "Other") return -1;
      return b.minutes - a.minutes || a.title.localeCompare(b.title, "vi");
    });
  }, [rows]);

  const totalMinutes = rows.reduce((sum, row) => sum + row.minutes, 0);

  return (
    <section className="academy-footprint">
      <div className="academy-footprint-head">
        <div>
          <span className="academy-footprint-eyebrow"><Footprints size={13} /> HÀNH TRÌNH HỌC TẬP</span>
          <h3>Dấu chân tu luyện</h3>
          <p>Các nhiệm vụ đã hoàn thành qua những phiên bế quan tập trung.</p>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "flex-end", gap: 10 }}>
          {user && (
            <>
              <div className="academy-footprint-total">
                <strong>{user.streakDays}</strong>
                <span><Flame size={12} style={{ display: "inline", verticalAlign: "middle" }} /> ngày streak</span>
                <small>Chuỗi học hiện tại</small>
              </div>
              <div className="academy-footprint-total">
                <strong style={{ fontSize: "clamp(0.9rem, 2vw, 1.2rem)" }}>{user.realm.fullName}</strong>
                <span><Sparkles size={12} style={{ display: "inline", verticalAlign: "middle" }} /> Tu vi hiện tại</span>
                <small>{user.currentExp.toLocaleString("vi-VN")} Linh Khí</small>
              </div>
            </>
          )}
          <div className="academy-footprint-total">
            <strong>{rows.length}</strong>
            <span>phiên hoàn tất</span>
            <small>{Math.floor(totalMinutes / 60)}g {totalMinutes % 60}p tích lũy</small>
          </div>
        </div>
      </div>

      {plannerRows.length > 0 && (
        <div className="academy-footprint-notebook" style={{ marginTop: 18 }}>
          <div className="academy-footprint-eyebrow"><Sparkles size={13} /> SỔ TAY KẾ HOẠCH HỌC TẬP ĐÃ LƯU</div>
          <p className="academy-footprint-empty">Các nhiệm vụ đã được lưu cố định theo ngày; tạo lại thời khóa biểu sẽ không xóa lịch sử này.</p>
          <div className="academy-footprint-list">
            {[...plannerRows].sort((a, b) => b.date.localeCompare(a.date) || a.startTime.localeCompare(b.startTime)).map((item) => (
              <article className="academy-footprint-row" key={item.id}>
                <span className="academy-footprint-icon"><Calendar size={16} /></span>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <strong>{item.courseCode} · {item.courseName}</strong>
                  <small>{item.date} · {item.startTime}–{item.endTime} · {item.durationMinutes} phút</small>
                  <p>{item.goal || "Chưa có mục tiêu cụ thể"}</p>
                </div>
                <span className="academy-footprint-notebook-tag">Đã lưu</span>
              </article>
            ))}
          </div>
        </div>
      )}

      {loading ? (
        <p className="academy-footprint-empty">Đang thu thập dấu chân tu luyện…</p>
      ) : failed ? (
        <p className="academy-footprint-empty">Chưa tải được lịch sử học tập. Hãy tải lại trang để thử lại.</p>
      ) : groups.length === 0 ? (
        <p className="academy-footprint-empty">Chưa có nhiệm vụ nào được ghi nhận hoàn thành.</p>
      ) : (
        <div className="academy-footprint-list">
          {groups.map((group) => (
            <article className={group.title === "Other" ? "academy-footprint-row is-other" : "academy-footprint-row"} key={group.title}>
              <span className="academy-footprint-icon">
                {group.title === "Other" ? <Layers3 size={16} /> : <CheckCircle2 size={16} />}
              </span>
              <div className="academy-footprint-copy">
                <strong>{group.title}</strong>
                <small>Hoàn thành gần nhất: {group.latestDate}</small>
              </div>
              <div className="academy-footprint-metrics">
                <b>{group.sessions} phiên</b>
                <small><Clock3 size={12} /> {Math.floor(group.minutes / 60)}g {group.minutes % 60}p</small>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
