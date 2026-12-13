import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  getVietnamDateKey,
  getElementInfo,
  getNextRealm,
  getRealmByLevel,
  parsePreferences,
} from "@/lib/realms";

export type UserWithSect = Prisma.UserGetPayload<{ include: { sect: true } }>;

export async function buildUserSessionPayload(user: UserWithSect) {
  const [activeSession, recentSessions, completedSessions] = await Promise.all([
    prisma.focusSession.findFirst({
      where: { userId: user.id, status: "IN_PROGRESS" },
      orderBy: { startedAt: "desc" },
      include: { task: true },
    }),
    prisma.focusSession.findMany({
      where: { userId: user.id, status: { in: ["COMPLETED", "FAILED"] } },
      orderBy: { startedAt: "desc" },
      take: 25,
      include: { task: { select: { id: true, title: true } } },
    }),
    prisma.focusSession.findMany({
      where: { userId: user.id, status: "COMPLETED", mode: "FOCUS" },
      select: { plannedMinutes: true, startedAt: true, endedAt: true },
    }),
  ]);

  const totalFocusMinutes = completedSessions.reduce(
    (sum, s) => sum + s.plannedMinutes,
    0
  );

  // Build 7-day focus minutes summary
  const byDay = new Map<string, number>();
  for (const session of completedSessions) {
    const day = getVietnamDateKey(session.endedAt ?? session.startedAt);
    byDay.set(day, (byDay.get(day) ?? 0) + session.plannedMinutes);
  }
  const now = Date.now();
  const dailyStats = Array.from({ length: 7 }, (_, i) => {
    const date = getVietnamDateKey(new Date(now - (6 - i) * 86400000));
    return { date, label: Number(date.slice(8)) + "/" + Number(date.slice(5,7)), minutes: byDay.get(date) ?? 0 };
  });

  const realm = getRealmByLevel(user.realmLevel);
  const nextRealm = getNextRealm(user.realmLevel);
  const canBreakthrough = nextRealm ? user.currentExp >= nextRealm.requiredExp : false;

  return {
    user: {
      id: user.id,
      username: user.username,
      daoHieu: user.daoHieu,
      isThienDao: user.username.toLowerCase() === "lewis",
      spiritRoot: user.spiritRoot,
      elementInfo: getElementInfo(user.spiritRoot),
      nascentForm: user.nascentForm,
      sectId: user.sectId,
      sect: user.sect,
      realmLevel: user.realmLevel,
      realm,
      nextRealm,
      canBreakthrough,
      currentExp: user.currentExp,
      spiritStones: user.spiritStones,
      streakDays: user.streakDays,
      lastFocusDate: user.lastFocusDate,
      preferences: parsePreferences(user.preferences),
      createdAt: user.createdAt,
      totalFocusMinutes,
      totalCompletedSessions: completedSessions.length,
      dailyStats,
    },
    activeSession,
    recentSessions,
  };
}
