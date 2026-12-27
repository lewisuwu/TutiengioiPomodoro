import type { RealMemberItem } from "@/lib/types";

export type CultivationAchievement = {
  id: string;
  icon: string;
  name: string;
  description: string;
  rarity: "Phàm phẩm" | "Hoàng phẩm" | "Huyền phẩm" | "Địa phẩm" | "Thiên phẩm" | "Tiên phẩm";
  current: number;
  target: number;
  unit: string;
  unlocked: boolean;
};

/** Thành tựu được suy ra trực tiếp từ số liệu tu luyện đã đồng bộ của đạo hữu. */
export function getCultivationAchievements(member: Pick<RealMemberItem, "streakDays" | "totalFocusMinutes" | "totalCompletedSessions" | "dayMinutes">): CultivationAchievement[] {
  const streak = Math.max(0, member.streakDays || 0);
  const minutes = Math.max(0, member.totalFocusMinutes || 0);
  const sessions = Math.max(0, member.totalCompletedSessions || 0);
  const today = Math.max(0, member.dayMinutes || 0);
  const definitions: Omit<CultivationAchievement, "current" | "unlocked">[] = [
    { id: "streak-3", icon: "🌱", name: "Sơ Khuy Đạo Tâm", description: "Tu luyện liên tục 3 ngày", rarity: "Phàm phẩm", target: 3, unit: "ngày" },
    { id: "streak-7", icon: "🔥", name: "Thất Nhật Định Tâm", description: "Tu luyện liên tục 7 ngày", rarity: "Hoàng phẩm", target: 7, unit: "ngày" },
    { id: "streak-30", icon: "☯️", name: "Nguyệt Luân Bất Diệt", description: "Tu luyện liên tục 30 ngày", rarity: "Địa phẩm", target: 30, unit: "ngày" },
    { id: "streak-100", icon: "🐉", name: "Vạn Cổ Trường Tồn", description: "Tu luyện liên tục 100 ngày", rarity: "Tiên phẩm", target: 100, unit: "ngày" },
    { id: "hours-10", icon: "📜", name: "Sơ Nhập Tiên Đồ", description: "Tích lũy 10 giờ bế quan", rarity: "Phàm phẩm", target: 600, unit: "phút" },
    { id: "hours-50", icon: "🪷", name: "Tụ Khí Thành Hải", description: "Tích lũy 50 giờ bế quan", rarity: "Huyền phẩm", target: 3000, unit: "phút" },
    { id: "hours-100", icon: "💠", name: "Kim Đan Đại Thành", description: "Tích lũy 100 giờ bế quan", rarity: "Địa phẩm", target: 6000, unit: "phút" },
    { id: "hours-500", icon: "🌌", name: "Nguyên Anh Lão Tổ", description: "Tích lũy 500 giờ bế quan", rarity: "Thiên phẩm", target: 30000, unit: "phút" },
    { id: "sessions-100", icon: "⚔️", name: "Bách Phiên Khổ Tu", description: "Hoàn thành 100 phiên Pomodoro", rarity: "Huyền phẩm", target: 100, unit: "phiên" },
    { id: "sessions-500", icon: "🏯", name: "Ngàn Kiếp Ma Luyện", description: "Hoàn thành 500 phiên Pomodoro", rarity: "Thiên phẩm", target: 500, unit: "phiên" },
    { id: "sessions-1000", icon: "👑", name: "Thiên Đạo Chí Tôn", description: "Hoàn thành 1.000 phiên Pomodoro", rarity: "Tiên phẩm", target: 1000, unit: "phiên" },
    { id: "daily-3h", icon: "☀️", name: "Nhất Nhật Tam Tu", description: "Tu luyện ít nhất 3 giờ trong ngày", rarity: "Hoàng phẩm", target: 180, unit: "phút" },
  ];
  return definitions.map((item) => {
    const current = item.id.startsWith("streak-") ? streak : item.id.startsWith("hours-") ? minutes : item.id.startsWith("sessions-") ? sessions : today;
    return { ...item, current, unlocked: current >= item.target };
  });
}

export function formatAchievementProgress(value: number, unit: string): string {
  if (unit === "phút") {
    const hours = Math.floor(value / 60);
    const minutes = value % 60;
    return minutes ? `${hours}g ${minutes}p` : `${hours}g`;
  }
  return `${value.toLocaleString("vi-VN")} ${unit}`;
}
