import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveMeditatingBots, simulateWorldBots } from "@/lib/botSimulator";
import { getRealmByLevel } from "@/lib/realms";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  try {
    await simulateWorldBots();

    const serverNow = Date.now();

    const [
      activeBots,
      activeRealSessions,
      sects,
      topCultivators,
      realUsers,
      logs,
      recentLoginLogs,
    ] = await Promise.all([
      getActiveMeditatingBots(),
      prisma.focusSession.findMany({
        where: {
          status: "IN_PROGRESS",
          user: { isBot: false },
        },
        orderBy: { startedAt: "desc" },
        include: {
          user: {
            include: { sect: { select: { name: true, accentColor: true } } },
          },
          task: { select: { title: true } },
        },
      }),
      prisma.sect.findMany({
        orderBy: { totalContribution: "desc" },
        include: {
          _count: { select: { members: true } },
        },
      }),
      prisma.user.findMany({
        orderBy: [{ currentExp: "desc" }, { realmLevel: "desc" }],
        take: 30,
        include: { sect: { select: { id: true, name: true, accentColor: true } } },
      }),
      prisma.user.findMany({
        where: { isBot: false },
        orderBy: { createdAt: "desc" },
        include: { sect: { select: { id: true, name: true, accentColor: true } } },
      }),
      prisma.worldLog.findMany({
        orderBy: { createdAt: "desc" },
        take: 25,
      }),
      prisma.worldLog.findMany({
        where: {
          eventType: "USER_JOINED",
        },
        orderBy: { createdAt: "desc" },
        take: 30,
        select: {
          id: true,
          userId: true,
          sectName: true,
          message: true,
          createdAt: true,
        },
      }),
    ]);

    const realUserDaoHieuMap = new Map(realUsers.map((u) => [u.id, u.daoHieu]));

    const recentLogins: Array<{
      userId: string;
      daoHieu: string;
      timestamp: number;
    }> = [];

    for (const log of recentLoginLogs) {
      let parsedUserId = log.userId || "";
      let parsedDaoHieu = "";
      let parsedTimestamp = log.createdAt.getTime();

      if (log.sectName && log.sectName.startsWith("{")) {
        try {
          const meta = JSON.parse(log.sectName) as {
            userId?: string;
            daoHieu?: string;
            timestamp?: number;
          };
          if (meta.userId) parsedUserId = meta.userId;
          if (meta.daoHieu) parsedDaoHieu = meta.daoHieu;
          if (typeof meta.timestamp === "number" && Number.isFinite(meta.timestamp)) {
            parsedTimestamp = meta.timestamp;
          }
        } catch {
          // fallback to DB columns
        }
      }

      if (!parsedDaoHieu) {
        parsedDaoHieu =
          (parsedUserId ? realUserDaoHieuMap.get(parsedUserId) : undefined) ||
          log.message
            .replace(/\s*\([^)]*\)\s*vừa vào tu luyện!?$/i, "")
            .replace(/\s*vừa vào tu luyện!?$/i, "")
            .trim();
      }

      const ageMs = serverNow - parsedTimestamp;
      if (parsedUserId && parsedDaoHieu && ageMs <= 60_000 && ageMs >= -10_000) {
        recentLogins.push({
          userId: parsedUserId,
          daoHieu: parsedDaoHieu,
          timestamp: parsedTimestamp,
        });
      }
    }

    const nowMs = Date.now();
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
          };
        }),
        worldLogs: logs,
        recentLogins,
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
