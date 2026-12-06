import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const BROADCAST_EVENT_TYPES = ["USER_JOINED", "BREAKTHROUGH", "DEVIATION", "THIEN_DAO"];

/**
 * Thông Báo Toàn Tu Tiên Giới — API siêu nhẹ.
 * Đọc trực tiếp 5 bản ghi mới nhất (trong 60 giây gần nhất) từ bảng Nhật Ký (WorldLog) trên DB.
 * Chỉ lấy sự kiện của người thật (bỏ qua bot) để tránh spam pop-up.
 */
export async function GET() {
  const headers = { "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0" };
  try {
    const since = new Date(Date.now() - 60_000);
    const logs = await prisma.worldLog.findMany({
      where: {
        createdAt: { gte: since },
        eventType: { in: BROADCAST_EVENT_TYPES },
        user: { is: { isBot: false } },
      },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        userId: true,
        eventType: true,
        message: true,
        createdAt: true,
        user: { select: { username: true } },
      },
    });

    const broadcasts = logs.map((log) => ({
      id: log.id,
      userId: log.userId,
      eventType: log.eventType,
      message: log.message,
      createdAt: log.createdAt.toISOString(),
      isThienDao:
        log.eventType === "THIEN_DAO" ||
        log.user?.username?.toLowerCase() === "lewis",
    }));

    return NextResponse.json({ broadcasts }, { headers });
  } catch (err) {
    console.error("Broadcast error:", err);
    return NextResponse.json({ broadcasts: [] }, { headers });
  }
}
