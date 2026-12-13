"use client";

import React from "react";
import { getRealmBreakthroughTheme } from "@/lib/realmBreakthroughThemes";
import { REALMS, type RealmStage, type RealmTier } from "@/lib/realms";
import type { UserProfile } from "@/lib/types";
import { BookOpen, Sparkles } from "lucide-react";

interface CultivationCodexProps {
  user: UserProfile;
  onBreakthrough: () => Promise<void>;
}

const TIER_ORDER: Array<{ tier: RealmTier; subtitle: string }> = [
  {
    tier: "Hạ Cảnh Giới",
    subtitle: "5 đại tầng căn cơ: Luyện Khí (13 tầng), Trúc Cơ, Kết Đan, Nguyên Anh, Hóa Thần",
  },
  {
    tier: "Trung Cảnh Giới",
    subtitle: "3 đại tầng rèn linh hồn & phép tắc: Luyện Hư, Hợp Thể, Đại Thừa",
  },
  {
    tier: "Thượng Cảnh Giới",
    subtitle: "Cửa quan duy nhất đón nhận Cửu Thiên Lôi Kiếp: Độ Kiếp Kỳ",
  },
  {
    tier: "Tiên Giới",
    subtitle: "Vượt qua Lôi Kiếp, bạch nhật phi thăng, thọ ngang trời đất",
  },
];

export function CultivationCodex({ user, onBreakthrough }: CultivationCodexProps) {
  // Group realms by tier -> majorName
  const grouped = TIER_ORDER.map((t) => {
    const inTier = REALMS.filter((r) => r.tier === t.tier);
    const majorsMap = new Map<string, RealmStage[]>();
    for (const r of inTier) {
      const list = majorsMap.get(r.majorName) || [];
      list.push(r);
      majorsMap.set(r.majorName, list);
    }
    return {
      ...t,
      majors: Array.from(majorsMap.entries()).map(([majorName, stages]) => ({
        majorName,
        stages,
        lore: stages[0].lore,
        minExp: stages[0].requiredExp,
        maxExp: stages[stages.length - 1].requiredExp,
      })),
    };
  });

  return (
    <div className="stack-lg">
      <section className="surface">
        <div className="row-wrap" style={{ justifyContent: "space-between" }}>
          <div>
            <h2 style={{ fontSize: "1.3rem" }}>Thập Cảnh Tiên Lộ — Bản Đồ 10 Đại Cảnh Giới</h2>
            <p className="surface-subtitle">
              Bạn đang ở <strong>{user.realm.fullName}</strong> ({user.realm.tier}) ·
              Linh Căn: <strong>{user.elementInfo.name}</strong> ({user.elementInfo.technique}) ·
              Định hướng Nguyên Anh: <strong>{user.nascentForm}</strong>
            </p>
          </div>
          {user.canBreakthrough && user.nextRealm && (
            <button
              type="button"
              className="btn btn-gold"
              onClick={onBreakthrough}
              id="btn-codex-breakthrough"
            >
              <Sparkles size={16} />
              Đột phá {user.nextRealm.fullName}
            </button>
          )}
        </div>
      </section>

      {grouped.map((group) => (
        <section key={group.tier} className="tier-section">
          <div className="tier-heading">
            <h2>{group.tier}</h2>
            <span className="surface-subtitle">{group.subtitle}</span>
          </div>

          <div className="stack-md">
            {group.majors.map((major) => {
              const isCurrentMajor = major.stages.some(
                (s) => s.level === user.realmLevel
              );
              const isCompletedMajor =
                user.realmLevel > major.stages[major.stages.length - 1].level;

              return (
                <article
                  key={major.majorName}
                  className={`realm-card ${isCurrentMajor ? "current" : ""}`}
                >
                  <div className="realm-painting" style={{backgroundImage: `linear-gradient(transparent 20%,#031324e0),url("/images/realms/realm-${major.stages[0].majorIndex}.webp")`}}>
                    {getRealmBreakthroughTheme(major.stages[0].majorIndex).effectTitle}
                  </div>
                  <div className="row-wrap" style={{ justifyContent: "space-between" }}>
                    <div className="row-wrap">
                      <BookOpen
                        size={18}
                        color={
                          isCurrentMajor
                            ? "var(--accent-primary)"
                            : "var(--accent-gold)"
                        }
                      />
                      <h3 style={{ fontSize: "1.12rem" }}>{major.majorName}</h3>
                      {isCurrentMajor && <span className="tag">Cảnh giới hiện tại</span>}
                      {isCompletedMajor && <span className="tag">Đã viên mãn</span>}
                    </div>
                    <span className="font-mono" style={{ fontSize: "0.82rem", color: "var(--text-secondary)" }}>
                      {major.minExp.toLocaleString("vi-VN")} –{" "}
                      {major.maxExp.toLocaleString("vi-VN")} Linh Khí
                    </span>
                  </div>

                  <p
                    style={{
                      marginTop: 8,
                      fontSize: "0.9rem",
                      color: "var(--text-secondary)",
                    }}
                  >
                    {major.lore}
                  </p>

                  <div className="stage-grid">
                    {major.stages.map((s) => {
                      const active = s.level === user.realmLevel;
                      const reached = s.level < user.realmLevel;
                      return (
                        <span
                          key={s.level}
                          className={`stage-pill ${
                            active ? "active" : reached ? "reached" : ""
                          }`}
                          title={`Cần ${s.requiredExp.toLocaleString("vi-VN")} Linh Khí`}
                        >
                          {s.subName} ({s.requiredExp.toLocaleString("vi-VN")})
                        </span>
                      );
                    })}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
