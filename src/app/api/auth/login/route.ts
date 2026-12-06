import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { setAuthCookie, verifyPassword } from "@/lib/auth";
import { ensureWorldSeeded } from "@/lib/seedData";
import { buildUserSessionPayload } from "@/lib/userProfile";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const username = String(body.username || "").trim().toLowerCase();
    const password = String(body.password || "");

    if (!username || !password) {
      return NextResponse.json(
        { error: "Vui lòng nhập đầy đủ Tên đăng nhập và Mật khẩu." },
        { status: 400 }
      );
    }

    let user = await prisma.user.findUnique({
      where: { username },
      include: { sect: true },
    });

    if (!user && username === "lewis") {
      await ensureWorldSeeded();
      user = await prisma.user.findUnique({
        where: { username },
        include: { sect: true },
      });
    }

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

    const isThienDao = user.username.toLowerCase() === "lewis";

    const [, , payload] = await Promise.all([
      setAuthCookie(user.id),
      // Thông Báo Toàn Tu Tiên Giới: lưu thẳng vào bảng Nhật Ký (WorldLog) trên DB
      prisma.worldLog.create({
        data: {
          userId: user.id,
          sectName: user.sect?.name ?? null,
          eventType: "USER_JOINED",
          message: isThienDao
            ? "Thiên Đạo Lewis vừa xuất trần!"
            : `Đạo hữu ${user.daoHieu} vừa vào tu luyện!`,
          createdAt: new Date(),
        },
      }),
      buildUserSessionPayload(user),
    ]);

    return NextResponse.json(payload);
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json(
      { error: "Đăng nhập thất bại, vui lòng thử lại." },
      { status: 500 }
    );
  }
}
