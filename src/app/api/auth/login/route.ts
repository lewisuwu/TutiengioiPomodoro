import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { setAuthCookie, verifyPassword } from "@/lib/auth";
import { ensureWorldSeeded } from "@/lib/seedData";

export async function POST(request: Request) {
  try {
    await ensureWorldSeeded();
    const body = await request.json();
    const username = String(body.username || "").trim().toLowerCase();
    const password = String(body.password || "");

    if (!username || !password) {
      return NextResponse.json(
        { error: "Vui lòng nhập đầy đủ Tên đăng nhập và Mật khẩu." },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { username },
      include: { sect: true },
    });

    if (!user || user.isBot || !user.passwordHash) {
      return NextResponse.json(
        { error: "Tên đăng nhập hoặc mật khẩu không chính xác." },
        { status: 401 }
      );
    }

    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      return NextResponse.json(
        { error: "Tên đăng nhập hoặc mật khẩu không chính xác." },
        { status: 401 }
      );
    }

    await setAuthCookie(user.id);

    const timestamp = Date.now();
    await prisma.worldLog.create({
      data: {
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
    });

    return NextResponse.json({
      user: {
        id: user.id,
        username: user.username,
        daoHieu: user.daoHieu,
        sect: user.sect,
      },
    });
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json(
      { error: "Đăng nhập thất bại, vui lòng thử lại." },
      { status: 500 }
    );
  }
}
