import { prisma } from "./prisma";
import { parsePreferences, type UserPreferences } from "./realms";

// Callers often hold a snapshot across long-running AI requests. Only write
// their own changed keys, never replay an old transcript or another tab's edits.
export async function mergePreferences(user: { id: string; preferences: string }, next: UserPreferences) {
  const base = parsePreferences(user.preferences);
  const changes = Object.entries(next).filter(([key, value]) =>
    key !== "gpaProfile" && JSON.stringify(value) !== JSON.stringify(base[key as keyof UserPreferences])
  );
  if (!changes.length) return;
  let raw = user.preferences;
  for (let attempt = 0; attempt < 4; attempt++) {
    const current = JSON.parse(raw);
    if (!current || typeof current !== "object" || Array.isArray(current)) throw new Error("Invalid preferences");
    if (changes.some(([key]) => key === "academicKnowledge") &&
        JSON.stringify(current.academicKnowledge) !== JSON.stringify(base.academicKnowledge)) {
      throw new Error("Hồ sơ học tập vừa thay đổi. Vui lòng tải lại.");
    }
    const result = await prisma.user.updateMany({
      where: { id: user.id, preferences: raw },
      data: { preferences: JSON.stringify({ ...current, ...Object.fromEntries(changes) }) },
    });
    if (result.count === 1) return;
    raw = (await prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { preferences: true } })).preferences;
  }
  throw new Error("Concurrent preferences update");
}
