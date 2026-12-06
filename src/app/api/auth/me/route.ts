import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { parsePreferences } from "@/lib/realms";
import { ensureWorldSeeded } from "@/lib/seedData";
import { buildUserSessionPayload } from "@/lib/userProfile";

export async function GET() {
  try {
    await ensureWorldSeeded();
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ user: null });
    }

    const payload = await buildUserSessionPayload(user);
    return NextResponse.json(payload);
  } catch (err) {
    console.error("GET /api/auth/me error:", err);
    return NextResponse.json({ error: "Lỗi máy chủ." }, { status: 500 });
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
