import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { DEFAULT_PREFERENCES, REALMS } from "@/lib/realms";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
    }

    const payload = await request.json();
    if (!payload || !payload.user || typeof payload.user.currentExp !== "number") {
      return NextResponse.json(
        { error: "File Ngọc Giản không hợp lệ hoặc bị hỏng định dạng." },
        { status: 400 }
      );
    }

    // Restore or match Sect if provided
    let sectId = user.sectId;
    if (payload.sect && typeof payload.sect.name === "string") {
      const foundSect = await prisma.sect.findUnique({
        where: { name: payload.sect.name },
      });
      if (foundSect) {
        sectId = foundSect.id;
      } else if (payload.sect.isCustom) {
        const recreated = await prisma.sect.create({
          data: {
            name: payload.sect.name,
            slogan: payload.sect.slogan || "Tông môn phục hưng từ Ngọc Giản.",
            element: payload.sect.element || "MOC",
            accentColor: payload.sect.accentColor || "#2E6F5E",
            isCustom: true,
            founderUsername: user.username,
            totalContribution: 100,
          },
        });
        sectId = recreated.id;
      }
    }

    const clampedLevel = Math.max(
      1,
      Math.min(REALMS.length, Number(payload.user.realmLevel) || 1)
    );
    const mergedPrefs = {
      ...DEFAULT_PREFERENCES,
      ...(payload.user.preferences || {}),
    };

    await prisma.user.update({
      where: { id: user.id },
      data: {
        daoHieu: String(payload.user.daoHieu || user.daoHieu).slice(0, 32),
        spiritRoot: String(payload.user.spiritRoot || user.spiritRoot),
        nascentForm: String(payload.user.nascentForm || user.nascentForm),
        realmLevel: clampedLevel,
        currentExp: Math.max(0, Math.floor(payload.user.currentExp)),
        spiritStones: Math.max(0, Math.floor(Number(payload.user.spiritStones) || 0)),
        streakDays: Math.max(0, Math.floor(Number(payload.user.streakDays) || 0)),
        lastFocusDate: payload.user.lastFocusDate || null,
        sectId,
        preferences: JSON.stringify(mergedPrefs),
      },
    });

    // Replace tasks and sessions cleanly from backup
    if (Array.isArray(payload.tasks)) {
      await prisma.task.deleteMany({ where: { userId: user.id } });
      if (payload.tasks.length > 0) {
        await prisma.task.createMany({
          data: payload.tasks.slice(0, 200).map((t: Record<string, unknown>) => ({
            userId: user.id,
            title: String(t.title || "Nhiệm vụ").slice(0, 120),
            category: String(t.category || "Tu Luyện").slice(0, 24),
            targetSessions: Math.max(1, Number(t.targetSessions) || 2),
            completedSessions: Math.max(0, Number(t.completedSessions) || 0),
            status: t.status === "DONE" ? "DONE" : "TODO",
          })),
        });
      }
    }

    if (Array.isArray(payload.focusSessions)) {
      await prisma.focusSession.deleteMany({ where: { userId: user.id } });
      if (payload.focusSessions.length > 0) {
        await prisma.focusSession.createMany({
          data: payload.focusSessions
            .slice(-500)
            .map((s: Record<string, unknown>) => ({
              userId: user.id,
              mode: String(s.mode || "FOCUS"),
              plannedMinutes: Math.max(1, Number(s.plannedMinutes) || 25),
              startedAt: s.startedAt ? new Date(String(s.startedAt)) : new Date(),
              endedAt: s.endedAt ? new Date(String(s.endedAt)) : null,
              status: ["COMPLETED", "FAILED"].includes(String(s.status))
                ? String(s.status)
                : "COMPLETED",
              expEarned: Math.max(0, Number(s.expEarned) || 0),
              stonesEarned: Math.max(0, Number(s.stonesEarned) || 0),
              contributionEarned: Math.max(0, Number(s.contributionEarned) || 0),
            })),
        });
      }
    }

    return NextResponse.json({
      ok: true,
      restoredTasks: Array.isArray(payload.tasks) ? payload.tasks.length : 0,
      restoredSessions: Array.isArray(payload.focusSessions)
        ? payload.focusSessions.length
        : 0,
    });
  } catch (err) {
    console.error("Backup import error:", err);
    return NextResponse.json(
      { error: "Khôi phục từ Ngọc Giản thất bại." },
      { status: 500 }
    );
  }
}
