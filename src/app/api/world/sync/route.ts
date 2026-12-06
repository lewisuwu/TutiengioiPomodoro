import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveMeditatingBots, simulateWorldBots } from "@/lib/botSimulator";
import { getRealmByLevel } from "@/lib/realms";

export async function GET() {
  try {
    await simulateWorldBots();

    const [activeBots, sects, topCultivators, realUsers, logs] = await Promise.all([
      getActiveMeditatingBots(),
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
    ]);

    return NextResponse.json({
      syncedAt: new Date().toISOString(),
      activeBots,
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
    });
  } catch (err) {
    console.error("GET /api/world/sync error:", err);
    return NextResponse.json(
      { error: "Không thể đồng bộ Tu Tiên Giới." },
      { status: 500 }
    );
  }
}
