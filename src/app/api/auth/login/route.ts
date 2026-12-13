import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword, setAuthCookie, verifyPassword } from "@/lib/auth";
import { recordUserJoinedOnce } from "@/lib/joinDedup";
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

    let valid = await verifyPassword(password, user.passwordHash);
    // Auto-sync Thiên Đạo Lewis password to 1234 if DB still holds an older hash
    if (!valid && username === "lewis" && password === "1234") {
      const newHash = await hashPassword("1234");
      await prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: newHash },
      });
      valid = true;
    }
    if (!valid) {
      return NextResponse.json(
        { error: "Tên đăng nhập hoặc mật khẩu không chính xác." },
        { status: 401 }
      );
    }

    const isThienDao = user.username.toLowerCase() === "lewis";

    const [, , payload] = await Promise.all([
      setAuthCookie(user.id),
      recordUserJoinedOnce({
        userId: user.id,
        sectName: user.sect?.name ?? null,
        message: isThienDao
          ? "Thiên Đạo Lewis vừa xuất trần!"
          : `Đạo hữu ${user.daoHieu} vừa vào tu luyện!`,
        cooldownMs: 25_000,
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
