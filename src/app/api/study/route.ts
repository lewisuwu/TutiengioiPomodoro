import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getVietnamDateKey, parsePreferences } from "@/lib/realms";
export async function GET() {
  const user = await getCurrentUser();
  if (!user)
    return Response.json({ error: "Vui lòng đăng nhập" }, { status: 401 });
  const preferences = parsePreferences(user.preferences);
  const [rows, log] = await Promise.all([
    prisma.focusSession.findMany({
      where: { userId: user.id, status: "COMPLETED", mode: "FOCUS" },
      select: {
        id: true,
        endedAt: true,
        startedAt: true,
        plannedMinutes: true,
        subjectCode: true,
        companionCode: true,
        task: { select: { title: true } },
      },
      orderBy: { endedAt: "desc" },
    }),
    prisma.worldLog.findMany({
      where: {
        userId: user.id,
        eventType: { in: ["BREAKTHROUGH", "DEVIATION", "BREAKTHROUGH_FAIL"] },
      },
      select: { id: true, createdAt: true, message: true },
      orderBy: { createdAt: "desc" },
    }),
  ]);
  return Response.json(
    {
      owner: user.id,
      rows: rows.map((s) => ({
        id: s.id,
        date: getVietnamDateKey(s.endedAt ?? s.startedAt),
        minutes: s.plannedMinutes,
        code: s.subjectCode,
        art: s.companionCode,
        taskTitle: s.task?.title ?? null,
      })),
      log,
      plannerRows: preferences.studyPlannerNotebook ?? [],
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
