import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { parsePreferences } from "@/lib/realms";
import { ensureWorldSeeded } from "@/lib/seedData";
import { buildUserSessionPayload } from "@/lib/userProfile";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(request: Request) {
  const headers = { "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0" };
  try {
    await ensureWorldSeeded();
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ user: null }, { headers });
    }

    const isBoot = new URL(request.url).searchParams.get("boot") === "1";

    const logReturnIfBoot = async () => {
      if (!isBoot || user.isBot) return;
      const recentSelfJoin = await prisma.worldLog.findFirst({
        where: {
          userId: user.id,
          eventType: "USER_JOINED",
          createdAt: { gte: new Date(Date.now() - 4_000) },
        },
        select: { id: true },
      });
      if (!recentSelfJoin) {
        const isThienDao = user.username.toLowerCase() === "lewis";
        await prisma.worldLog.create({
          data: {
            userId: user.id,
            sectName: user.sect?.name ?? null,
            eventType: "USER_JOINED",
            message: isThienDao
              ? "Thiên Đạo Lewis vừa xuất trần!"
              : `Đạo hữu ${user.daoHieu} vừa quay trở lại tu luyện!`,
            createdAt: new Date(),
          },
        });
      }
    };

    const [payload] = await Promise.all([
      buildUserSessionPayload(user),
      logReturnIfBoot(),
    ]);

    return NextResponse.json(payload, { headers });
  } catch (err) {
    console.error("GET /api/auth/me error:", err);
    return NextResponse.json({ error: "Lỗi máy chủ." }, { status: 500, headers });
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
    }

    const body = await request.json();
    const currentPrefs = parsePreferences(user.preferences);
    const nextPrefs = body.preferences
      ? { ...currentPrefs, ...body.preferences }
      : currentPrefs;

    const daoHieu =
      typeof body.daoHieu === "string" && body.daoHieu.trim().length >= 2
        ? body.daoHieu.trim().slice(0, 32)
        : user.daoHieu;

    const spiritRoot =
      typeof body.spiritRoot === "string"
        ? body.spiritRoot.toUpperCase()
        : user.spiritRoot;

    const nascentForm =
      typeof body.nascentForm === "string" && body.nascentForm.trim()
        ? body.nascentForm.trim()
        : user.nascentForm;

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        daoHieu,
        spiritRoot,
        nascentForm,
        preferences: JSON.stringify(nextPrefs),
      },
      include: { sect: true },
    });

    return NextResponse.json({
      ok: true,
      preferences: parsePreferences(updated.preferences),
      daoHieu: updated.daoHieu,
      spiritRoot: updated.spiritRoot,
      nascentForm: updated.nascentForm,
    });
  } catch (err) {
    console.error("PATCH /api/auth/me error:", err);
    return NextResponse.json(
      { error: "Không thể cập nhật thiết lập." },
      { status: 500 }
    );
  }
}
