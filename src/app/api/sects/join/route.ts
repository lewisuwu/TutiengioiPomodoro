import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { RECRUITABLE_BOT_NAMES } from "@/lib/seedData";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
    }

    const body = await request.json();

    // Action 1: Recruit an extra Bot disciple into user's current Sect
    if (body.action === "recruit_bot") {
      if (!user.sectId || !user.sect) {
        return NextResponse.json(
          { error: "Bạn cần thuộc một Tông Môn trước khi chiêu mộ đệ tử." },
          { status: 400 }
        );
      }

      const currentBotCount = await prisma.user.count({
        where: { sectId: user.sectId, isBot: true },
      });
      if (currentBotCount >= 8) {
        return NextResponse.json(
          { error: "Tông Môn đã đủ 8 đệ tử Bot đồng hành." },
          { status: 400 }
        );
      }

      const existingDaoHieus = new Set(
        (
          await prisma.user.findMany({
            where: { isBot: true },
            select: { daoHieu: true },
          })
        ).map((u) => u.daoHieu)
      );

      const customName =
        typeof body.botName === "string" && body.botName.trim().length >= 2
          ? body.botName.trim().slice(0, 28)
          : RECRUITABLE_BOT_NAMES.find((n) => !existingDaoHieus.has(n)) ||
            `Đệ Tử ${currentBotCount + 1}`;

      const archetype = ["TRYHARD", "STEADY", "CASUAL"].includes(body.archetype)
        ? body.archetype
        : "STEADY";

      const bot = await prisma.user.create({
        data: {
          username: `bot_${user.sectId}_${Date.now()}`,
          daoHieu: customName,
          isBot: true,
          sectId: user.sectId,
          spiritRoot: user.sect.element,
          realmLevel: Math.max(1, Math.min(13, user.realmLevel)),
          currentExp: Math.max(250, Math.round(user.currentExp * 0.7)),
          spiritStones: 50,
          streakDays: 2,
          botProfile: JSON.stringify({
            archetype,
            activeStartHour: archetype === "TRYHARD" ? 6 : 9,
            activeEndHour: 23,
            preferredMinutes: archetype === "TRYHARD" ? 45 : 25,
            sessionsPerHourChance:
              archetype === "TRYHARD" ? 0.72 : archetype === "STEADY" ? 0.55 : 0.42,
            title: `Đệ Tử ${user.sect.name}`,
          }),
        },
      });

      await prisma.worldLog.create({
        data: {
          userId: bot.id,
          sectName: user.sect.name,
          eventType: "SESSION_DONE",
          message: `${user.daoHieu} vừa chiêu mộ ${bot.daoHieu} gia nhập ${user.sect.name} cùng tu luyện!`,
        },
      });

      return NextResponse.json({ ok: true, bot }, { status: 201 });
    }

    // Action 2: Join another existing Sect
    const sectId = Number(body.sectId);
    const sect = await prisma.sect.findUnique({ where: { id: sectId } });
    if (!sect) {
      return NextResponse.json(
        { error: "Không tìm thấy Tông Môn này." },
        { status: 404 }
      );
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { sectId: sect.id },
    });

    await prisma.worldLog.create({
      data: {
        userId: user.id,
        sectName: sect.name,
        eventType: "SESSION_DONE",
        message: `${user.daoHieu} đã bái nhập ${sect.name}, tiếp tục hành trình cầu đạo.`,
      },
    });

    return NextResponse.json({ ok: true, sect });
  } catch (err) {
    console.error("POST /api/sects/join error:", err);
    return NextResponse.json({ error: "Thao tác Tông Môn thất bại." }, { status: 500 });
  }
}
