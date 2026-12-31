import {getCurrentUser} from "@/lib/auth";
import {prisma} from "@/lib/prisma";
import {getVietnamDateKey} from "@/lib/realms";

export async function GET(req:Request){
  const user=await getCurrentUser();
  if(!user) return new Response(null,{status:401});
  const day=new URL(req.url).searchParams.get("day")||"";
  const start=new Date(day+"T00:00:00+07:00");
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(+start)||getVietnamDateKey(start)!==day||day>getVietnamDateKey()) return new Response(null,{status:400});
  const end=new Date(+start+86400000);
  const userId=user.id;
  const [sessions,tasks]=await prisma.$transaction([
    prisma.focusSession.findMany({where:{userId,mode:"FOCUS",status:"COMPLETED",endedAt:{gte:start,lt:end}},
      select:{endedAt:true,startedAt:true,taskId:true,task:{select:{title:true,userId:true}}}}),
    prisma.task.findMany({where:{userId,createdAt:{lt:end},OR:[{status:"TODO"},{completedAt:{gte:start}}]},
      select:{title:true,createdAt:true,completedAt:true},orderBy:{createdAt:"asc"}})
  ]);
  const rows:{part:number,time:string,title:string,kind:string,minutes:number}[]=[];
  function add(date:Date,title:string,kind:string,minutes=0){
    const time=new Date(+date+7*3600000).toISOString().slice(11,16);
    rows.push({part:time<"12:00"?0:time<"18:00"?1:2,time,title,kind,minutes});
  }
  for(const s of sessions) if(s.endedAt) add(s.endedAt,s.task?.userId===userId?s.task.title:"Phiên không gắn nhiệm vụ","Xong phiên",Math.max(0,Math.floor((+s.endedAt-+s.startedAt)/60000)));
  for(const t of tasks){
    if(t.completedAt && t.completedAt<end) add(t.completedAt,t.title,"Xong việc");
    else rows.push({part:2,time:getVietnamDateKey(t.createdAt),title:t.title,kind:"Chưa xong",minutes:0});
  }
  rows.sort((a,b)=>a.part-b.part||a.time.localeCompare(b.time));
  return Response.json(rows,{headers:{"Cache-Control":"private, no-store"}});
}
