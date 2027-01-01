import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { parsePreferences } from "@/lib/realms";
import { callGeminiGenerateContent } from "@/lib/geminiClient";

export const dynamic = "force-dynamic";
export const revalidate = 0;
const TZ = "Asia/Ho_Chi_Minh";
const NO_STORE = { "Cache-Control": "private, no-store" };
const UNCLASSIFIED_LABEL = "CHƯA PHÂN MÔN";
const MAX_CLASSIFY_TASKS = 80;
const MAX_SUBJECTS = 120;
type Period = "all" | "week" | "month" | "year";
type Node = { name: string; completed: boolean; children: Node[] };
function dateKey(date: Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}
function periodStart(period: Period, now: Date) {
  const key = dateKey(now);
  if (period === "all") return new Date("1970-01-01T00:00:00Z");
  const [year, month, day] = key.split("-").map(Number);
  if (period === "year") return new Date(`${year}-01-01T00:00:00+07:00`);
  if (period === "month") return new Date(`${year}-${String(month).padStart(2,"0")}-01T00:00:00+07:00`);
  const localMidnight = new Date(`${key}T00:00:00+07:00`);
  const weekday = new Date(localMidnight.getTime() + 7 * 3600000).getUTCDay();
  return new Date(localMidnight.getTime() - ((weekday + 6) % 7) * 86400000);
}
function studySubjectLabel(value: string | null | undefined) {
  const clean = value?.normalize("NFKC").trim().replace(/\s+/g, " ");
  if (!clean || normalizeStudyText(clean) === normalizeStudyText(UNCLASSIFIED_LABEL) || clean.toLocaleLowerCase("en") === "unclassified") {
    return UNCLASSIFIED_LABEL;
  }
  return clean;
}
function buildStudyFacts(tasks: Array<{id:string;title:string;subject:string|null;topic:string|null;status:string;completedAt:Date|null}>, sessions: Array<{id:string;taskId:string|null;plannedMinutes:number;startedAt:Date;endedAt:Date|null;task:{id:string;title:string;subject:string|null;topic:string|null}|null;fallbackSubject?:string|null;fallbackTopic?:string|null}>, period: Period, now: Date) {
  const start = periodStart(period, now);
  const selectedTasks = tasks.filter(t => t.status === "DONE" && t.completedAt && t.completedAt >= start && t.completedAt <= now);
  const selectedSessions = sessions.filter(s => s.endedAt && s.endedAt >= start && s.endedAt <= now);
  const totalMinutes = selectedSessions.reduce((sum, s) => sum + s.plannedMinutes, 0);
  const bySubject = new Map<string, {subject:string;minutes:number;completedTasks:number;topics:Set<string>;tasks:Array<{id:string;title:string;completedAt:string|null}>}>();
  for (const task of selectedTasks) {
    const subject = studySubjectLabel(task.subject);
    const subjectKey = normalizeStudyText(subject);
    const group = bySubject.get(subjectKey) ?? {subject,minutes:0,completedTasks:0,topics:new Set<string>(),tasks:[]};
    group.completedTasks++;
    if (task.topic?.trim()) group.topics.add(task.topic.trim());
    group.tasks.push({id:task.id,title:task.title,completedAt:task.completedAt?.toISOString() ?? null});
    bySubject.set(subjectKey,group);
  }
  for (const session of selectedSessions) {
    const subject = studySubjectLabel(session.task?.subject?.trim() || session.fallbackSubject);
    const subjectKey = normalizeStudyText(subject);
    const group = bySubject.get(subjectKey) ?? {subject,minutes:0,completedTasks:0,topics:new Set<string>(),tasks:[]};
    group.minutes += session.plannedMinutes;
    const topic = session.task?.topic?.trim() || session.fallbackTopic?.trim();
    if (topic) group.topics.add(topic);
    bySubject.set(subjectKey,group);
  }
  return {period,periodStart:start.toISOString(),periodEnd:now.toISOString(),completedTaskCount:selectedTasks.length,sessionCount:selectedSessions.length,totalMinutes,subjects:Array.from(bySubject.values()).map(g=>({...g,topics:Array.from(g.topics),tasks:g.tasks})).sort((a,b)=>b.minutes-a.minutes),completedTasks:selectedTasks.map(t=>({id:t.id,title:t.title,subject:t.subject,topic:t.topic,completedAt:t.completedAt?.toISOString()??null})),unfinishedTasks:tasks.filter(t=>t.status!=="DONE").map(t=>({title:t.title,subject:t.subject,topic:t.topic})),sessions:selectedSessions.map(s=>({id:s.id,taskId:s.taskId,taskTitle:s.task?.title??"Phiên không gắn nhiệm vụ",minutes:s.plannedMinutes,endedAt:s.endedAt?.toISOString()??null,subject:s.task?.subject??s.fallbackSubject??null,topic:s.task?.topic??s.fallbackTopic??null}))};
}
function cleanJson(text: string): unknown {
  const clean = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  return JSON.parse(clean);
}
function normalizeStudyText(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("vi").replace(/đ/g, "d");
}
function inferTaskClassification(title: string): { subject: string; topic: string | null } | null {
  const value = normalizeStudyText(title);
  const topicRules: Array<[RegExp, string]> = [
    [/vong lap/, "Vòng lặp"], [/con tro/, "Con trỏ"], [/\bstruct\b/, "Struct"],
    [/\bclass\b|\boop\b|huong doi tuong/, "Lập trình hướng đối tượng"],
    [/\bmang\b/, "Mảng"], [/\bham\b/, "Hàm"], [/tich phan/, "Tích phân"],
    [/dao ham/, "Đạo hàm"], [/gioi han/, "Giới hạn"], [/ma tran/, "Ma trận"],
    [/dinh thuc/, "Định thức"], [/vector/, "Vector"], [/speaking|\bnoi\b/, "Luyện nói"],
    [/ngu phap/, "Ngữ pháp"], [/tu vung/, "Từ vựng"], [/\bgit\b|github/, "Git và quản lý phiên bản"],
    [/luyen de|giai de|de thi/, "Luyện đề"], [/on tap|on lai/, "Ôn tập"],
  ];
  const topic = topicRules.find(([pattern]) => pattern.test(value))?.[1] ?? null;
  if (value.includes("c++") || /\bcpp\b/.test(value)) return { subject: "C++", topic };
  if (/\b(nmlt|nhap mon lap trinh)\b/.test(value)) return { subject: "Nhập môn lập trình", topic };
  if (/\blinear algebra\b/.test(value)) return { subject: "Linear Algebra", topic };
  if (/\b(dstt|dai so tuyen tinh)\b|ma tran|dinh thuc|khong gian vector/.test(value)) return { subject: "Đại số tuyến tính", topic };
  if (/\b(pldc|phap luat dai cuong)\b/.test(value)) return { subject: "Pháp luật đại cương", topic };
  if (/\bgt\b|giai tich|tich phan|dao ham|gioi han/.test(value)) return { subject: "Giải tích", topic };
  if (/tieng anh|\benglish\b/.test(value)) return { subject: "Tiếng Anh", topic };
  if (/\bgit\b|github/.test(value)) return { subject: "Công cụ phát triển phần mềm", topic: topic ?? "Git và quản lý phiên bản" };
  if (/\btypescript\b/.test(value)) return { subject: "TypeScript", topic };
  if (/\bjavascript\b/.test(value)) return { subject: "JavaScript", topic };
  if (/\bpython\b/.test(value)) return { subject: "Python", topic };
  if (/\bjava\b/.test(value)) return { subject: "Java", topic };
  if (/\bsql\b|co so du lieu/.test(value)) return { subject: "Cơ sở dữ liệu", topic };
  return null;
}
function enrichSessionSubjects(
  sessions: Array<{id:string;taskId:string|null;plannedMinutes:number;startedAt:Date;endedAt:Date|null;subjectCode:string|null;companionCode:string|null;task:{id:string;title:string;subject:string|null;topic:string|null;userId:string}|null}>,
  preferences: ReturnType<typeof parsePreferences>,
  userId: string
) {
  const byCode = new Map<string,string>();
  const addCourseAlias = (alias: unknown, name: string) => {
    if (typeof alias !== "string") return;
    const key = alias.trim().toUpperCase().replace(/\s+/g, "");
    if (key) byCode.set(key, name);
  };
  for (const course of preferences.gpaProfile?.courses ?? []) {
    const name = typeof course.name === "string" ? course.name.trim() : "";
    if (!name) continue;
    // Some historical sessions stored the course UUID instead of its course code.
    addCourseAlias(course.courseCode, name);
    addCourseAlias(course.id, name);
    addCourseAlias(course.name, name);
  }
  for (const slot of preferences.studyPlannerProfile?.sessions ?? []) {
    const code = typeof slot.courseCode === "string" ? slot.courseCode : "";
    const name = typeof slot.courseName === "string" ? slot.courseName.trim() : "";
    const key = code.trim().toUpperCase().replace(/\s+/g,"");
    if (key && name) byCode.set(key,name);
  }
  return sessions.map(session => {
    const task = session.task?.userId === userId
      ? {id:session.task.id,title:session.task.title,subject:session.task.subject,topic:session.task.topic}
      : null;
    const code = session.subjectCode?.trim() ?? "";
    const key = code.toUpperCase().replace(/\s+/g,"");
    const codeInference = code ? inferTaskClassification(code) : null;
    return {
      ...session,
      task,
      fallbackSubject: task?.subject ?? byCode.get(key) ?? codeInference?.subject ?? null,
      fallbackTopic: task?.topic ?? codeInference?.topic ?? null
    };
  });
}
function validMindmap(value: unknown, depth = 0, count = { n: 0 }): value is Node[] {
  if (!Array.isArray(value) || depth > 4) return false;
  return value.every((node) => {
    count.n++;
    return count.n <= 120 && !!node && typeof node === "object" && typeof node.name === "string" && node.name.length <= 100 && typeof node.completed === "boolean" && validMindmap(node.children, depth + 1, count);
  });
}

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({error:"Vui lòng đăng nhập"},{status:401,headers:NO_STORE});
  const url = new URL(request.url);
  const periodParam = url.searchParams.get("period") ?? "all";
  const period: Period = ["all","week","month","year"].includes(periodParam) ? periodParam as Period : "all";
  const start = periodStart(period,new Date());
  const end = new Date();
  const preferences = parsePreferences(user.preferences);
  const [tasks,sessions,log] = await Promise.all([
    prisma.task.findMany({where:{userId:user.id,OR:[{status:"DONE",completedAt:{gte:start,lte:end}},{status:"TODO"}]},select:{id:true,title:true,subject:true,topic:true,status:true,completedAt:true,category:true,createdAt:true,classificationSource:true,classificationConfidence:true},orderBy:[{completedAt:"desc"},{createdAt:"desc"}]}),
    prisma.focusSession.findMany({where:{userId:user.id,mode:"FOCUS",status:"COMPLETED",endedAt:{gte:start,lte:end}},select:{id:true,taskId:true,plannedMinutes:true,subjectCode:true,companionCode:true,startedAt:true,endedAt:true,task:{select:{id:true,title:true,subject:true,topic:true,userId:true}}},orderBy:{endedAt:"desc"}}),
    prisma.worldLog.findMany({where:{userId:user.id,eventType:{in:["BREAKTHROUGH","DEVIATION","BREAKTHROUGH_FAIL"]}},select:{id:true,createdAt:true,message:true},orderBy:{createdAt:"desc"}})
  ]);
  const safeSessions = enrichSessionSubjects(sessions,preferences,user.id);
  const summary = buildStudyFacts(tasks,safeSessions,period,end);
  const rows = safeSessions.map(s=>({id:s.id,date:s.endedAt?dateKey(s.endedAt):"",time:s.endedAt?new Intl.DateTimeFormat("vi-VN",{timeZone:TZ,hour:"2-digit",minute:"2-digit",hour12:false}).format(s.endedAt):"",part:s.endedAt?Number(new Intl.DateTimeFormat("en-US",{timeZone:TZ,hour:"2-digit",hourCycle:"h23"}).format(s.endedAt))<12?"Buổi sáng":Number(new Intl.DateTimeFormat("en-US",{timeZone:TZ,hour:"2-digit",hourCycle:"h23"}).format(s.endedAt))<18?"Buổi chiều":"Buổi tối":"",minutes:s.plannedMinutes,code:s.subjectCode??null,art:s.companionCode??null,taskId:s.taskId,taskTitle:s.task?.title??"Phiên không gắn nhiệm vụ",subject:s.task?.subject??s.fallbackSubject??null,topic:s.task?.topic??s.fallbackTopic??null}));
  return Response.json({owner:user.id,rows,completedTasks:summary.completedTasks,tasks,summary,log,plannerRows:preferences.studyPlannerNotebook??[]},{headers:NO_STORE});
}

let activeAi = 0;
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({error:"Vui lòng đăng nhập"},{status:401,headers:NO_STORE});
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({error:"Dữ liệu không hợp lệ."},{status:400}); }
  if (!body || typeof body !== "object" || !["classify","manual","attachSession","renameSubject","mergeSubject","recap","mindmap"].includes(String((body as {action?:unknown}).action))) return Response.json({error:"Thao tác không hợp lệ."},{status:400});
  const action = (body as {action:"classify"|"manual"|"attachSession"|"renameSubject"|"mergeSubject"|"recap"|"mindmap"}).action;
  const input = body as Record<string, unknown>;
  const cleanSubject = (value: unknown) => typeof value === "string" ? value.trim().replace(/\s+/g, " ").slice(0, 80) : "";
  const subjectKey = (value: string) => value.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("vi");

  if (action === "manual") {
    const taskId = typeof input.taskId === "string" ? input.taskId.trim() : "";
    const subject = cleanSubject(input.subject);
    const topic = typeof input.topic === "string" ? input.topic.trim().replace(/\s+/g, " ").slice(0, 100) : "";
    if (!taskId || (input.subject !== null && input.subject !== undefined && typeof input.subject !== "string")) return Response.json({error:"Nhiệm vụ hoặc môn học không hợp lệ."},{status:400,headers:NO_STORE});
    const existing = await prisma.task.findFirst({where:{id:taskId,userId:user.id},select:{id:true}});
    if (!existing) return Response.json({error:"Không tìm thấy nhiệm vụ."},{status:404,headers:NO_STORE});
    const canonical = subject ? (await prisma.task.findFirst({where:{userId:user.id,subject:{equals:subject,mode:"insensitive"}},select:{subject:true}}))?.subject ?? subject : null;
    const task = await prisma.task.update({where:{id:taskId},data:{subject:canonical,topic:topic||null,classificationSource:"MANUAL",classificationConfidence:null}});
    return Response.json({ok:true,manualOverride:true,task},{headers:NO_STORE});
  }

  if (action === "attachSession") {
    const sessionId = typeof input.sessionId === "string" ? input.sessionId.trim() : "";
    const taskId = typeof input.taskId === "string" ? input.taskId.trim() : "";
    if (!sessionId || !taskId) return Response.json({error:"Phiên học hoặc nhiệm vụ không hợp lệ."},{status:400,headers:NO_STORE});
    const [session, task] = await Promise.all([
      prisma.focusSession.findFirst({where:{id:sessionId,userId:user.id,mode:"FOCUS",status:"COMPLETED",taskId:null},select:{id:true}}),
      prisma.task.findFirst({where:{id:taskId,userId:user.id},select:{id:true}})
    ]);
    if (!session) return Response.json({error:"Phiên không tồn tại, chưa hoàn thành hoặc đã được gắn nhiệm vụ."},{status:409,headers:NO_STORE});
    if (!task) return Response.json({error:"Không tìm thấy nhiệm vụ thuộc tài khoản này."},{status:404,headers:NO_STORE});
    const attached = await prisma.$transaction(async tx => {
      const changed = await tx.focusSession.updateMany({where:{id:sessionId,userId:user.id,taskId:null,status:"COMPLETED"},data:{taskId}});
      if (!changed.count) return false;
      await tx.task.update({where:{id:taskId},data:{completedSessions:{increment:1}}});
      return true;
    });
    if (!attached) return Response.json({error:"Phiên vừa được gắn ở nơi khác. Hãy tải lại dữ liệu."},{status:409,headers:NO_STORE});
    return Response.json({ok:true,sessionId,taskId},{headers:NO_STORE});
  }

  if (action === "renameSubject" || action === "mergeSubject") {
    const from = cleanSubject(input.from);
    const to = cleanSubject(input.to);
    if (!from || !to || subjectKey(from) === subjectKey(to)) return Response.json({error:"Tên môn nguồn và đích không hợp lệ hoặc trùng nhau."},{status:400,headers:NO_STORE});
    const result = await prisma.$transaction(async (tx) => {
      const source = await tx.task.count({where:{userId:user.id,subject:{equals:from,mode:"insensitive"}}});
      if (!source) return {updated:0,from,to};
      const target = (await tx.task.findFirst({where:{userId:user.id,subject:{equals:to,mode:"insensitive"}},select:{subject:true}}))?.subject ?? to;
      const updated = await tx.task.updateMany({where:{userId:user.id,subject:{equals:from,mode:"insensitive"}},data:{subject:target}});
      return {updated:updated.count,from,to:target,merged:action === "mergeSubject"};
    });
    return Response.json({ok:true,manualOverridePreserved:true,...result},{headers:NO_STORE});
  }

  if (activeAi >= 4) return Response.json({error:"AI đang bận, vui lòng thử lại."},{status:503});
  activeAi++;
  try {
    if (action === "classify") {
      const [tasks, knownRows] = await Promise.all([
        // Revisit AI rows too: legacy classifier versions could save an ambiguous result
        // with source=AI and a null subject, making it impossible to retry.
        prisma.task.findMany({where:{userId:user.id,classificationSource:{in:["UNCLASSIFIED","AI"]}},select:{id:true,title:true,subject:true,topic:true,category:true,createdAt:true,classificationSource:true},take:MAX_CLASSIFY_TASKS,orderBy:{createdAt:"desc"}}),
        prisma.task.findMany({where:{userId:user.id,subject:{not:null},classificationSource:"MANUAL"},select:{subject:true},distinct:["subject"],take:MAX_SUBJECTS}),
      ]);
      const knownByKey = new Map<string, string>();
      for (const row of knownRows) {
        const subject = row.subject?.trim();
        if (subject) knownByKey.set(subjectKey(subject), subject);
      }
      const knownSubjects = Array.from(knownByKey.values());
      if (!tasks.length) {
        const unclassified = await prisma.task.count({where:{userId:user.id,OR:[{subject:null},{subject:{equals:UNCLASSIFIED_LABEL,mode:"insensitive"}}]}});
        return Response.json({ok:true,updated:0,skipped:0,unclassified,results:[],knownSubjects},{headers:NO_STORE});
      }

      const results: Array<{id:string;subject:string;applied:boolean;reason:string}> =
        tasks.map(task => ({id:task.id,subject:UNCLASSIFIED_LABEL,applied:false,reason:"ambiguous"}));
      let updated = 0;
      const canonicalSubject = (candidate:string) => knownByKey.get(subjectKey(candidate)) ?? candidate;
      // Send every unclassified Sổ tu luyện row through Gemini. Deterministic aliases are
      // authoritative fallbacks, not a replacement for the Gemini analysis.
      const pendingTasks = tasks;
      const applyLocalFallback = async () => {
        for (const task of pendingTasks) {
          const resultRow = results.find(item=>item.id===task.id);
          if (resultRow?.applied) continue;
          const inferred = inferTaskClassification(task.title);
          if (!inferred) continue;
          const subject = canonicalSubject(inferred.subject);
          const saved = await prisma.task.updateMany({
            where:{id:task.id,userId:user.id,classificationSource:{in:["UNCLASSIFIED","AI"]}},
            data:{subject,topic:inferred.topic,classificationSource:"AI",classificationConfidence:0.98}
          });
          updated += saved.count;
          if (resultRow && saved.count) { resultRow.subject=subject; resultRow.applied=true; resultRow.reason="local_fallback"; }
        }
      };
      await applyLocalFallback();
      const geminiTasks = pendingTasks.filter(task => !inferTaskClassification(task.title));
      if (!process.env.GEMINI_API_KEY?.trim()) {
        const unclassified = await prisma.task.count({where:{userId:user.id,OR:[{subject:null},{subject:{equals:UNCLASSIFIED_LABEL,mode:"insensitive"}}]}});
        return Response.json({ok:true,updated,skipped:tasks.length-updated,unclassified,results,knownSubjects,warning:"Gemini chưa cấu hình; hệ thống đã phân loại các nhiệm vụ nhận diện chắc chắn bằng quy tắc nội dung."},{headers:NO_STORE});
      }
      if (geminiTasks.length) {
        const result = await callGeminiGenerateContent({
          tier:"lite",
          timeoutMs:30000,
          body:{
            systemInstruction:`Bạn là bộ phân loại nhiệm vụ học tập cho Học Phủ. Nguồn dữ liệu đúng là các nhiệm vụ người dùng lưu trong Sổ tu luyện (mỗi dòng được lưu thành một Task). Trường category chỉ cho biết ngày và buổi, không phải tên môn. Hãy đọc title của từng nhiệm vụ để suy ra môn học và chủ đề; chỉ dùng suy luận khi có bằng chứng rõ. Chỉ trả JSON {items:[{id,subject,topic}]}, đúng một item cho mỗi id. Giữ tên môn nhất quán, ưu tiên knownSubjects nếu cùng nghĩa. Các mã môn thường gặp: ĐSTT = Đại số tuyến tính; PLĐC = Pháp luật đại cương; GT = Giải tích; NMLT = Nhập môn lập trình. Ví dụ "Ôn vòng lặp C++" => môn "C++", chủ đề "Vòng lặp"; "Luyện struct (C++)" => môn "C++", chủ đề "Struct"; "Luyện con trỏ C++" => môn "C++", chủ đề "Con trỏ"; "Giải bài tích phân" => môn "Giải tích", chủ đề "Tích phân"; "Làm bài tập Git" => môn "Công cụ phát triển phần mềm", chủ đề "Git và quản lý phiên bản"; "Luyện nói tiếng Anh" => môn "Tiếng Anh", chủ đề "Luyện nói". Không gán tất cả nhiệm vụ vào một môn chung; không lấy nội dung của nhiệm vụ khác để bịa môn. Nếu không đủ bằng chứng thì subject phải là "${UNCLASSIFIED_LABEL}" và topic rỗng. Trả đủ một item cho mỗi id.`,
            contents:[{role:"user",parts:[{text:JSON.stringify({knownSubjects,tasks:geminiTasks.map(task=>({id:task.id,title:task.title,category:task.category,createdAt:task.createdAt}))})}]}],
            generationConfig:{responseMimeType:"application/json"}
          }
        });
        if (!result.ok || !result.text) {
          await applyLocalFallback();
          const unclassified = await prisma.task.count({where:{userId:user.id,OR:[{subject:null},{subject:{equals:UNCLASSIFIED_LABEL,mode:"insensitive"}}]}});
          return Response.json({ok:updated>0,updated,skipped:tasks.length-updated,unclassified,results,knownSubjects,warning:result.errorMessage??"Gemini chưa thể phân loại một số nhiệm vụ; hệ thống đã dùng quy tắc chắc chắn làm dự phòng."},{status:updated>0?200:502,headers:NO_STORE});
        }
        let parsed: unknown;
        try { parsed=cleanJson(result.text); }
        catch {
          await applyLocalFallback();
          const unclassified = await prisma.task.count({where:{userId:user.id,OR:[{subject:null},{subject:{equals:UNCLASSIFIED_LABEL,mode:"insensitive"}}]}});
          return Response.json({ok:updated>0,updated,skipped:tasks.length-updated,unclassified,results,knownSubjects,warning:"Gemini trả về dữ liệu không hợp lệ; hệ thống đã dùng quy tắc chắc chắn làm dự phòng."},{status:updated>0?200:502,headers:NO_STORE});
        }
        const items = (parsed as {items?:unknown})?.items;
        if (!Array.isArray(items)) {
          await applyLocalFallback();
          const unclassified = await prisma.task.count({where:{userId:user.id,OR:[{subject:null},{subject:{equals:UNCLASSIFIED_LABEL,mode:"insensitive"}}]}});
          return Response.json({ok:updated>0,updated,skipped:tasks.length-updated,unclassified,results,knownSubjects,warning:"Gemini trả về dữ liệu không hợp lệ; hệ thống đã dùng quy tắc chắc chắn làm dự phòng."},{status:updated>0?200:502,headers:NO_STORE});
        }
        for (const item of items) {
          if (!item || typeof item!=="object") continue;
          const row=item as {id?:unknown;subject?:unknown;topic?:unknown};
          const task = geminiTasks.find(candidate=>candidate.id===row.id);
          if (!task || typeof row.id!=="string") continue;
          const aiSubject = typeof row.subject==="string" ? cleanSubject(row.subject) : "";
          const aiIsUnclassified = !aiSubject || normalizeStudyText(aiSubject)===normalizeStudyText(UNCLASSIFIED_LABEL);
          const inferred = inferTaskClassification(task.title);
          const chosenSubject = inferred?.subject ?? (aiIsUnclassified ? "" : aiSubject);
          if (!chosenSubject || normalizeStudyText(chosenSubject)===normalizeStudyText(UNCLASSIFIED_LABEL)) continue;
          const subject = canonicalSubject(chosenSubject);
          const aiTopic = typeof row.topic==="string" ? row.topic.trim().replace(/\s+/g," ").slice(0,100) : "";
          const topic = inferred?.topic || aiTopic;
          const saved=await prisma.task.updateMany({
            where:{id:row.id,userId:user.id,classificationSource:{in:["UNCLASSIFIED","AI"]}},
            data:{subject,topic:topic||null,classificationSource:"AI",classificationConfidence:inferred?0.98:0.9}
          });
          updated+=saved.count;
          const resultRow=results.find(item=>item.id===row.id);
          if (resultRow && saved.count) { resultRow.subject=subject; resultRow.applied=true; resultRow.reason=inferred?"recognized_course_alias":"gemini_classified"; }
        }
      }
      const unclassified=await prisma.task.count({where:{userId:user.id,OR:[{subject:null},{subject:{equals:UNCLASSIFIED_LABEL,mode:"insensitive"}}]}});
      return Response.json({ok:true,updated,skipped:tasks.length-updated,unclassified,results,knownSubjects},{headers:NO_STORE});
    }
    const periodParam=(body as {period?:unknown}).period;
    const period:Period=["all","week","month","year"].includes(String(periodParam))?periodParam as Period:"week";
    const now=new Date(); const start=periodStart(period,now);
    const [tasks,sessions]=await Promise.all([
      prisma.task.findMany({where:{userId:user.id,OR:[{status:"DONE",completedAt:{gte:start,lte:now}},{status:"TODO"}]},select:{id:true,title:true,subject:true,topic:true,status:true,completedAt:true},take:1000}),
      prisma.focusSession.findMany({where:{userId:user.id,mode:"FOCUS",status:"COMPLETED",endedAt:{gte:start,lte:now}},select:{id:true,taskId:true,plannedMinutes:true,subjectCode:true,companionCode:true,startedAt:true,endedAt:true,task:{select:{id:true,title:true,subject:true,topic:true,userId:true}}},take:2000})
    ]);
    const summary=buildStudyFacts(tasks,enrichSessionSubjects(sessions,parsePreferences(user.preferences),user.id),period,now);
    const prompt=action==="recap"?`Trả JSON {recap:"..."}. Tạo bản tổng kết học tập ${period} bằng tiếng Việt. Chỉ nêu số liệu đã có trong JSON. Không suy ra số liệu mới. Ghi nhận tiến bộ và nội dung cần tiếp tục. Dữ liệu: ${JSON.stringify(summary)}`:`Tạo mindmap JSON {nodes:[{name,completed,children:[...]}]} theo môn và chủ đề trong dữ liệu. Chỉ dùng môn/chủ đề hiện có. completed true chỉ cho chủ đề có nhiệm vụ hoàn thành. Không thêm môn hay chủ đề suy đoán. Dữ liệu: ${JSON.stringify(summary)}`;
    const result=await callGeminiGenerateContent({tier:"lite",timeoutMs:20000,body:{systemInstruction:"Bạn diễn giải dữ liệu học tập có thật. Không bịa con số, nhiệm vụ, môn học hay chủ đề. Phần recap không được nêu chữ số, số lượng, giờ, phút hoặc tỷ lệ; backend hiển thị các chỉ số xác thực riêng.",contents:[{role:"user",parts:[{text:prompt}]}],generationConfig:{responseMimeType:"application/json"}}});
    if (!result.ok || !result.text) return Response.json({error:result.errorMessage??"Gemini chưa thể tạo kết quả."},{status:502});
    let parsed:unknown; try {parsed=cleanJson(result.text);} catch {return Response.json({error:"Gemini trả về dữ liệu không hợp lệ."},{status:502});}
    if (action==="recap") {
      const recap=typeof (parsed as {recap?:unknown})?.recap==="string"?(parsed as {recap:string}).recap:result.text;
      if (!recap.trim()||recap.length>12000) return Response.json({error:"Gemini trả về recap không hợp lệ."},{status:502});
      return Response.json({recap,summary},{headers:NO_STORE});
    }
    const nodes=(parsed as {nodes?:unknown})?.nodes;
    if (!validMindmap(nodes)) return Response.json({error:"Gemini trả về mindmap không hợp lệ."},{status:502});
    return Response.json({nodes,summary},{headers:NO_STORE});
  } catch (error) {
    console.error("Study AI request failed:",error instanceof Error?error.message:"unknown");
    return Response.json({error:"Không thể xử lý yêu cầu học tập lúc này."},{status:500});
  } finally { activeAi--; }
}
