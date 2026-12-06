import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const thirtySecAgo = new Date(Date.now() - 30_000);
    const logs = await prisma.worldLog.findMany({
      where: {
        eventType: "USER_JOINED",
        createdAt: { gte: thirtySecAgo },
      },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: {
        id: true,
        userId: true,
        message: true,
        createdAt: true,
      },
    });

    const recentJoins = logs.map((j) => {
      const daoHieu = j.message
        .replace(/\s*\([^)]*\)\s*vừa vào tu luyện!?$/i, "")
        .replace(/\s*vừa vào tu luyện!?$/i, "")
        .trim();
      return {
        id: j.id,
        userId: j.userId,
        daoHieu: daoHieu || j.message,
        loginTime: j.createdAt.toISOString(),
        message: `${daoHieu || j.message} vừa vào tu luyện!`,
      };
    });

    return NextResponse.json(
      { recentJoins },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
        },
      }
    );
  } catch {
    return NextResponse.json(
      { recentJoins: [] },
      { headers: { "Cache-Control": "no-store" } }
    );
  }
}
