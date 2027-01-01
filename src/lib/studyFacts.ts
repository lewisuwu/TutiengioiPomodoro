const TZ = "Asia/Ho_Chi_Minh";
export type Period = "all" | "week" | "month" | "year";

export function dateKey(date: Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}
export function periodStart(period: Period, now: Date) {
  const key = dateKey(now);
  if (period === "all") return new Date("1970-01-01T00:00:00Z");
  const [year, month] = key.split("-").map(Number);
  if (period === "year") return new Date(`${year}-01-01T00:00:00+07:00`);
  if (period === "month") return new Date(`${year}-${String(month).padStart(2, "0")}-01T00:00:00+07:00`);
  const localMidnight = new Date(`${key}T00:00:00+07:00`);
  const weekday = new Date(localMidnight.getTime() + 7 * 3600000).getUTCDay();
  return new Date(localMidnight.getTime() - ((weekday + 6) % 7) * 86400000);
}
export function elapsedMinutes(startedAt: Date, endedAt: Date | null) {
  if (!endedAt || endedAt <= startedAt) return 0;
  return Math.max(0, Math.floor((endedAt.getTime() - startedAt.getTime()) / 60000));
}
export function buildStudyFacts(
  tasks: Array<{id:string;title:string;subject:string|null;topic:string|null;status:string;completedAt:Date|null}>,
  sessions: Array<{id:string;taskId:string|null;startedAt:Date;endedAt:Date|null;task:{id:string;title:string;subject:string|null;topic:string|null}|null}>,
  period: Period,
  now: Date
) {
  const start = periodStart(period, now);
  const selectedTasks = tasks.filter(t => t.status === "DONE" && t.completedAt && t.completedAt >= start && t.completedAt <= now);
  const selectedSessions = sessions.filter(s => s.endedAt && s.endedAt >= start && s.endedAt <= now);
  const totalMinutes = selectedSessions.reduce((sum, s) => sum + elapsedMinutes(s.startedAt, s.endedAt), 0);
  const bySubject = new Map<string, {subject:string;minutes:number;completedTasks:number;topics:Set<string>;tasks:Array<{id:string;title:string;completedAt:string|null}>}>();
  for (const task of selectedTasks) {
    const subject = task.subject?.trim() || "CHƯA PHÂN MÔN";
    const group = bySubject.get(subject) ?? {subject,minutes:0,completedTasks:0,topics:new Set<string>(),tasks:[]};
    group.completedTasks++;
    if (task.topic?.trim()) group.topics.add(task.topic.trim());
    group.tasks.push({id:task.id,title:task.title,completedAt:task.completedAt?.toISOString() ?? null});
    bySubject.set(subject,group);
  }
  for (const session of selectedSessions) {
    const subject = session.task?.subject?.trim() || "CHƯA PHÂN MÔN";
    const group = bySubject.get(subject) ?? {subject,minutes:0,completedTasks:0,topics:new Set<string>(),tasks:[]};
    group.minutes += elapsedMinutes(session.startedAt, session.endedAt);
    if (session.task?.topic?.trim()) group.topics.add(session.task.topic.trim());
    bySubject.set(subject,group);
  }
  return {period,periodStart:start.toISOString(),periodEnd:now.toISOString(),completedTaskCount:selectedTasks.length,sessionCount:selectedSessions.length,totalMinutes,subjects:Array.from(bySubject.values()).map(g=>({...g,topics:Array.from(g.topics),tasks:g.tasks})).sort((a,b)=>b.minutes-a.minutes),completedTasks:selectedTasks.map(t=>({id:t.id,title:t.title,subject:t.subject,topic:t.topic,completedAt:t.completedAt?.toISOString()??null})),unfinishedTasks:tasks.filter(t=>t.status!=="DONE").map(t=>({title:t.title,subject:t.subject,topic:t.topic})),sessions:selectedSessions.map(s=>({id:s.id,taskId:s.taskId,taskTitle:s.task?.title??"Phiên không gắn nhiệm vụ",minutes:elapsedMinutes(s.startedAt,s.endedAt),endedAt:s.endedAt?.toISOString()??null,subject:s.task?.subject??null,topic:s.task?.topic??null}))};
}
