import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  generateRecoveryCode,
  hashPassword,
  setAuthCookie,
} from "@/lib/auth";
import { ensureWorldSeeded, RECRUITABLE_BOT_NAMES } from "@/lib/seedData";
import { DEFAULT_PREFERENCES } from "@/lib/realms";

export async function POST(request: Request) {
  try {
    await ensureWorldSeeded();
    const body = await request.json();

    const rawUsername = String(body.username || "").trim().toLowerCase();
    const password = String(body.password || "");
    const daoHieu = String(body.daoHieu || "").trim();
    const spiritRoot = String(body.spiritRoot || "MOC").toUpperCase();
    const nascentForm = String(body.nascentForm || "Đạo Anh").trim();

    if (!/^[a-z0-9_.-]{3,24}$/.test(rawUsername)) {
      return NextResponse.json(
        {
          error:
            "Tên đăng nhập phải dài 3–24 ký tự, chỉ gồm chữ thường không dấu, số, dấu gạch dưới hoặc dấu chấm.",
        },
        { status: 400 }
      );
    }

    if (password.length < 4) {
      return NextResponse.json(
        { error: "Mật khẩu cần tối thiểu 4 ký tự." },
        { status: 400 }
      );
    }

    if (!daoHieu || daoHieu.length < 2 || daoHieu.length > 32) {
      return NextResponse.json(
        { error: "Đạo hiệu cần dài từ 2 đến 32 ký tự." },
        { status: 400 }
      );
    }

    const existing = await prisma.user.findUnique({
      where: { username: rawUsername },
    });
    if (existing) {
      return NextResponse.json(
        { error: "Tên đăng nhập này đã có đạo hữu sử dụng." },
        { status: 409 }
      );
    }

    let sectId: number | null = null;
    let createdSectName: string | null = null;

    if (body.customSect && body.customSect.name) {
      const sectName = String(body.customSect.name).trim();
      const sectSlogan =
        String(body.customSect.slogan || "").trim() ||
        "Lấy tĩnh chế động, vững bước trên con đường trường sinh.";
      const sectElement = String(body.customSect.element || spiritRoot).toUpperCase();
      const sectColor = String(body.customSect.accentColor || "#2E6F5E");

      if (sectName.length < 2 || sectName.length > 32) {
        return NextResponse.json(
          { error: "Tên Tông Môn cần dài từ 2 đến 32 ký tự." },
          { status: 400 }
        );
      }

      const dupSect = await prisma.sect.findUnique({ where: { name: sectName } });
      if (dupSect) {
        return NextResponse.json(
          { error: "Tên Tông Môn này đã tồn tại trong Tu Tiên Giới." },
          { status: 409 }
        );
      }

      const newSect = await prisma.sect.create({
        data: {
          name: sectName,
          slogan: sectSlogan,
          element: sectElement,
          accentColor: sectColor,
          isCustom: true,
          founderUsername: rawUsername,
          totalContribution: 100,
        },
      });
      sectId = newSect.id;
      createdSectName = newSect.name;

      // Auto-recruit 2 Bot disciples if requested
      if (body.customSect.recruitBots !== false) {
        const shuffled = [...RECRUITABLE_BOT_NAMES].sort(() => Math.random() - 0.5);
        for (let i = 0; i < 2; i++) {
          const botName = shuffled[i];
          const botUsername = `bot_${newSect.id}_${Date.now()}_${i}`;
          await prisma.user.create({
            data: {
              username: botUsername,
              daoHieu: botName,
              isBot: true,
              sectId: newSect.id,
              spiritRoot: sectElement,
              realmLevel: 3 + i * 2,
              currentExp: 650 + i * 750,
              spiritStones: 80 + i * 50,
              streakDays: 3 + i * 2,
              botProfile: JSON.stringify({
                archetype: i === 0 ? "STEADY" : "TRYHARD",
                activeStartHour: 7 + i * 3,
                activeEndHour: 23,
                preferredMinutes: i === 0 ? 25 : 45,
                sessionsPerHourChance: i === 0 ? 0.55 : 0.68,
                title: `Đệ Tử ${newSect.name}`,
              }),
            },
          });
        }
      }
    } else if (body.sectId) {
      const targetSect = await prisma.sect.findUnique({
        where: { id: Number(body.sectId) },
      });
      if (targetSect) {
        sectId = targetSect.id;
      }
    }

    if (!sectId) {
      const firstSect = await prisma.sect.findFirst({ orderBy: { id: "asc" } });
      sectId = firstSect?.id ?? null;
    }

    const passwordHash = await hashPassword(password);
    const recoveryCode = generateRecoveryCode();
    const recoveryCodeHash = await hashPassword(recoveryCode);

    const user = await prisma.user.create({
      data: {
        username: rawUsername,
        passwordHash,
        recoveryCodeHash,
        daoHieu,
        spiritRoot,
        nascentForm,
        sectId,
        realmLevel: 1,
        currentExp: 0,
        spiritStones: 50,
        preferences: JSON.stringify(DEFAULT_PREFERENCES),
      },
      include: { sect: true },
    });

    const timestamp = Date.now();
    await prisma.worldLog.createMany({
      data: [
        {
          userId: user.id,
          sectName: user.sect?.name ?? null,
          eventType: createdSectName ? "SECT_FOUNDED" : "BREAKTHROUGH",
          message: createdSectName
            ? `${user.daoHieu} chính thức khai tông lập phái, sáng lập ${createdSectName} bước vào Tu Tiên Giới!`
            : `${user.daoHieu} vừa nhập môn ${user.sect?.name ?? "Tu Tiên Giới"}, bắt đầu hành trình Luyện Khí Tầng 1!`,
        },
        {
          userId: user.id,
          sectName: JSON.stringify({
            userId: user.id,
            daoHieu: user.daoHieu,
            timestamp,
          }),
          eventType: "USER_JOINED",
          message: `${user.daoHieu} vừa vào tu luyện!`,
          createdAt: new Date(timestamp),
        },
      ],
    });

    await setAuthCookie(user.id);

    return NextResponse.json(
      {
        user: {
          id: user.id,
          username: user.username,
          daoHieu: user.daoHieu,
          sect: user.sect,
        },
        recoveryCode,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Register error:", err);
    return NextResponse.json(
      { error: "Không thể đăng ký lúc này, vui lòng thử lại." },
      { status: 500 }
    );
  }
}
