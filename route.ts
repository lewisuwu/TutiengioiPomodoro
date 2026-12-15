import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ensureWorldSeeded, RECRUITABLE_BOT_NAMES } from "@/lib/seedData";
import { getRealmByLevel } from "@/lib/realms";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
};

export async function GET(request: Request) {
  try {
    await ensureWorldSeeded();
    const summaryOnly = new URL(request.url).searchParams.get("summary") === "1";
    if (summaryOnly) {
      const sects = await prisma.sect.findMany({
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
      });
      const formatted = sects.map((s) => ({
        id: s.id,
        name: s.name,
        slogan: s.slogan,
        element: s.element,
        accentColor: s.accentColor,
        isCustom: s.isCustom,
        founderUsername: s.founderUsername,
        totalContribution: s.totalContribution,
        memberCount: s._count.members,
      }));
      return NextResponse.json({ sects: formatted }, { headers: NO_STORE_HEADERS });
    }

    const sects = await prisma.sect.findMany({
      orderBy: { totalContribution: "desc" },
      include: {
        members: {
          orderBy: { currentExp: "desc" },
          select: {
            id: true,
            username: true,
            daoHieu: true,
            isBot: true,
            realmLevel: true,
            currentExp: true,
            streakDays: true,
          },
        },
      },
    });

    const formatted = sects.map((s) => ({
      ...s,
      memberCount: s.members.length,
      members: s.members.map((m) => ({
        ...m,
        realmName: getRealmByLevel(m.realmLevel).fullName,
      })),
    }));

    return NextResponse.json({ sects: formatted }, { headers: NO_STORE_HEADERS });
  } catch (err) {
    console.error("GET /api/sects error:", err);
    return NextResponse.json(
      { error: "Lỗi tải danh sách Tông Môn." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(request: Request) {
  try {
    await ensureWorldSeeded();
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
    }

    const body = await request.json();
    const name = String(body.name || "").trim();
    const slogan =
      String(body.slogan || "").trim() ||
      "Đạo tâm kiên định, đồng tâm hiệp lực hướng tới trường sinh.";
    const element = String(body.element || user.spiritRoot || "MOC").toUpperCase();
    const accentColor = String(body.accentColor || "#2E6F5E");
    const recruitCount = Math.max(0, Math.min(4, Number(body.recruitCount ?? 2)));

    if (name.length < 2 || name.length > 32) {
      return NextResponse.json(
        { error: "Tên Tông Môn cần dài từ 2 đến 32 ký tự." },
        { status: 400 }
      );
    }

    const existing = await prisma.sect.findUnique({ where: { name } });
    if (existing) {
      return NextResponse.json(
        { error: "Tên Tông Môn này đã tồn tại." },
        { status: 409 }
      );
    }

    const sect = await prisma.sect.create({
      data: {
        name,
        slogan,
        element,
        accentColor,
        isCustom: true,
        founderUsername: user.username,
        totalContribution: 150,
      },
    });

    await prisma.user.update({
      where: { id: user.id },
      data: { sectId: sect.id },
    });

    // Recruit initial Bot disciples for the newly founded Sect
    const shuffled = [...RECRUITABLE_BOT_NAMES].sort(() => Math.random() - 0.5);
    const recruited: string[] = [];
    for (let i = 0; i < recruitCount; i++) {
      const botName = shuffled[i % shuffled.length];
      const botUsername = `bot_${sect.id}_${Date.now()}_${i}`;
      await prisma.user.create({
        data: {
          username: botUsername,
          daoHieu: botName,
          isBot: true,
          sectId: sect.id,
          spiritRoot: element,
          realmLevel: Math.max(2, Math.min(14, user.realmLevel + i)),
          currentExp: 400 + i * 650,
          spiritStones: 60 + i * 40,
          streakDays: 3 + i * 2,
          botProfile: JSON.stringify({
            archetype: i % 2 === 0 ? "STEADY" : "TRYHARD",
            activeStartHour: 7 + i * 2,
            activeEndHour: 23,
            preferredMinutes: i % 2 === 0 ? 25 : 45,
            sessionsPerHourChance: i % 2 === 0 ? 0.55 : 0.7,
            title: `Đệ Tử ${sect.name}`,
          }),
        },
      });
      recruited.push(botName);
    }

    await prisma.worldLog.create({
      data: {
        userId: user.id,
        sectName: sect.name,
        eventType: "SECT_FOUNDED",
        message: `${user.daoHieu} khai tông lập phái, sáng lập ${sect.name} và chiêu mộ ${recruited.length} đệ tử đầu tiên!`,
      },
    });

    return NextResponse.json({ sect, recruited }, { status: 201 });
  } catch (err) {
    console.error("POST /api/sects error:", err);
    return NextResponse.json(
      { error: "Không thể khai tông lập phái lúc này." },
      { status: 500 }
    );
  }
}
