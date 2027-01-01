export type Entry = {
  id: string;
  date: string;
  minutes: number;
  code: string | null;
  subject?: string | null;
  topic?: string | null;
  taskTitle?: string | null;
  art: string | null;
};
export type Subject = { id: string; name: string; archived?: boolean };
export type Study = {
  owner: string;
  rows: Entry[];
  log: { id: string; createdAt: string; message: string }[];
};
export function load<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) || "null") ?? fallback;
  } catch {
    return fallback;
  }
}
export function sessionMeta(owner: string) {
  try {
    return {
      subjectCode: load("v16." + owner, {} as { subject?: string }).subject,
      companionCode: localStorage.getItem("guardian.v1." + owner),
    };
  } catch {
    return {};
  }
}
export function totals(rows: Entry[], date: string) {
  const now = new Date(date + "T00:00:00Z");
  const monday = new Date(+now - ((now.getUTCDay() + 6) % 7) * 86400000)
    .toISOString()
    .slice(0, 10);
  const days: Record<string, number> = {},
    subjects: Record<string, number> = Object.create(null),
    friends: Record<string, number> = Object.create(null);
  let week = 0,
    month = 0,
    year = 0;
  for (const r of rows) {
    days[r.date] = (days[r.date] || 0) + r.minutes;
    if (r.date >= monday && r.date <= date) week += r.minutes;
    if (r.date.slice(0, 7) === date.slice(0, 7)) month += r.minutes;
    if (r.date.slice(0, 4) === date.slice(0, 4)) year += r.minutes;
    const code = r.code || "";
    subjects[code] = (subjects[code] || 0) + r.minutes;
    if (r.art) friends[r.art] = (friends[r.art] || 0) + r.minutes;
  }
  return {
    days,
    subjects,
    friends,
    periods: [days[date] || 0, week, month, year],
  };
}
export function adapt(tier: number, fps: number, streak: number) {
  const next =
    fps < 38
      ? Math.min(0, streak) - 1
      : fps >= 55
        ? Math.max(0, streak) + 1
        : 0;
  return next <= -2
    ? [Math.max(0, tier - 1), 0]
    : next >= 5
      ? [Math.min(2, tier + 1), 0]
      : [tier, next];
}
