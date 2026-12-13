import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const BROADCAST_EVENT_TYPES = [
  "USER_JOINED",
  "BREAKTHROUGH",
  "DEVIATION",
  "THIEN_DAO",
  "THIEN_DAO_QUOTE",
];

/**
 * Thông Báo Toàn Tu Tiên Giới — API siêu nhẹ.
 * Đọc trực tiếp 5 bản ghi mới nhất (trong 60 giây gần nhất) từ bảng Nhật Ký (WorldLog) trên DB.
 * Chỉ lấy sự kiện của người thật (bỏ qua bot) để tránh spam pop-up.
 */
import type { TruyenAmConfig, TruyenAmStyle } from "@/lib/types";

const ALLOWED_STYLES = new Set<TruyenAmStyle>([
  "ancient_scroll",
  "imperial_gold",
  "jade_slip",
  "violet_thunder",
  "crimson_edict",
]);

function parseTruyenAmConfig(raw: string | null | undefined): TruyenAmConfig {
  const fallback: TruyenAmConfig = {
    style: "ancient_scroll",
    title: "THIÊN ĐẠO TRUYỀN ÂM",
    seal: "勅",
    durationSec: 0,
    align: "left",
  };
  if (!raw || !raw.startsWith("{")) return fallback;
  try {
    const parsed = JSON.parse(raw) as Partial<TruyenAmConfig>;
    const style =
      parsed.style && ALLOWED_STYLES.has(parsed.style)
        ? parsed.style
        : fallback.style;
    const title =
      typeof parsed.title === "string" && parsed.title.trim()
        ? parsed.title.trim().slice(0, 48)
        : fallback.title;
    const seal =
      typeof parsed.seal === "string" && parsed.seal.trim()
        ? Array.from(parsed.seal.trim())[0] || fallback.seal
        : fallback.seal;
    const durationSec =
      typeof parsed.durationSec === "number" && Number.isFinite(parsed.durationSec)
        ? parsed.durationSec === 0
          ? 0
          : Math.max(6, Math.min(60, Math.round(parsed.durationSec)))
        : fallback.durationSec;
    const align = parsed.align === "center" ? "center" : "left";
    return { style, title, seal, durationSec, align };
  } catch {
    return fallback;
  }
}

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
      take: 8,
      select: {
        id: true,
        userId: true,
        sectName: true,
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
      truyenAmConfig:
        log.eventType === "THIEN_DAO" ? parseTruyenAmConfig(log.sectName) : null,
    }));

    return NextResponse.json({ broadcasts }, { headers });
  } catch (err) {
    console.error("Broadcast error:", err);
    return NextResponse.json({ broadcasts: [] }, { headers });
  }
}
