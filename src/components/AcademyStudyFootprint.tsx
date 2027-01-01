"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Calendar, CheckCircle2, Clock3, Flame, Footprints, Layers3, Sparkles } from "lucide-react";
import type { UserProfile } from "@/lib/types";

type StudyRow = { id:string; date:string; time:string; part:string; minutes:number; taskId:string|null; taskTitle:string; subject:string|null; topic:string|null };
type TaskRow = { id:string; title:string; subject:string|null; topic:string|null; status:string; completedAt:string|null; category?:string; createdAt?:string; classificationSource?:string; classificationConfidence?:number|null };
type Summary = { period:string; completedTaskCount:number; sessionCount:number; totalMinutes:number; subjects:Array<{subject:string;minutes:number;completedTasks:number;topics:string[];tasks:Array<{id:string;title:string;completedAt:string|null}>}>; completedTasks:Array<{id:string;title:string;subject:string|null;topic:string|null;completedAt:string|null}>; unfinishedTasks:Array<{title:string;subject:string|null;topic:string|null}> };
type MindNode = { name:string; completed:boolean; children:MindNode[] };
type PlannerNotebookRow = { id:string; date:string; startTime:string; endTime:string; durationMinutes:number; courseCode:string; courseName:string; goal:string; focusType:string; savedAt:string };
type StudySessionGroup = { subject:string; minutes:number; rows:StudyRow[] };
const UNCLASSIFIED_SUBJECT = "CHƯA PHÂN MÔN";
function displaySubject(value:string|null|undefined){
  const clean=value?.trim().replace(/\s+/g," ");
  return !clean || clean.toLocaleLowerCase("vi")===UNCLASSIFIED_SUBJECT.toLocaleLowerCase("vi") || clean.toLocaleLowerCase("en")==="unclassified"
    ? UNCLASSIFIED_SUBJECT : clean;
}
const PERIODS = [{id:"all",label:"Tổng quan"},{id:"week",label:"Tuần"},{id:"month",label:"Tháng"},{id:"year",label:"Năm"}];
const fmt = (minutes:number) => `${Math.floor(minutes/60)} giờ ${minutes%60} phút`;

export function AcademyStudyFootprint({ user }: { user?: UserProfile }) {
  const [rows,setRows]=useState<StudyRow[]>([]); const [tasks,setTasks]=useState<TaskRow[]>([]); const [summary,setSummary]=useState<Summary|null>(null); const [plannerRows,setPlannerRows]=useState<PlannerNotebookRow[]>([]);
  const [loading,setLoading]=useState(true); const [failed,setFailed]=useState(false); const [period,setPeriod]=useState("all"); const autoRepairStarted=useRef(false); const [day,setDay]=useState(""); const [part,setPart]=useState(""); const [subjectFilter,setSubjectFilter]=useState(""); const [allTasks,setAllTasks]=useState<TaskRow[]>([]);
  const [busy,setBusy]=useState(""); const [attachingSession,setAttachingSession]=useState(""); const [message,setMessage]=useState(""); const [error,setError]=useState(""); const [recap,setRecap]=useState(""); const [mindmap,setMindmap]=useState<MindNode[]>([]);
  const load=useCallback(async(signal?:AbortSignal)=>{ setLoading(true); try { const response=await fetch(`/api/study?period=${period}`,{signal,cache:"no-store"}); if(!response.ok)throw new Error("Không tải được lịch sử học tập."); const data=await response.json(); setRows(Array.isArray(data.rows)?data.rows:[]); setTasks(Array.isArray(data.completedTasks)?data.completedTasks:[]); setAllTasks(Array.isArray(data.tasks)?data.tasks:[]); setSummary(data.summary??null); setPlannerRows(Array.isArray(data.plannerRows)?data.plannerRows:[]); setFailed(false); } catch { if(!signal?.aborted)setFailed(true); } finally {if(!signal?.aborted)setLoading(false);} },[period]);
  useEffect(()=>{const controller=new AbortController(); void load(controller.signal); return()=>controller.abort();},[load]);
  const classifiedTasks=useMemo(()=>tasks.map(task=>({...task,...allTasks.find(item=>item.id===task.id)})),[tasks,allTasks]);
  const grouped=useMemo(()=>{
    const map=new Map<string,{subject:string;minutes:number;tasks:TaskRow[];topics:Set<string>}>();
    const add=(subjectValue:string|null|undefined,minutes:number,task?:TaskRow,topic?:string|null)=>{
      const subject=displaySubject(subjectValue);
      const key=subject.normalize("NFKC").toLocaleLowerCase("vi");
      const group=map.get(key)??{subject,minutes:0,tasks:[],topics:new Set<string>()};
      group.minutes+=minutes;
      if(task)group.tasks.push(task);
      if(topic?.trim())group.topics.add(topic.trim());
      map.set(key,group);
    };
    for(const task of classifiedTasks)add(task.subject,0,task,task.topic);
    for(const row of rows)add(row.subject,row.minutes,undefined,row.topic);
    return [...map.values()].sort((a,b)=>b.minutes-a.minutes||a.subject.localeCompare(b.subject,"vi"));
  },[classifiedTasks,rows]);
  const visibleRows=useMemo<StudySessionGroup[]>(()=>{
    const groups=new Map<string,StudySessionGroup>();
    for(const row of rows){
      if(day&&row.date!==day)continue;
      if(part&&row.part!==part)continue;
      const subject=displaySubject(row.subject);
      if(subjectFilter&&subject!==displaySubject(subjectFilter))continue;
      const key=subject.normalize("NFKC").toLocaleLowerCase("vi");
      const group=groups.get(key)??{subject,minutes:0,rows:[]};
      group.minutes+=row.minutes;
      group.rows.push(row);
      groups.set(key,group);
    }
    return [...groups.values()].sort((a,b)=>b.minutes-a.minutes||a.subject.localeCompare(b.subject,"vi"));
  },[rows,day,part,subjectFilter]);
  async function runAi(action:"classify"|"recap"|"mindmap") {setBusy(action);setError("");setMessage("");try{const response=await fetch("/api/study",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,period}),cache:"no-store"});const data=await response.json();if(!response.ok)throw new Error(data.error||"Không thể hoàn thành yêu cầu.");if(action==="classify"){setMessage(`Đã phân loại ${data.updated} nhiệm vụ; còn ${data.unclassified} nhiệm vụ chưa phân môn.${data.warning?` ${data.warning}`:""}`);await load();}else if(action==="recap")setRecap(data.recap);else setMindmap(data.nodes);}catch(e){setError(e instanceof Error?e.message:"Không thể hoàn thành yêu cầu.");}finally{setBusy("");}}
  // Repair legacy AI-null classifications once when Học Phủ opens; manual choices stay untouched.
  useEffect(()=>{
    if(loading||failed||busy||autoRepairStarted.current)return;
    const hasLegacyAiOrUnclassified=allTasks.some(task=>
      task.classificationSource==="UNCLASSIFIED" || task.classificationSource==="AI"
    );
    if(hasLegacyAiOrUnclassified){
      autoRepairStarted.current=true;
      void runAi("classify");
    }
  },[loading,failed,busy,allTasks,period]);
  async function saveClassification(task:TaskRow,subject:string,topic:string){if(subject==="__new"){const next=window.prompt("Tên môn học mới");if(!next?.trim())return;subject=next.trim();}setError("");try{const response=await fetch(`/api/tasks/${task.id}`,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({classification:{subject,topic}})});const data=await response.json();if(!response.ok)throw new Error(data.error||"Không lưu được phân loại.");setAllTasks(current=>current.map(item=>item.id===task.id?{...item,...data.task}:item));setTasks(current=>current.map(item=>item.id===task.id?{...item,...data.task}:item));setMessage("Đã lưu phân loại thủ công.");}catch(e){setError(e instanceof Error?e.message:"Không lưu được phân loại.");}}
  async function attachSession(row:StudyRow,taskId:string){if(!taskId||attachingSession)return;setAttachingSession(row.id);setError("");setMessage("");try{const response=await fetch("/api/study",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"attachSession",sessionId:row.id,taskId}),cache:"no-store"});const data=await response.json();if(!response.ok)throw new Error(data.error||"Không thể gắn phiên với nhiệm vụ.");setMessage("Đã gắn phiên với nhiệm vụ trong Sổ tu luyện. Thời gian sẽ được tính vào môn học sau khi tải lại.");await load();}catch(e){setError(e instanceof Error?e.message:"Không thể gắn phiên với nhiệm vụ.");}finally{setAttachingSession("");}}
  const availableSubjects=useMemo(()=>[...new Set([
    ...allTasks.map(t=>t.subject?.trim()),
    ...rows.map(row=>displaySubject(row.subject))
  ].filter((v):v is string=>Boolean(v)))].sort((a,b)=>a.localeCompare(b,"vi")),[allTasks,rows]);
  const totalMinutes=rows.reduce((sum,row)=>sum+row.minutes,0);
  return <section className="academy-footprint">
    <div className="academy-footprint-head"><div><span className="academy-footprint-eyebrow"><Footprints size={13}/> HÀNH TRÌNH HỌC TẬP</span><h3>Dấu chân tu luyện</h3><p>Lịch sử nhiệm vụ hoàn thành và thời gian từ phiên tập trung thực tế.</p></div><div className="academy-footprint-summary">
      {user&&<><div className="academy-footprint-total"><strong>{user.streakDays}</strong><span><Flame size={12}/> ngày streak</span><small>Chuỗi học hiện tại</small></div><div className="academy-footprint-total"><strong className="academy-footprint-realm">{user.realm.fullName}</strong><span><Sparkles size={12}/> Tu vi hiện tại</span><small>{user.currentExp.toLocaleString("vi-VN")} Linh Khí</small></div></>}
      <div className="academy-footprint-total"><strong>{summary?.completedTaskCount??0}</strong><span>nhiệm vụ hoàn thành</span><small>{fmt(totalMinutes)} luyện tập · {summary?.sessionCount??0} phiên</small></div>
    </div></div>
    <div className="academy-footprint-controls"><div className="academy-period-switch" aria-label="Khoảng thống kê">{PERIODS.map(item=><button key={item.id} type="button" aria-pressed={period===item.id} onClick={()=>setPeriod(item.id)}>{item.label}</button>)}</div><div className="academy-footprint-actions"><button type="button" disabled={!!busy} onClick={()=>void runAi("classify")}>{busy==="classify"?"Đang phân loại…":"Phân loại nhiệm vụ"}</button><button type="button" disabled={!!busy} onClick={()=>void runAi("recap")}>{busy==="recap"?"Đang tổng kết…":"Gemini recap"}</button><button type="button" disabled={!!busy} onClick={()=>void runAi("mindmap")}>{busy==="mindmap"?"Đang tạo…":"Mindmap"}</button></div></div>
    {error&&<p className="academy-footprint-alert is-error" role="alert">{error}</p>}{message&&<p className="academy-footprint-alert" role="status">{message}</p>}
    <div className="academy-achievements"><div className="academy-achievements-title"><Layers3 size={15}/> THÀNH TỰU TU LUYỆN</div>{loading?<p className="academy-footprint-empty">Đang tổng hợp dữ liệu thật…</p>:failed?<p className="academy-footprint-empty">Chưa tải được thống kê. Hãy thử tải lại.</p>:grouped.length===0?<p className="academy-footprint-empty">Chưa có nhiệm vụ hoàn thành trong giai đoạn này.</p>:<div className="academy-footprint-list">{grouped.map(group=><article className={group.subject==="CHƯA PHÂN MÔN"?"academy-footprint-row is-other":"academy-footprint-row"} key={group.subject}><span className="academy-footprint-icon"><CheckCircle2 size={16}/></span><div className="academy-footprint-copy"><strong>{group.subject}</strong><small>{group.tasks.length} nhiệm vụ hoàn thành · {[...group.topics].join(", ")||"Chưa có chủ đề"}</small><div className="academy-classified-tasks">{group.tasks.map(task=><div className="academy-classified-task" key={task.id}><span title={task.title}>{task.title}</span><select aria-label={`Môn học của ${task.title}`} value={task.subject??""} onChange={event=>void saveClassification(task,event.target.value,task.topic??"")}><option value="">Chưa phân môn</option>{availableSubjects.map(subject=><option key={subject} value={subject}>{subject}</option>)}<option value="__new">+ Môn mới…</option></select><input aria-label={`Chủ đề của ${task.title}`} defaultValue={task.topic??""} placeholder="Chủ đề" onBlur={event=>{if(event.target.value!==(task.topic??""))void saveClassification(task,task.subject??"",event.target.value);}} onKeyDown={event=>{if(event.key==="Enter")event.currentTarget.blur();}} /></div>)}</div></div><div className="academy-footprint-metrics"><b>{fmt(group.minutes)}</b><small><Clock3 size={12}/>{group.tasks.length} nhiệm vụ</small></div></article>)}</div>}</div>
    {allTasks.some(task=>task.status!=="DONE")&&<div className="academy-footprint-history"><div className="academy-achievements-title"><Layers3 size={15}/> PHÂN MÔN NHIỆM VỤ ĐANG HỌC</div><div className="academy-classified-tasks">{allTasks.filter(task=>task.status!=="DONE").map(task=><div className="academy-classified-task" key={task.id}><span title={task.title}>{task.title}</span><select aria-label={`Môn học của ${task.title}`} value={task.subject??""} onChange={event=>void saveClassification(task,event.target.value,task.topic??"")}><option value="">Chưa phân môn</option>{availableSubjects.map(subject=><option key={subject} value={subject}>{subject}</option>)}<option value="__new">+ Môn mới…</option></select><input aria-label={`Chủ đề của ${task.title}`} defaultValue={task.topic??""} placeholder="Chủ đề" onBlur={event=>{if(event.target.value!==(task.topic??""))void saveClassification(task,task.subject??"",event.target.value);}} onKeyDown={event=>{if(event.key==="Enter")event.currentTarget.blur();}} /></div>)}</div></div>}
    {summary&&<div className="academy-footprint-ai-grid">{recap&&<article><strong>Recap {period}</strong><p>{recap}</p></article>}{mindmap.length>0&&<article><strong>Mindmap học tập</strong><ul className="academy-mindmap">{mindmap.map(node=><MindNodeView node={node} key={node.name}/>)}</ul></article>}</div>}
    <div className="academy-footprint-history"><div className="academy-achievements-title"><Calendar size={15}/> DẤU CHÂN THEO NGÀY</div><div className="academy-history-filters"><label>Ngày hoàn thành <input type="date" value={day} onChange={event=>setDay(event.target.value)}/></label><label>Môn học <select value={subjectFilter} onChange={event=>setSubjectFilter(event.target.value)}><option value="">Tất cả môn</option>{availableSubjects.map(name=><option key={name} value={name}>{name}</option>)}<option value="CHƯA PHÂN MÔN">Chưa phân môn</option></select></label><label>Buổi học <select value={part} onChange={event=>setPart(event.target.value)}><option value="">Tất cả buổi</option><option>Buổi sáng</option><option>Buổi chiều</option><option>Buổi tối</option></select></label></div>{visibleRows.length===0?<p className="academy-footprint-empty">Không có phiên hoàn thành trong bộ lọc đã chọn.</p>:<div className="academy-footprint-list">{visibleRows.map(group=><article className={group.subject===UNCLASSIFIED_SUBJECT?"academy-footprint-row is-other":"academy-footprint-row"} key={group.subject}><span className="academy-footprint-icon"><Clock3 size={16}/></span><div className="academy-footprint-copy"><strong>{group.subject}</strong><small>{group.rows.length} phiên tập trung</small><details className="academy-study-session-details"><summary>Xem chi tiết các phiên</summary>{group.rows.map(row=><div className="academy-classified-task" key={row.id}><span title={row.taskTitle}>{row.time} · {row.taskTitle}</span>{!row.taskId&&<select aria-label={"Gắn phiên "+row.time+" với nhiệm vụ"} value="" disabled={attachingSession===row.id||allTasks.length===0} onChange={event=>void attachSession(row,event.target.value)}><option value="">{attachingSession===row.id?"Đang gắn…":"Gắn với nhiệm vụ…"}</option>{allTasks.map(task=><option key={task.id} value={task.id}>{task.title}{task.category?" · "+task.category:""}</option>)}</select>}</div>)}</details></div><div className="academy-footprint-metrics"><b>{fmt(group.minutes)}</b><small>tổng thời gian</small></div></article>)}</div>}</div>
    {plannerRows.length>0&&<div className="academy-footprint-notebook"><div className="academy-achievements-title"><Sparkles size={15}/> SỔ TAY KẾ HOẠCH HỌC TẬP ĐÃ LƯU</div><p className="academy-footprint-empty">Kế hoạch đã lưu riêng, không được tính là nhiệm vụ hoàn thành.</p><div className="academy-footprint-list">{plannerRows.map(item=><article className="academy-footprint-row" key={item.id}><span className="academy-footprint-icon"><Calendar size={16}/></span><div className="academy-footprint-copy"><strong>{item.courseCode} · {item.courseName}</strong><small>{item.date} · {item.startTime}–{item.endTime} · {item.durationMinutes} phút</small><p>{item.goal||"Chưa có mục tiêu cụ thể"}</p></div></article>)}</div></div>}
  </section>;
}
function MindNodeView({node}:{node:MindNode}){return <li className={node.completed?"is-complete":"is-pending"}><span>{node.completed?"✓":"◇"} {node.name}</span>{node.children.length>0&&<ul>{node.children.map(child=><MindNodeView key={child.name} node={child}/>)}</ul>}</li>;}
