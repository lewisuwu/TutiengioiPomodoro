"use client";

import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import type { RealMemberItem } from "@/lib/types";
import { formatAchievementProgress, getCultivationAchievements } from "@/lib/achievements";
import { Clock, Flame, TrendingDown, TrendingUp, Trophy, X } from "lucide-react";

export function formatHoursMins(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes || 0));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h === 0) return `${m}p`;
  if (m === 0) return `${h.toLocaleString("vi-VN")}g`;
  return `${h.toLocaleString("vi-VN")}g ${m}p`;
}

export function formatLastActive(iso?: string | null): string {
  if (!iso) return "Chưa rõ";
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "Chưa rõ";
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return "Vừa xong";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} phút trước`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} giờ trước`;
  const diffDays = Math.floor(diffSec / 86400);
  if (diffDays === 1) return "Hôm qua";
  if (diffDays < 30) return `${diffDays} ngày trước`;
  return new Date(ms).toLocaleDateString("vi-VN");
}

export function MemberProfileModal({
  member,
  rank,
  isMe,
  onClose,
  equippedAchievementIds = [],
  onToggleAchievement,
}: {
  member: RealMemberItem;
  rank: number;
  isMe: boolean;
  onClose: () => void;
  equippedAchievementIds?: string[];
  onToggleAchievement?: (achievementId: string) => void;
}) {
  const [range, setRange] = useState<7 | 14>(14);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  const achievements = getCultivationAchievements(member);
  const unlockedAchievements = achievements.filter((achievement) => achievement.unlocked);
  const rawSeries = member.dailySeries ?? [];
  const series = useMemo(
    () => (rawSeries.length > range ? rawSeries.slice(rawSeries.length - range) : rawSeries),
    [rawSeries, range]
  );

  const stats = useMemo(() => {
    const vals = series.map((p) => p.minutes);
    const total = vals.reduce((a, b) => a + b, 0);
    const high = vals.length ? Math.max(...vals) : 0;
    const low = vals.length ? Math.min(...vals) : 0;
    const avg = vals.length ? Math.round(total / vals.length) : 0;
    const last = vals.length ? vals[vals.length - 1] : 0;
    const prev = vals.length > 1 ? vals[vals.length - 2] : 0;
    const delta = last - prev;
    const pct = prev > 0 ? Math.round((delta / prev) * 100) : last > 0 ? 100 : 0;
    return { total, high, low, avg, last, prev, delta, pct };
  }, [series]);

  const isUp = stats.delta >= 0;
  const lineColor = isUp ? "#22c55e" : "#f43f5e";
  const W = 540;
  const H = 176;
  const padL = 34;
  const padR = 14;
  const padT = 16;
  const padB = 34;
  const chartW = W - padL - padR;
  const chartH = H - padT - padB;
  const maxVal = Math.max(30, stats.high);

  const points = useMemo(() => {
    if (series.length === 0) return [];
    const denom = Math.max(1, series.length - 1);
    return series.map((p, i) => {
      const x = padL + (i / denom) * chartW;
      const y = padT + chartH - (p.minutes / maxVal) * chartH;
      return { ...p, x, y, i };
    });
  }, [series, chartW, chartH, maxVal]);

  const linePath = points
    .map((pt, i) => `${i === 0 ? "M" : "L"} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(" ");
  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padT + chartH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padT + chartH).toFixed(1)} Z`
      : "";

  const activePoint = hoverIdx !== null && points[hoverIdx] ? points[hoverIdx] : points[points.length - 1];
  const gradId = `stockGrad-${member.id.replace(/[^a-zA-Z0-9]/g, "")}`;

  if (!mounted) return null;

  return createPortal(
    <div
      className="member-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Hồ sơ đạo hữu ${member.daoHieu}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="member-modal-card">
        <div className="member-modal-head">
          <div className="member-modal-title">
            <span className="member-rank-pill font-mono">#{rank}</span>
            <span className="sect-dot" style={{ background: member.sectColor, width: 11, height: 11 }} />
            <div>
              <div className="member-name-row">
                <h3>{member.daoHieu}</h3>
                {isMe && <span className="tag">Bạn</span>}
                <span className="tag">{member.realmName}</span>
              </div>
              <div className="member-sub-row">
                <span className="font-mono">@{member.username}</span>
                <span>· {member.sectName}</span>
                <span>· Truy cập: {formatLastActive(member.lastActiveAt)}</span>
                <span>· Nhập môn: {new Date(member.createdAt).toLocaleDateString("vi-VN")}</span>
              </div>
            </div>
          </div>
          <button type="button" className="btn btn-ghost btn-sm icon-only-btn" onClick={onClose} aria-label="Đóng hồ sơ">
            <X size={16} />
          </button>
        </div>

        {/* Game Profile KPI Strip */}
        <div className="member-kpi-grid">
          <div className="member-kpi">
            <span className="member-kpi-label"><Flame size={13} /> Streak</span>
            <strong className="member-kpi-value is-streak">{member.streakDays} ngày</strong>
            <small>Chuỗi tu luyện liên tiếp</small>
          </div>
          <div className="member-kpi">
            <span className="member-kpi-label"><Clock size={13} /> Tổng giờ</span>
            <strong className="member-kpi-value">{formatHoursMins(member.totalFocusMinutes ?? 0)}</strong>
            <small>{(member.totalCompletedSessions ?? 0).toLocaleString("vi-VN")} phiên hoàn tất</small>
          </div>
          <div className="member-kpi">
            <span className="member-kpi-label"><Trophy size={13} /> Tu Vi (Linh Khí)</span>
            <strong className="member-kpi-value">{member.currentExp.toLocaleString("vi-VN")}</strong>
            <small>
              Ngày {member.dayMinutes ?? 0}p · Tuần {formatHoursMins(member.weekMinutes ?? 0)} · Tháng {formatHoursMins(member.monthMinutes ?? 0)}
            </small>
          </div>
        </div>

        {/* Cultivation achievement collection */}
        <section className="member-achievements">
          <div className="member-achievements-head">
            <div>
              <h4>🏆 Thiên Mệnh Thành Tựu</h4>
              <p>{unlockedAchievements.length}/{achievements.length} đạo ấn đã khai mở</p>
            </div>
            <span className="member-achievement-count">{Math.round((unlockedAchievements.length / achievements.length) * 100)}%</span>
          </div>
          <div className="member-achievements-grid">
            {achievements.map((achievement) => {
              const progress = Math.min(100, Math.round((achievement.current / achievement.target) * 100));
              return (
                <div key={achievement.id} className={`member-achievement ${achievement.unlocked ? "is-unlocked" : "is-locked"}`}>
                  <span className="member-achievement-icon" aria-hidden="true">{achievement.icon}</span>
                  <div className="member-achievement-copy">
                    <div className="member-achievement-title-row">
                      <strong>{achievement.name}</strong>
                      <span className={`achievement-rarity rarity-${achievement.rarity.replace(" phẩm", "").toLowerCase()}`}>{achievement.rarity}</span>
                    </div>
                    <small>{achievement.description}</small>
                    <div className="achievement-progress-track" aria-label={`Tiến độ ${progress}%`}>
                      <span style={{ width: `${progress}%` }} />
                    </div>
                    <small className="achievement-progress-label">
                      {achievement.unlocked ? "Đã khai mở" : `${formatAchievementProgress(achievement.current, achievement.unit)} / ${formatAchievementProgress(achievement.target, achievement.unit)}`}
                    </small>
                  </div>
                  {achievement.unlocked && (
                    <div className="member-achievement-actions">
                      <span className="achievement-check" title="Đã đạt">✓</span>
                      {isMe && onToggleAchievement && (
                        <button
                          type="button"
                          className={`achievement-equip-btn ${equippedAchievementIds.includes(achievement.id) ? "is-equipped" : ""}`}
                          onClick={() => onToggleAchievement(achievement.id)}
                          aria-pressed={equippedAchievementIds.includes(achievement.id)}
                          title={equippedAchievementIds.includes(achievement.id) ? "Bỏ gắn danh hiệu" : "Gắn danh hiệu"}
                        >
                          {equippedAchievementIds.includes(achievement.id) ? "Đang gắn · Bỏ gắn" : "Gắn danh hiệu"}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {isMe && (
            <p className="member-achievement-equip-note">
              Chọn tối đa 2 danh hiệu đã khai mở để hiển thị trên bảng xếp hạng.
              Đang gắn {equippedAchievementIds.length}/2.
            </p>
          )}
        </section>

        {/* Stock-Market-Style Performance Chart */}
        <div className="stock-panel">
          <div className="stock-head">
            <div>
              <div className="stock-ticker">
                <span className="font-mono">{member.username.toUpperCase()}</span>
                <span className="stock-badge">PHONG ĐỘ TU LUYỆN</span>
              </div>
              <div className="stock-price-row">
                <strong className="font-mono">{activePoint ? activePoint.minutes : stats.last} phút</strong>
                <span className={`stock-delta font-mono ${isUp ? "is-up" : "is-down"}`}>
                  {isUp ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
                  {stats.delta >= 0 ? "+" : ""}
                  {stats.delta}p ({stats.pct >= 0 ? "+" : ""}
                  {stats.pct}%)
                </span>
                {activePoint && <small className="stock-date-hint">Ngày {activePoint.label}</small>}
              </div>
            </div>
            <div className="stock-range-pills" role="tablist" aria-label="Khung thời gian biểu đồ">
              <button
                type="button"
                className={range === 7 ? "active" : ""}
                onClick={() => {
                  setRange(7);
                  setHoverIdx(null);
                }}
              >
                7N
              </button>
              <button
                type="button"
                className={range === 14 ? "active" : ""}
                onClick={() => {
                  setRange(14);
                  setHoverIdx(null);
                }}
              >
                14N
              </button>
            </div>
          </div>

          <div className="stock-chart-wrap">
            {points.length === 0 ? (
              <div className="stock-empty">Chưa có dữ liệu phiên tu luyện để vẽ biểu đồ.</div>
            ) : (
              <svg viewBox={`0 0 ${W} ${H}`} className="stock-svg" role="img" aria-label="Biểu đồ phong độ tu luyện">
                <defs>
                  <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={lineColor} stopOpacity="0.34" />
                    <stop offset="100%" stopColor={lineColor} stopOpacity="0.02" />
                  </linearGradient>
                </defs>
                {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                  const y = padT + chartH - t * chartH;
                  return (
                    <g key={t}>
                      <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="rgba(255,255,255,0.08)" strokeDasharray="3 4" />
                      <text x={padL - 6} y={y + 3} textAnchor="end" fontSize="9.5" fill="rgba(235,226,204,0.58)">
                        {Math.round(t * maxVal)}
                      </text>
                    </g>
                  );
                })}
                {/* Mini volume bars */}
                {points.map((pt) => {
                  const bh = Math.max(2, (pt.minutes / maxVal) * 20);
                  return (
                    <rect
                      key={`v-${pt.date}`}
                      x={pt.x - 4}
                      y={padT + chartH + 20 - bh}
                      width="8"
                      height={bh}
                      rx="1.5"
                      fill={pt.minutes > 0 ? lineColor : "rgba(255,255,255,0.12)"}
                      opacity={activePoint?.date === pt.date ? 0.9 : 0.35}
                    />
                  );
                })}
                {areaPath && <path d={areaPath} fill={`url(#${gradId})`} />}
                {linePath && <path d={linePath} fill="none" stroke={lineColor} strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" />}
                {activePoint && (
                  <line
                    x1={activePoint.x}
                    y1={padT}
                    x2={activePoint.x}
                    y2={padT + chartH}
                    stroke={lineColor}
                    strokeWidth="1"
                    strokeDasharray="3 3"
                    opacity="0.65"
                  />
                )}
                {points.map((pt, idx) => (
                  <g
                    key={pt.date}
                    onMouseEnter={() => setHoverIdx(idx)}
                    onClick={() => setHoverIdx(idx)}
                    style={{ cursor: "pointer" }}
                  >
                    <circle cx={pt.x} cy={pt.y} r="10" fill="transparent" />
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={activePoint?.date === pt.date ? 4.5 : 2.6}
                      fill={activePoint?.date === pt.date ? "#fff" : lineColor}
                      stroke={lineColor}
                      strokeWidth="2"
                    />
                    {(idx % (range === 14 ? 2 : 1) === 0 || idx === points.length - 1) && (
                      <text x={pt.x} y={H - 3} textAnchor="middle" fontSize="9" fill="rgba(235,226,204,0.62)">
                        {pt.label}
                      </text>
                    )}
                  </g>
                ))}
              </svg>
            )}
          </div>

          <div className="stock-ohlc-row font-mono">
            <span>Cao nhất: <b>{stats.high}p</b></span>
            <span>Thấp nhất: <b>{stats.low}p</b></span>
            <span>TB/ngày: <b>{stats.avg}p</b></span>
            <span>Tổng {range}N: <b>{formatHoursMins(stats.total)}</b></span>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
