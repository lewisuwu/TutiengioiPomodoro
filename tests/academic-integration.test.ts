import test from "node:test";
import assert from "node:assert/strict";
import {utils, write} from "@e965/xlsx";
import {readTranscriptFile, parseTranscriptResponse} from "../src/lib/transcriptParser";
import {applySafeMergeImport} from "../src/lib/uitGpaEngine";
import {generateDeterministicStudyPlan, validateStudySchedule} from "../src/lib/studyPlannerEngine";
import {buildSmartMatchPlan, mergeExamDeadlines} from "../src/lib/smartCalendarMatcher";
const matrix = [["Mã môn","Tên môn","TC","GK","CK","Học kỳ"],
  ["MA003","Đại số","3","10","-","1/2026-2027"],
  ["MA006","Giải tích","4","10","","HK1 2026-2027"],
  ["SS006","Luật","2","6.5","0","Học kỳ 1/2026–2027"]];
for (const ext of ["xlsx","xls","csv","txt"] as const) {
  test("MERGE-1 "+ext+" capture, commit, repeat",()=>{
    const book=utils.book_new();
    utils.book_append_sheet(book,utils.aoa_to_sheet(matrix),"Data");
    const bytes=ext==="txt" ? Buffer.from(matrix.map(r=>r.join("\t")).join("\n")) :
      write(book,{type:"buffer",bookType:ext});
    const parsed=readTranscriptFile("table."+ext,"",bytes);
    assert.ok("rows" in parsed);
    assert.deepEqual(parsed.rows.map(r=>[r.gk,r.ck]),[[10,null],[10,null],[6.5,0]]);
    const first=applySafeMergeImport({existingCourses:[],incomingRows:parsed.rows});
    assert.deepEqual(first.nextCourses.map(c=>c.scores.gk),[10,10,6.5]);
    const second=applySafeMergeImport({existingCourses:first.nextCourses,incomingRows:parsed.rows});
    assert.deepEqual(second.nextCourses,first.nextCourses);
    assert.equal(second.nextCourses[2].scores.ck,0);
  });
}
test("MERGE-2 malformed and out of range data",()=>{
  assert.throws(()=>readTranscriptFile("bad.png","image/png",Buffer.from("broken image data")));
  assert.throws(()=>parseTranscriptResponse('{"courses":[{"courseCode":"M","gk":11}]}',["x"]));
  assert.throws(()=>parseTranscriptResponse('{"courses":[{"name":"X","gk":false}]}',["x"]));
});
test("CAL-1 no list, no readable class, exact class, standalone event, repeat",()=>{
  const scheduleRows=[{name:"Lễ",date:"2026-12-15"},...["IT001.R11","IT001.R11.2"].map(classCode=>({
    classCode,courseCode:"IT001",name:"Thi",date:"2026-12-16"}))];
  for(const enrolledCourses of [[],[{courseCode:"IT001"}],[{classCode:"IT001.R11"}]]) {
    const plan=buildSmartMatchPlan({scheduleRows,enrolledCourses,source:"import"});
    assert.deepEqual(plan.readyItems.map(r=>r.classCode),enrolledCourses[0] && "classCode" in enrolledCourses[0]?[undefined,"IT001.R11"]:[undefined]);
    const manual={id:"manual",name:"Lễ",date:"2026-12-15",source:"manual" as const,done:true};
    const first=mergeExamDeadlines({existing:[manual],incoming:plan.readyItems});
    const second=mergeExamDeadlines({existing:first.merged,incoming:plan.readyItems});
    assert.deepEqual(second.merged.find(i=>i.id==="manual"),manual);
    assert.equal(second.createdCount,0);
  }
});
test("PLAN-1 class, deadline, rest day, daily limit, exact break, VN today",()=>{
  const params={todayVn:"2026-12-15",nowMinutes:18*60+20,freeHoursPerDay:2,mode:"sprint" as const,
    sessionMinutes:25,breakMinutes:10,maxSessions:2,windowStart:"18:00",windowEnd:"20:00",restDays:[4],
    preferredWindows:[],sleepStart:"23:00",sleepEnd:"06:00",
    blockedSlots:[{id:"a",kind:"class" as const,locked:true,label:"Lớp",dayOfWeek:2,startTime:"18:00",endTime:"18:30"}],
    examDeadlines:[{id:"e",name:"thi",date:"2026-12-16",done:false}],
    courses:[{id:"one",courseCode:"TEST",name:"Test",semester:"HK1",credits:3,status:"pending" as const,
      locked:false,assessmentDeadline:"2026-12-18",scores:{qt:null,gk:null,th:null,da:null,ck:null},
      weights:{qt:0,gk:0,th:0,da:0,ck:0}}]};
  const {sessions}=generateDeterministicStudyPlan(params);
  assert.deepEqual(sessions.map(s=>[s.date,s.startTime,s.endTime]),[["2026-12-15","18:30","18:55"],["2026-12-15","19:05","19:30"]]);
  assert.ok(validateStudySchedule({...params,sessions}).valid);
  assert.equal(validateStudySchedule({...params,sessions:[...sessions,sessions[0]]}).valid,false);
});

import {runRegulationSyncCheck,createInitialKnowledgeSyncState} from "../src/lib/uit/regulation-sync";
test("SYNC-1 bytes change without validators and no automatic activation",async()=>{
  const url="https://daa.uit.edu.vn/";
  let content="abc";
  const options={targetUrls:[url,"http://localhost/"],force:true,
    fetchImpl:async (target:Parameters<typeof fetch>[0], init?:RequestInit)=>{
      assert.equal(init?.redirect,"error");
      assert.equal(target,url);
      return new Response(init?.method==="GET"?content:null);
    }};
  const initial=await runRegulationSyncCheck({...options,state:createInitialKnowledgeSyncState()});
  content="abd";
  const updated=await runRegulationSyncCheck({...options,state:initial.nextState});
  assert.deepEqual(updated.changedUrls,[url]);
  assert.equal(updated.nextState.activeVersion,initial.nextState.activeVersion);
  assert.equal(updated.nextState.pendingReview.at(-1)?.sourceUrl,url);
});
