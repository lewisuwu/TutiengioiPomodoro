import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
    }

    const { id } = await context.params;
    const existing = await prisma.task.findFirst({
      where: { id, userId: user.id },
    });
    if (!existing) {
      return NextResponse.json({ error: "Không tìm thấy nhiệm vụ." }, { status: 404 });
    }

    const body = await request.json();
    const data: Record<string, unknown> = {};
    if (typeof body.status === "string" && ["TODO", "DONE"].includes(body.status)) {
      data.status = body.status;
      if (existing.status !== body.status) data.completedAt = body.status === "DONE" ? new Date() : null;
    }
    if (typeof body.title === "string" && body.title.trim()) {
      data.title = body.title.trim().slice(0, 120);
    }
    if (typeof body.targetSessions === "number") {
      data.targetSessions = Math.max(1, Math.min(20, body.targetSessions));
    }

    const task = await prisma.task.update({
      where: { id: existing.id },
      data,
    });

    return NextResponse.json({ task });
  } catch (err) {
    console.error("Update task error:", err);
    return NextResponse.json({ error: "Lỗi cập nhật nhiệm vụ." }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
    }

    const { id } = await context.params;
    await prisma.task.deleteMany({
      where: { id, userId: user.id },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Delete task error:", err);
    return NextResponse.json({ error: "Lỗi xóa nhiệm vụ." }, { status: 500 });
  }
}
