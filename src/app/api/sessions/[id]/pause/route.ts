import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Hãy đăng nhập." }, { status: 401 });
  const { id } = await params;
  const data = await req.json().catch(() => null);
  if (typeof data?.pause !== "boolean")
    return Response.json(
      { error: "Trạng thái không hợp lệ." },
      { status: 400 },
    );
  return prisma.$transaction(async (tx) => {
    const session = await tx.focusSession.findFirst({
      where: { id, userId: user.id, status: "IN_PROGRESS" },
      include: { task: true },
    });
    if (!session)
      return Response.json({ error: "Phiên đã kết thúc." }, { status: 409 });
    if (Boolean(session.pausedAt) === data.pause)
      return Response.json({ session });
    const now = new Date();
    if (
      !session.pausedAt &&
      +now >= +session.startedAt + 60000 * session.plannedMinutes
    )
      return Response.json({ error: "Đã hết giờ." }, { status: 409 });
    const resumedStartedAt = session.pausedAt
      ? new Date(+session.startedAt + (+now - +session.pausedAt))
      : session.startedAt;
    const result = await tx.focusSession.updateMany({
      where: {
        id,
        userId: user.id,
        status: "IN_PROGRESS",
        pausedAt: session.pausedAt,
        startedAt: session.startedAt,
      },
      data: session.pausedAt
        ? { pausedAt: null, startedAt: resumedStartedAt }
        : { pausedAt: now },
    });
    if (!result.count)
      return Response.json({ error: "Đang đồng bộ lại." }, { status: 409 });

    // The guarded update already gives us the exact new values; avoid a second DB read.
    return Response.json({
      session: {
        ...session,
        pausedAt: session.pausedAt ? null : now,
        startedAt: session.pausedAt ? resumedStartedAt : session.startedAt,
      },
    });
  });
}
