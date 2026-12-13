import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { accessible } from "@/components/gallery";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
    }

    const body = await request.json();
    const mode = ["FOCUS", "SHORT_BREAK", "LONG_BREAK"].includes(body.mode)
      ? body.mode
      : "FOCUS";
    const plannedMinutes = Math.max(
      1,
      Math.min(180, Math.floor(Number(body.plannedMinutes)) || 25),
    );
    const taskId =
      typeof body.taskId === "string" && body.taskId ? body.taskId : null;

    // Verify task ownership if taskId provided
    let validTaskId: string | null = null;
    if (taskId) {
      const task = await prisma.task.findFirst({
        where: { id: taskId, userId: user.id },
      });
      if (task) validTaskId = task.id;
    }

    const session = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "User" WHERE id=${user.id} FOR UPDATE`;
      const active = await tx.focusSession.findFirst({
        where: { userId: user.id, status: "IN_PROGRESS" },
        include: { task: true },
      });
      if (active) return active;
      const { _sum } = await tx.focusSession.aggregate({
        where: { userId: user.id, status: "COMPLETED", mode: "FOCUS" },
        _sum: { plannedMinutes: true },
      });
      const companionCode =
        typeof body.companionCode === "string" &&
        accessible(
          body.companionCode,
          _sum.plannedMinutes ?? 0,
          user.username.toLowerCase() === "lewis",
        )
          ? body.companionCode
          : null;
      return tx.focusSession.create({
        data: {
          userId: user.id,
          taskId: validTaskId,
          companionCode,
          subjectCode:
            typeof body.subjectCode === "string"
              ? body.subjectCode.trim().slice(0, 64) || null
              : null,
          mode,
          plannedMinutes,
          startedAt: new Date(),
          status: "IN_PROGRESS",
        },
        include: { task: true },
      });
    });
    return NextResponse.json({ session }, { status: 201 });
  } catch (err) {
    console.error("Start session error:", err);
    return NextResponse.json(
      { error: "Không thể bắt đầu phiên bế quan." },
      { status: 500 },
    );
  }
}
