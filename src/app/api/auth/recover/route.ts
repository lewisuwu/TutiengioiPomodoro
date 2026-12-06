import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword, setAuthCookie, verifyPassword } from "@/lib/auth";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const username = String(body.username || "").trim().toLowerCase();
    const recoveryCode = String(body.recoveryCode || "").trim().toUpperCase();
    const newPassword = String(body.newPassword || "");

    if (!username || !recoveryCode || newPassword.length < 4) {
      return NextResponse.json(
        { error: "Cần nhập Tên đăng nhập, Mã Ngọc Bài Khôi Phục và Mật khẩu mới (>= 4 ký tự)." },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({ where: { username } });
    if (!user || user.isBot || !user.recoveryCodeHash) {
      return NextResponse.json(
        { error: "Tài khoản không tồn tại hoặc không hỗ trợ khôi phục." },
        { status: 404 }
      );
    }

    const valid = await verifyPassword(recoveryCode, user.recoveryCodeHash);
    if (!valid) {
      return NextResponse.json(
        { error: "Mã Ngọc Bài Khôi Phục không chính xác." },
        { status: 401 }
      );
    }

    const passwordHash = await hashPassword(newPassword);
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash },
    });

    await setAuthCookie(user.id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Recover error:", err);
    return NextResponse.json(
      { error: "Không thể đặt lại mật khẩu lúc này." },
      { status: 500 }
    );
  }
}
