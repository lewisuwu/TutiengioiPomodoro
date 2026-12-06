import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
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
    const plannedMinutes = Math.max(1, Math.min(180, Number(body.plannedMinutes) || 25));
    const taskId = typeof body.taskId === "string" && body.taskId ? body.taskId : null;

    // Close any stray IN_PROGRESS session so user only has 1 active session
    await prisma.focusSession.updateMany({
      where: { userId: user.id, status: "IN_PROGRESS" },
      data: { status: "FAILED", endedAt: new Date() },
    });

    // Verify task ownership if taskId provided
    let validTaskId: string | null = null;
    if (taskId) {
      const task = await prisma.task.findFirst({
        where: { id: taskId, userId: user.id },
      });
      if (task) validTaskId = task.id;
    }

    const session = await prisma.focusSession.create({
      data: {
        userId: user.id,
        taskId: validTaskId,
        mode,
        plannedMinutes,
        startedAt: new Date(),
        status: "IN_PROGRESS",
      },
      include: { task: true },
    });

    return NextResponse.json({ session }, { status: 201 });
  } catch (err) {
    console.error("Start session error:", err);
    return NextResponse.json(
      { error: "Không thể bắt đầu phiên bế quan." },
      { status: 500 }
    );
  }
}
