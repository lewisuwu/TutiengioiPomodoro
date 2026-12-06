import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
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
      select: { plannedMinutes: true, startedAt: true },
    }),
  ]);

  const totalFocusMinutes = completedSessions.reduce(
    (sum, s) => sum + s.plannedMinutes,
    0
  );

  // Build 7-day focus minutes summary
  const today = new Date();
  const dailyStats: Array<{ date: string; label: string; minutes: number }> = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const iso = d.toISOString().slice(0, 10);
    const label = `${d.getDate()}/${d.getMonth() + 1}`;
    const minutes = completedSessions
      .filter((s) => s.startedAt.toISOString().slice(0, 10) === iso)
      .reduce((acc, s) => acc + s.plannedMinutes, 0);
    dailyStats.push({ date: iso, label, minutes });
  }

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
