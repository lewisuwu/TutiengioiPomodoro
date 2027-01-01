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
    if (body.classification && typeof body.classification === "object") {
      const classification = body.classification as { subject?: unknown; topic?: unknown };
      if ((classification.subject !== null && typeof classification.subject !== "string") || (classification.topic !== null && typeof classification.topic !== "string")) {
        return NextResponse.json({ error: "Môn học hoặc chủ đề không hợp lệ." }, { status: 400 });
      }
      const subject = typeof classification.subject === "string" ? classification.subject.trim().replace(/\s+/g, " ").slice(0, 80) : "";
      const topic = typeof classification.topic === "string" ? classification.topic.trim().replace(/\s+/g, " ").slice(0, 100) : "";
      if (subject) {
        const duplicate = await prisma.task.findFirst({ where: { userId: user.id, id: { not: existing.id }, subject: { equals: subject, mode: "insensitive" } }, select: { subject: true } });
        data.subject = duplicate?.subject ?? subject;
      } else data.subject = null;
      data.topic = topic || null;
      // Any explicit classification payload is a human decision, including
      // clearing the visible subject. Keep the manual override sticky so a
      // later Gemini pass can never write over that decision.
      data.classificationSource = "MANUAL";
      data.classificationConfidence = null;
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
