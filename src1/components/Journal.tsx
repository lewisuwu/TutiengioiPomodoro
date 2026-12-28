"use client";

import React, { useEffect, useMemo, useState } from "react";

type Entry = { part: number; time: string; title: string; minutes: number; kind: string };
const labels = ["Buổi sáng", "Buổi chiều & tối", "Chưa hoàn thành"];

function download(day: string, rows: Entry[]) {
  const cells = [
    ["Ngày", "Buổi", "Giờ kết thúc / ngày tạo", "Nhiệm vụ", "Kết quả", "Phút tập trung"],
    ...rows.map((r) => [day, labels[r.part] ?? "Khác", r.time, r.title, r.kind, String(r.minutes)]),
  ];
  const csv = cells
    .map((row) => row.map((v) => '"' + (/^[\s]*[+=@-]/.test(v) ? "'" : "") + v.replaceAll('"', '""') + '"').join(","))
    .join("\r\n");
  const url = URL.createObjectURL(new Blob(["\uFEFFsep=,\r\n", csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "Nhat-ky-" + day + ".csv";
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 3000);
}

export const Journal = React.memo(function Journal({ today, revision }: { today: string; revision: string }) {
  const [picked, pick] = useState("");
  const day = picked || today;
  const [version, reload] = useState(0);
  const [data, setData] = useState<{ day: string; rows: Entry[] | null }>();
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    fetch("/api/journal?day=" + encodeURIComponent(day), { signal: controller.signal, cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error("Journal request failed");
        const rows: unknown = await res.json();
        if (!Array.isArray(rows)) throw new Error("Invalid journal response");
        if (!controller.signal.aborted) setData({ day, rows: rows as Entry[] });
      })
      .catch(() => {
        if (!controller.signal.aborted) setData({ day, rows: null });
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [day, revision, version]);

  const rows = data?.day === day ? data.rows : undefined;
  const summary = useMemo(() => ({
    minutes: rows?.reduce((n, r) => n + (Number(r.minutes) || 0), 0) ?? 0,
    completed: rows?.filter((r) => r.kind === "Xong việc").length ?? 0,
  }), [rows]);

  return (
    <section className="chronicle journal-core" aria-labelledby="journal-heading">
      <div className="journal-head">
        <div>
          <span className="journal-eyebrow">STUDY RECORD · NHẬT TRÌNH</span>
          <h3 id="journal-heading">Nhật ký tu luyện</h3>
          <p>Lưu lại từng phiên tập trung và những nhiệm vụ đã hoàn thành.</p>
        </div>
        <div className="journal-date-actions">
          <label className="journal-date-field">
            <span className="sr-only">Ngày xem</span>
            <input className="input" type="date" aria-label="Ngày xem" max={today} value={day}
              onChange={(e) => pick(e.target.value > today ? "" : e.target.value)} />
          </label>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => { pick(""); reload((n) => n + 1); }}>Hôm nay</button>
          <button type="button" className="btn btn-primary btn-sm" disabled={!rows?.length} onClick={() => rows && download(day, rows)}>Xuất CSV</button>
        </div>
      </div>

      {loading && !rows && <div className="journal-state" role="status"><span className="journal-state-mark" /> Đang mở sổ tu luyện…</div>}
      {!loading && rows === null && (
        <div className="journal-state journal-state-error" role="alert">
          <strong>Chưa thể tải nhật ký.</strong>
          <span>Kiểm tra kết nối rồi thử tải lại dữ liệu.</span>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => reload((n) => n + 1)}>Thử lại</button>
        </div>
      )}
      {rows && (
        <>
          <div className="journal-summary" aria-live="polite">
            <article><span>Tổng tập trung</span><strong>{summary.minutes.toLocaleString("vi-VN")} <small>phút</small></strong></article>
            <article><span>Nhiệm vụ hoàn tất</span><strong>{summary.completed.toLocaleString("vi-VN")}</strong></article>
            <p>Giờ Việt Nam · Theo giờ kết thúc phiên hoặc thời điểm đánh dấu hoàn thành.</p>
          </div>
          {rows.length === 0 && <div className="journal-empty"><span aria-hidden="true">✧</span><strong>Trang nhật ký còn trống</strong><p>Chưa có hoạt động nào được ghi nhận trong ngày này.</p></div>}
          <div className="journal-groups">
            {labels.map((label, i) => {
              const part = rows.filter((r) => r.part === i);
              const minutes = part.reduce((n, r) => n + (Number(r.minutes) || 0), 0);
              return (
                <section className="journal-group" key={label}>
                  <div className="journal-group-head">
                    <h4><span aria-hidden="true">{i === 0 ? "☀" : i === 1 ? "☾" : "◇"}</span>{label}</h4>
                    <small>{i === 2 ? `${part.length} việc` : `${minutes} phút`}</small>
                  </div>
                  {part.length ? (
                    <div className="journal-table-wrap">
                      <table className="journal-table">
                        <thead><tr><th>{i === 2 ? "Ngày tạo" : "Giờ"}</th><th>Nhiệm vụ</th><th>{i === 2 ? "Trạng thái" : "Kết quả"}</th></tr></thead>
                        <tbody>{part.map((r, k) => (
                          <tr key={`${r.time}-${r.title}-${k}`}>
                            <td data-label={i === 2 ? "Ngày tạo" : "Giờ"}>{r.time}</td>
                            <td data-label="Nhiệm vụ" className="journal-task-title">{r.title}</td>
                            <td data-label={i === 2 ? "Trạng thái" : "Kết quả"}><span className={`journal-result ${r.minutes ? "is-complete" : "is-pending"}`}>{r.minutes ? `${r.minutes} phút` : r.kind}</span></td>
                          </tr>
                        ))}</tbody>
                      </table>
                    </div>
                  ) : <p className="journal-group-empty">Chưa có hoạt động trong mục này.</p>}
                </section>
              );
            })}
          </div>
          <p className="journal-footnote">Buổi sáng được tính trước 12 giờ. Việc tồn gồm cả nhiệm vụ từ ngày trước; dữ liệu cũ thiếu giờ hoàn thành chỉ hiển thị qua các phiên đã lưu.</p>
        </>
      )}
    </section>
  );
});
