import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const latestJoin = await prisma.worldLog.findFirst({
      where: { eventType: "USER_JOINED" },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        message: true,
        createdAt: true,
      },
    });

    return NextResponse.json({ latestJoin });
  } catch {
    return NextResponse.json({ latestJoin: null });
  }
}
