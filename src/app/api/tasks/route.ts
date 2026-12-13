import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
};

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401, headers: NO_STORE_HEADERS });
  }

  const tasks = await prisma.task.findMany({
    where: { userId: user.id },
    orderBy: [{ status: "desc" }, { createdAt: "desc" }],
  });

  return NextResponse.json({ tasks }, { headers: NO_STORE_HEADERS });
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
    }

    const body = await request.json();
    const title = String(body.title || "").trim();
    const category = String(body.category || "Tu Luyện").trim().slice(0, 24);
    const targetSessions = Math.max(1, Math.min(20, Number(body.targetSessions) || 2));

    if (!title || title.length > 120) {
      return NextResponse.json(
        { error: "Nội dung nhiệm vụ cần từ 1 đến 120 ký tự." },
        { status: 400 }
      );
    }

    const task = await prisma.task.create({
      data: {
        userId: user.id,
        title,
        category,
        targetSessions,
      },
    });

    return NextResponse.json({ task }, { status: 201 });
  } catch (err) {
    console.error("Create task error:", err);
    return NextResponse.json(
      { error: "Không thể tạo nhiệm vụ." },
      { status: 500 }
    );
  }
}
