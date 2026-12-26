import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveMeditatingBots, simulateWorldBots } from "@/lib/botSimulator";
import { getRealmByLevel, getVietnamDateKey } from "@/lib/realms";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  try {
    await simulateWorldBots();

    const todayKey = getVietnamDateKey();

    const [
      activeBots,
      activeRealSessions,
      sects,
      topCultivators,
      realUsers,
      realCompletedSessions,
      logs,
      todayQuote,
    ] = await Promise.all([
      getActiveMeditatingBots(),
      prisma.focusSession.findMany({
        where: {
          status: "IN_PROGRESS",
          user: { isBot: false },
        },
        orderBy: { startedAt: "desc" },
        select: {
          plannedMinutes: true,
          startedAt: true,
          user: {
            select: {
              id: true,
              daoHieu: true,
              realmLevel: true,
              sect: { select: { name: true, accentColor: true } },
            },
          },
          task: { select: { title: true } },
        },
      }),
      prisma.sect.findMany({
        orderBy: { totalContribution: "desc" },
        select: {
          id: true,
          name: true,
          slogan: true,
          element: true,
          accentColor: true,
          isCustom: true,
          founderUsername: true,
          totalContribution: true,
          _count: { select: { members: true } },
        },
      }),
      prisma.user.findMany({
        orderBy: [{ currentExp: "desc" }, { realmLevel: "desc" }],
        take: 30,
        select: {
          id: true,
          username: true,
          daoHieu: true,
          isBot: true,
          realmLevel: true,
          currentExp: true,
          streakDays: true,
          sect: { select: { id: true, name: true, accentColor: true } },
        },
      }),
      prisma.user.findMany({
        where: { isBot: false },
        orderBy: [{ currentExp: "desc" }, { createdAt: "asc" }, { id: "asc" }],
        select: {
          id: true,
          username: true,
          daoHieu: true,
          realmLevel: true,
          currentExp: true,
          streakDays: true,
          lastFocusDate: true,
          createdAt: true,
          sect: { select: { id: true, name: true, accentColor: true } },
        },
      }),
      prisma.focusSession.findMany({
        where: {
          status: "COMPLETED",
          mode: "FOCUS",
          user: { isBot: false },
        },
        select: {
          userId: true,
          plannedMinutes: true,
          startedAt: true,
          endedAt: true,
        },
      }),
      prisma.worldLog.findMany({
        where: { eventType: { not: "THIEN_DAO_QUOTE" } },
        orderBy: { createdAt: "desc" },
        take: 25,
      }),
      prisma.worldLog.findFirst({
        where: {
          eventType: "THIEN_DAO_QUOTE",
          sectName: todayKey,
        },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          sectName: true,
          message: true,
          createdAt: true,
          user: { select: { daoHieu: true } },
        },
      }),
    ]);

    const nowMs = Date.now();
    const seriesDays = Array.from({ length: 14 }, (_, i) => {
      const date = getVietnamDateKey(new Date(nowMs - (13 - i) * 86400000));
      return { date, label: `${Number(date.slice(8))}/${Number(date.slice(5, 7))}` };
    });
    const weekStartKey = getVietnamDateKey(new Date(nowMs - 6 * 86400000));
    const monthStartKey = getVietnamDateKey(new Date(nowMs - 29 * 86400000));

    type MemberAgg = {
      totalMinutes: number;
      totalSessions: number;
      dayMinutes: number;
      weekMinutes: number;
      monthMinutes: number;
      lastActiveMs: number;
      byDay: Map<string, number>;
    };
    const memberAggMap = new Map<string, MemberAgg>();
    const ensureAgg = (userId: string): MemberAgg => {
      let a = memberAggMap.get(userId);
      if (!a) {
        a = {
          totalMinutes: 0,
          totalSessions: 0,
          dayMinutes: 0,
          weekMinutes: 0,
          monthMinutes: 0,
          lastActiveMs: 0,
          byDay: new Map(),
        };
        memberAggMap.set(userId, a);
      }
      return a;
    };

    for (const s of realCompletedSessions) {
      const agg = ensureAgg(s.userId);
      const mins = s.plannedMinutes || 0;
      const ts = s.endedAt ?? s.startedAt;
      const ms = ts.getTime();
      const dayKey = getVietnamDateKey(ts);
      agg.totalMinutes += mins;
      agg.totalSessions += 1;
      if (dayKey === todayKey) agg.dayMinutes += mins;
      if (dayKey >= weekStartKey) agg.weekMinutes += mins;
      if (dayKey >= monthStartKey) agg.monthMinutes += mins;
      agg.byDay.set(dayKey, (agg.byDay.get(dayKey) ?? 0) + mins);
      if (ms > agg.lastActiveMs) agg.lastActiveMs = ms;
    }

    for (const s of activeRealSessions) {
      const agg = ensureAgg(s.user.id);
      const ms = s.startedAt.getTime();
      if (ms > agg.lastActiveMs) agg.lastActiveMs = ms;
    }

    for (const l of logs) {
      if (!l.userId) continue;
      const agg = memberAggMap.get(l.userId);
      const ms = l.createdAt.getTime();
      if (agg && ms > agg.lastActiveMs) agg.lastActiveMs = ms;
    }

    const realMeditating = activeRealSessions
      .map((s) => {
        const totalSec = s.plannedMinutes * 60;
        const elapsedSec = Math.max(0, Math.floor((nowMs - s.startedAt.getTime()) / 1000));
        const remSec = Math.max(0, totalSec - elapsedSec);
        if (remSec <= 0) return null;
        const realm = getRealmByLevel(s.user.realmLevel);
        return {
          id: s.user.id,
          daoHieu: s.user.daoHieu,
          sectName: s.user.sect?.name ?? "Tán Tu",
          sectColor: s.user.sect?.accentColor ?? "#9e3226",
          realmName: realm.fullName,
          tier: realm.tier,
          archetype: "REAL_USER",
          isRealUser: true,
          plannedMinutes: s.plannedMinutes,
          elapsedSeconds: elapsedSec,
          remainingSeconds: remSec,
          activityText: s.task
            ? `Đang bế quan: ${s.task.title}`
            : "Đang tọa thiền hấp thu linh khí",
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    return NextResponse.json(
      {
        syncedAt: new Date().toISOString(),
        activeBots: [...realMeditating, ...activeBots],
        sectLeaderboard: sects.map((s, idx) => ({
          rank: idx + 1,
          id: s.id,
          name: s.name,
          slogan: s.slogan,
          element: s.element,
          accentColor: s.accentColor,
          isCustom: s.isCustom,
          founderUsername: s.founderUsername,
          totalContribution: s.totalContribution,
          memberCount: s._count.members,
        })),
        cultivatorLeaderboard: topCultivators.map((u, idx) => {
          const realm = getRealmByLevel(u.realmLevel);
          return {
            rank: idx + 1,
            id: u.id,
            username: u.username,
            daoHieu: u.daoHieu,
            isBot: u.isBot,
            sectName: u.sect?.name ?? "Tán Tu",
            sectColor: u.sect?.accentColor ?? "#2E6F5E",
            realmLevel: u.realmLevel,
            realmName: realm.fullName,
            tier: realm.tier,
            currentExp: u.currentExp,
            streakDays: u.streakDays,
          };
        }),
        realMembers: realUsers.map((u) => {
          const realm = getRealmByLevel(u.realmLevel);
          const agg = memberAggMap.get(u.id);
          const lastMs = Math.max(agg?.lastActiveMs ?? 0, u.createdAt.getTime());
          return {
            id: u.id,
            username: u.username,
            daoHieu: u.daoHieu,
            sectName: u.sect?.name ?? "Tán Tu",
            sectColor: u.sect?.accentColor ?? "#2E6F5E",
            realmName: realm.fullName,
            tier: realm.tier,
            currentExp: u.currentExp,
            streakDays: u.streakDays,
            createdAt: u.createdAt,
            lastActiveAt: new Date(lastMs).toISOString(),
            totalFocusMinutes: agg?.totalMinutes ?? 0,
            totalCompletedSessions: agg?.totalSessions ?? 0,
            dayMinutes: agg?.dayMinutes ?? 0,
            weekMinutes: agg?.weekMinutes ?? 0,
            monthMinutes: agg?.monthMinutes ?? 0,
            dailySeries: seriesDays.map((d) => ({
              date: d.date,
              label: d.label,
              minutes: agg?.byDay.get(d.date) ?? 0,
            })),
          };
        }),
        worldLogs: logs,
        dailyQuote: todayQuote
          ? {
              id: todayQuote.id,
              dateKey: todayQuote.sectName || todayKey,
              message: todayQuote.message,
              author: todayQuote.user?.daoHieu || "Thiên Đạo Lewis",
              createdAt: todayQuote.createdAt.toISOString(),
            }
          : null,
      },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
        },
      }
    );
  } catch (err) {
    console.error("GET /api/world/sync error:", err);
    return NextResponse.json(
      { error: "Không thể đồng bộ Tu Tiên Giới." },
      { status: 500 }
    );
  }
}
