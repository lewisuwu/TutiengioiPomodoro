"use client";

import React from "react";
import { formatAchievementProgress, getCultivationAchievements } from "@/lib/achievements";

type AchievementStats = {
  streakDays: number;
  totalFocusMinutes: number;
  totalCompletedSessions: number;
  dayMinutes: number;
};

export function CultivationAchievementsPanel({
  stats,
  equippedAchievementIds,
  onToggleAchievement,
}: {
  stats: AchievementStats;
  equippedAchievementIds: string[];
  onToggleAchievement: (achievementId: string) => void;
}) {
  const achievements = getCultivationAchievements(stats);
  const unlocked = achievements.filter((item) => item.unlocked);
  const percent = achievements.length ? Math.round((unlocked.length / achievements.length) * 100) : 0;

  return (
    <section className="surface cultivation-achievements-page">
      <div className="surface-header">
        <div>
          <h2>🏆 Thiên Mệnh Thành Tựu</h2>
          <p className="surface-subtitle">Bộ sưu tập đạo ấn được khai mở qua hành trình tu luyện của bạn.</p>
        </div>
        <div className="cultivation-achievement-summary">
          <strong>{unlocked.length}/{achievements.length}</strong>
          <span>Đạo ấn đã khai mở · {percent}%</span>
        </div>
      </div>

      <div className="cultivation-achievement-progress"><span style={{ width: `${percent}%` }} /></div>
      <div className="member-achievements-grid">
        {achievements.map((achievement) => {
          const progress = Math.min(100, Math.round((achievement.current / achievement.target) * 100));
          const equipped = equippedAchievementIds.includes(achievement.id);
          return (
            <article key={achievement.id} className={`member-achievement ${achievement.unlocked ? "is-unlocked" : "is-locked"}`}>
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
                  <button
                    type="button"
                    className={`achievement-equip-btn ${equipped ? "is-equipped" : ""}`}
                    onClick={() => onToggleAchievement(achievement.id)}
                    aria-pressed={equipped}
                  >
                    {equipped ? "Đang gắn · Bỏ gắn" : "Gắn danh hiệu"}
                  </button>
                </div>
              )}
            </article>
          );
        })}
      </div>
      <p className="member-achievement-equip-note">
        Chỉ thành tựu đã khai mở mới có thể gắn. Bạn có thể gắn tối đa 2 danh hiệu cùng lúc.
        Đang gắn {equippedAchievementIds.length}/2.
      </p>
    </section>
  );
}
