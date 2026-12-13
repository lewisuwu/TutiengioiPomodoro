"use client";

import React, { useState } from "react";
import { SPIRIT_ELEMENTS } from "@/lib/realms";
import type { UserProfile, WorldSyncData } from "@/lib/types";
import { Crown, RefreshCw, ScrollText, Shield, UserPlus, Users } from "lucide-react";

interface WorldPlazaProps {
  user: UserProfile;
  world: WorldSyncData | null;
  onRefreshWorld: () => Promise<void>;
  onRefreshAll: () => Promise<void>;
  onNotify: (msg: string) => void;
}

export function WorldPlaza({
  user,
  world,
  onRefreshWorld,
  onRefreshAll,
  onNotify,
}: WorldPlazaProps) {
  const [syncing, setSyncing] = useState(false);
  const [showFoundForm, setShowFoundForm] = useState(false);
  const [newSectName, setNewSectName] = useState("");
  const [newSectSlogan, setNewSectSlogan] = useState("");
  const [newSectElement, setNewSectElement] = useState(user.spiritRoot || "MOC");
  const [newSectColor, setNewSectColor] = useState("#2E6F5E");
  const [recruitCount, setRecruitCount] = useState(2);

  // Recruit single extra bot
  const [botNameInput, setBotNameInput] = useState("");
  const [botArchetype, setBotArchetype] = useState<"TRYHARD" | "STEADY" | "CASUAL">("STEADY");

  async function handleSync() {
    setSyncing(true);
    try {
      await onRefreshWorld();
      onNotify("Đã đồng bộ tiến độ tu luyện mới nhất của các đạo hữu và Tông Môn!");
    } finally {
      setSyncing(false);
    }
  }

  async function handleFoundSect(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/sects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newSectName,
        slogan: newSectSlogan,
        element: newSectElement,
        accentColor: newSectColor,
        recruitCount,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      onNotify(data.error || "Không thể khai tông lập phái.");
      return;
    }
    setNewSectName("");
    setNewSectSlogan("");
    setShowFoundForm(false);
    onNotify(
      `Chúc mừng Chưởng Môn! Đã sáng lập ${data.sect.name} và chiêu mộ ${data.recruited.length} đệ tử Bot.`
    );
    await Promise.all([onRefreshAll(), onRefreshWorld()]);
  }

  async function handleJoinSect(sectId: number, sectName: string) {
    const res = await fetch("/api/sects/join", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sectId }),
    });
    const data = await res.json();
    if (!res.ok) {
      onNotify(data.error || "Không thể chuyển Tông Môn.");
      return;
    }
    onNotify(`Bạn đã chính thức gia nhập ${sectName}!`);
    await Promise.all([onRefreshAll(), onRefreshWorld()]);
  }

  async function handleRecruitBot(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/sects/join", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "recruit_bot",
        botName: botNameInput,
        archetype: botArchetype,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      onNotify(data.error || "Không thể chiêu mộ thêm đệ tử.");
      return;
    }
    setBotNameInput("");
    onNotify(`Đã chiêu mộ ${data.bot.daoHieu} vào ${user.sect?.name ?? "Tông Môn"}!`);
    await Promise.all([onRefreshAll(), onRefreshWorld()]);
  }

  const sects = world?.sectLeaderboard || [];
  const cultivators = world?.cultivatorLeaderboard || [];
  const activeBots = world?.activeBots || [];
  const logs = world?.worldLogs || [];

  return (
    <div className="stack-lg">
      {/* Top Action Bar */}
      <section className="surface">
        <div className="row-wrap" style={{ justifyContent: "space-between" }}>
          <div>
            <h2 style={{ fontSize: "1.25rem" }}>Tu Tiên Giới & Tông Môn Tranh Bá</h2>
            <p className="surface-subtitle">
              Theo dõi các đạo hữu Bot đang bế quan thời gian thực, tranh hạng Tông Môn hoặc tự khai tông lập phái.
            </p>
            <p
              className="font-serif"
              style={{
                marginTop: 4,
                fontSize: "0.82rem",
                fontStyle: "italic",
                color: "var(--accent-gold)",
              }}
            >
              ✦ Thế giới được vận hành bởi Thiên Đạo mang tên Lewis
            </p>
          </div>
          <div className="row-wrap">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setShowFoundForm((v) => !v)}
              id="btn-toggle-found-sect"
            >
              <Crown size={15} />
              {showFoundForm ? "Đóng biểu mẫu" : "Tự Khai Tông Lập Phái"}
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={handleSync}
              disabled={syncing}
              id="btn-sync-world"
            >
              <RefreshCw size={15} />
              {syncing ? "Đang cảm ứng..." : "Đồng bộ Thế Giới"}
            </button>
          </div>
        </div>

        {showFoundForm && (
          <form
            onSubmit={handleFoundSect}
            className="stack-md"
            style={{
              marginTop: 18,
              paddingTop: 18,
              borderTop: "1px solid var(--border-subtle)",
            }}
          >
            <div className="grid-two-col" style={{ gap: 14 }}>
              <div className="field-group">
                <label className="field-label" htmlFor="sect-name">
                  Tên Tông Môn Mới
                </label>
                <input
                  id="sect-name"
                  className="input"
                  placeholder="vd: Trường Sinh Đạo Viện"
                  value={newSectName}
                  onChange={(e) => setNewSectName(e.target.value)}
                  required
                />
              </div>
              <div className="field-group">
                <label className="field-label" htmlFor="sect-slogan">
                  Tôn Chỉ Tông Môn
                </label>
                <input
                  id="sect-slogan"
                  className="input"
                  placeholder="vd: Kiên trì mỗi ngày, tích tiểu thành đại đạo"
                  value={newSectSlogan}
                  onChange={(e) => setNewSectSlogan(e.target.value)}
                />
              </div>
            </div>

            <div className="row-wrap">
              <div className="field-group" style={{ minWidth: 180 }}>
                <label className="field-label" htmlFor="sect-el">
                  Ngũ Hành Chủ Đạo
                </label>
                <select
                  id="sect-el"
                  className="select"
                  value={newSectElement}
                  onChange={(e) => setNewSectElement(e.target.value)}
                >
                  {SPIRIT_ELEMENTS.map((el) => (
                    <option key={el.code} value={el.code}>
                      {el.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field-group" style={{ width: 130 }}>
                <label className="field-label" htmlFor="sect-bots">
                  Chiêu mộ Bot
                </label>
                <select
                  id="sect-bots"
                  className="select"
                  value={recruitCount}
                  onChange={(e) => setRecruitCount(Number(e.target.value))}
                >
                  <option value={1}>1 đệ tử Bot</option>
                  <option value={2}>2 đệ tử Bot</option>
                  <option value={3}>3 đệ tử Bot</option>
                  <option value={4}>4 đệ tử Bot</option>
                </select>
              </div>
              <div className="field-group">
                <label className="field-label" htmlFor="sect-color">
                  Màu Tông Môn
                </label>
                <input
                  id="sect-color"
                  type="color"
                  value={newSectColor}
                  onChange={(e) => setNewSectColor(e.target.value)}
                  style={{ width: 52, height: 42, border: "none", background: "transparent", cursor: "pointer" }}
                />
              </div>
              <div style={{ marginLeft: "auto", alignSelf: "flex-end" }}>
                <button type="submit" className="btn btn-jade" id="btn-submit-found-sect">
                  <Crown size={16} />
                  Lập Phái Ngay
                </button>
              </div>
            </div>
          </form>
        )}
      </section>

      <div className="grid-two-col">
        {/* Sect Leaderboard */}
        <section className="surface stack-md">
          <div className="surface-header" style={{ marginBottom: 4 }}>
            <div>
              <h2>Tông Môn Bảng</h2>
              <p className="surface-subtitle">
                Tổng điểm cống hiến từ các phiên bế quan của toàn thể đồng môn
              </p>
            </div>
            <Shield size={18} color="var(--accent-gold)" />
          </div>

          <div className="stack-sm">
            {sects.map((sect) => {
              const isMine = user.sectId === sect.id;
              return (
                <div
                  key={sect.id}
                  className={`list-item ${isMine ? "selected" : ""}`}
                  style={{ alignItems: "flex-start" }}
                >
                  <div className="list-item-main stack-sm" style={{ gap: 3 }}>
                    <div className="bot-name-line">
                      <span className="font-mono" style={{ fontWeight: 700, minWidth: 24 }}>
                        #{sect.rank}
                      </span>
                      <span
                        className="sect-dot"
                        style={{ background: sect.accentColor }}
                      />
                      <strong style={{ fontSize: "0.95rem" }}>{sect.name}</strong>
                      {isMine && <span className="tag">Tông Môn của bạn</span>}
                      {sect.isCustom && <span className="tag">Tự Lập</span>}
                    </div>
                    <div className="list-item-sub">{sect.slogan}</div>
                    <div className="list-item-sub">
                      {sect.memberCount ?? 0} đệ tử · Cống hiến:{" "}
                      <strong className="font-mono">
                        {sect.totalContribution.toLocaleString("vi-VN")}
                      </strong>
                    </div>
                  </div>
                  {!isMine && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => handleJoinSect(sect.id, sect.name)}
                    >
                      Bái nhập
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Recruit extra bot to current sect */}
          {user.sect && (
            <form
              onSubmit={handleRecruitBot}
              className="stack-sm"
              style={{
                paddingTop: 14,
                borderTop: "1px solid var(--border-subtle)",
              }}
            >
              <div className="field-label">
                Chiêu mộ thêm Đệ Tử Bot vào {user.sect.name}
              </div>
              <div className="row-wrap">
                <input
                  className="input"
                  style={{ flex: 1, minWidth: 150 }}
                  placeholder="Đạo hiệu Bot (để trống = ngẫu nhiên)"
                  value={botNameInput}
                  onChange={(e) => setBotNameInput(e.target.value)}
                />
                <select
                  className="select"
                  style={{ width: 150 }}
                  value={botArchetype}
                  onChange={(e) =>
                    setBotArchetype(e.target.value as "TRYHARD" | "STEADY" | "CASUAL")
                  }
                >
                  <option value="TRYHARD">Cuồng Tu (Chăm)</option>
                  <option value="STEADY">Cần Mẫn (Đều)</option>
                  <option value="CASUAL">Tùy Hứng</option>
                </select>
                <button type="submit" className="btn btn-secondary btn-sm" id="btn-recruit-bot">
                  <UserPlus size={15} />
                  Chiêu Mộ
                </button>
              </div>
            </form>
          )}
        </section>

        {/* Live Meditating Bots + World Logs */}
        <div className="stack-lg">
          <section className="surface">
            <div className="surface-header">
              <div>
                <h2>Quảng Trường Bế Quan Trực Tuyến</h2>
                <p className="surface-subtitle">
                  Các đạo hữu Bot đang học song song theo khung giờ thực tế
                </p>
              </div>
              <Users size={18} color="var(--accent-secondary)" />
            </div>

            <div className="stack-sm">
              {activeBots.map((bot) => {
                const pct = Math.min(
                  100,
                  Math.round(
                    (bot.elapsedSeconds / (bot.plannedMinutes * 60)) * 100
                  )
                );
                const remMin = Math.ceil(bot.remainingSeconds / 60);
                return (
                  <div key={bot.id} className="bot-row">
                    <div className="bot-row-top">
                      <div className="bot-name-line">
                        <span
                          className="sect-dot"
                          style={{ background: bot.sectColor }}
                        />
                        <strong>{bot.daoHieu}</strong>
                        <span className="tag">{bot.realmName}</span>
                      </div>
                      <span className="font-mono" style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>
                        {bot.plannedMinutes}p · còn ~{remMin}p
                      </span>
                    </div>
                    <div className="list-item-sub">
                      {bot.sectName} — {bot.activityText}
                    </div>
                    <div className="bot-progress-bar">
                      <div
                        className="bot-progress-fill"
                        style={{ width: `${pct}%`, background: bot.sectColor }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="surface">
            <div className="surface-header">
              <div>
                <h2>Nhật Ký Tu Tiên Giới</h2>
                <p className="surface-subtitle">Tin tức đột phá và bế quan mới nhất</p>
              </div>
              <ScrollText size={18} color="var(--accent-gold)" />
            </div>
            <div className="stack-sm" style={{ maxHeight: 300, overflowY: "auto" }}>
              {logs.map((log) => (
                <div key={log.id} className="list-item" style={{ padding: "10px 12px" }}>
                  <div className="list-item-main">
                    <div style={{ fontSize: "0.86rem", whiteSpace: "pre-line" }}>{log.message}</div>
                    <div className="list-item-sub">
                      {new Date(log.createdAt).toLocaleString("vi-VN")}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>

      {/* All Real Accounts Joined */}
      <section className="surface">
        <div className="surface-header">
          <div>
            <h2>Danh Sách Đạo Hữu Đã Tham Gia ({(world?.realMembers || []).length})</h2>
            <p className="surface-subtitle">
              Toàn bộ các tài khoản người thật đã nhập môn & đăng nhập thành công trên hệ thống
            </p>
          </div>
          <Users size={18} color="var(--accent-primary)" />
        </div>

        <div className="stack-sm">
          {(world?.realMembers || []).length === 0 ? (
            <p className="surface-subtitle">Chưa có đạo hữu nào tham gia.</p>
          ) : (
            (world?.realMembers || []).map((m) => {
              const isMe = m.id === user.id;
              return (
                <div
                  key={m.id}
                  className={`list-item ${isMe ? "selected" : ""}`}
                >
                  <div className="bot-name-line">
                    <span className="sect-dot" style={{ background: m.sectColor }} />
                    <strong>{m.daoHieu}</strong>
                    <span className="font-mono" style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
                      @{m.username}
                    </span>
                    {isMe && <span className="tag">Bạn</span>}
                    <span className="list-item-sub">· {m.sectName}</span>
                  </div>
                  <div className="row-wrap" style={{ gap: 8 }}>
                    <span className="tag">{m.realmName}</span>
                    <span className="font-mono" style={{ fontSize: "0.82rem", fontWeight: 600 }}>
                      {m.currentExp.toLocaleString("vi-VN")} Linh Khí
                    </span>
                    <span className="list-item-sub">
                      Nhập môn: {new Date(m.createdAt).toLocaleDateString("vi-VN")}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Cultivator Leaderboard */}
      <section className="surface">
        <div className="surface-header">
          <div>
            <h2>Thiên Kiêu Bảng (Bảng Xếp Hạng Đạo Hữu)</h2>
            <p className="surface-subtitle">
              Xếp hạng toàn bộ đạo hữu (gồm Bạn và các Bot từ mọi Tông Môn) theo tổng Tu Vi
            </p>
          </div>
        </div>
        <div className="stack-sm">
          {cultivators.slice(0, 15).map((c) => {
            const isMe = c.id === user.id;
            return (
              <div
                key={c.id}
                className={`list-item ${isMe ? "selected" : ""}`}
              >
                <div className="bot-name-line">
                  <span className="font-mono" style={{ fontWeight: 700, minWidth: 28 }}>
                    #{c.rank}
                  </span>
                  <span className="sect-dot" style={{ background: c.sectColor }} />
                  <strong>{c.daoHieu}</strong>
                  {isMe && <span className="tag">Bạn</span>}
                  {c.isBot && <span className="tag">Bot Đạo Hữu</span>}
                  <span className="list-item-sub">· {c.sectName}</span>
                </div>
                <div className="row-wrap" style={{ gap: 10 }}>
                  <span className="tag">{c.realmName}</span>
                  <span className="font-mono" style={{ fontSize: "0.85rem", fontWeight: 600 }}>
                    {c.currentExp.toLocaleString("vi-VN")} Linh Khí
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
