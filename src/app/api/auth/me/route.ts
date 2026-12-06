import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  getElementInfo,
  getNextRealm,
  getRealmByLevel,
  parsePreferences,
} from "@/lib/realms";
import { ensureWorldSeeded } from "@/lib/seedData";

export async function GET() {
  try {
    await ensureWorldSeeded();
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ user: null });
    }

    const [activeSession, recentSessions, completedSessions] = await Promise.all([
      prisma.focusSession.findFirst({
        where: { userId: user.id, status: "IN_PROGRESS" },
        orderBy: { startedAt: "desc" },
        include: { task: true },
      }),
      prisma.focusSession.findMany({
        where: { userId: user.id, status: { in: ["COMPLETED", "FAILED"] } },
        orderBy: { startedAt: "desc" },
        take: 25,
        include: { task: { select: { id: true, title: true } } },
      }),
      prisma.focusSession.findMany({
        where: { userId: user.id, status: "COMPLETED", mode: "FOCUS" },
        select: { plannedMinutes: true, startedAt: true },
      }),
    ]);

    const totalFocusMinutes = completedSessions.reduce(
      (sum, s) => sum + s.plannedMinutes,
      0
    );

    // Build 7-day focus minutes summary
    const today = new Date();
    const dailyStats: Array<{ date: string; label: string; minutes: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const iso = d.toISOString().slice(0, 10);
      const label = `${d.getDate()}/${d.getMonth() + 1}`;
      const minutes = completedSessions
        .filter((s) => s.startedAt.toISOString().slice(0, 10) === iso)
        .reduce((acc, s) => acc + s.plannedMinutes, 0);
      dailyStats.push({ date: iso, label, minutes });
    }

    const realm = getRealmByLevel(user.realmLevel);
    const nextRealm = getNextRealm(user.realmLevel);
    const canBreakthrough = nextRealm ? user.currentExp >= nextRealm.requiredExp : false;

    return NextResponse.json({
      user: {
        id: user.id,
        username: user.username,
        daoHieu: user.daoHieu,
        isThienDao: user.username.toLowerCase() === "lewis",
        spiritRoot: user.spiritRoot,
        elementInfo: getElementInfo(user.spiritRoot),
        nascentForm: user.nascentForm,
        sectId: user.sectId,
        sect: user.sect,
        realmLevel: user.realmLevel,
        realm,
        nextRealm,
        canBreakthrough,
        currentExp: user.currentExp,
        spiritStones: user.spiritStones,
        streakDays: user.streakDays,
        lastFocusDate: user.lastFocusDate,
        preferences: parsePreferences(user.preferences),
        createdAt: user.createdAt,
        totalFocusMinutes,
        totalCompletedSessions: completedSessions.length,
        dailyStats,
      },
      activeSession,
      recentSessions,
    });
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
