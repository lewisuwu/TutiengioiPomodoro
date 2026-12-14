import test from "node:test";
import assert from "node:assert/strict";
import {
  computeCreditDashboard, computeFullGpaReport, optimizeGpaTarget, evaluateCourse,
  computeMissingComponentTargets, convertUitScore10, verifyAiProposedPlan,
  type UitCourseRecord,
} from "../src/lib/uitGpaEngine";
import {buildMultiCourseStrategyReport} from "../src/lib/multiCoursePriorityEngine";

function row(id: string, credits: number, extra: Partial<UitCourseRecord> = {}): UitCourseRecord {
  return {id, courseCode:id, semester:"HK1 2026-2027", name:id, credits, status:"pending",
    locked:false, scores:{qt:null,gk:null,th:null,da:null,ck:null},
    weights:{qt:0,gk:0,th:0,da:0,ck:0}, ...extra};
}

test("V3-M1 • nine listed rows and section-preserving scope", () => {
  const courses = [row("CS005",1),row("lab",1,{courseCode:"IT001",classCode:"IT001.R11.CTTA.2"}),
    row("lecture",3,{courseCode:"IT001",classCode:"IT001.R11.CTTA"}),row("SS003",2),
    row("SS006",2),row("MA003",3),row("MA006",4),row("IEL04",6,{specialGrade:"M"}),
    row("IEL05",6,{courseExempt:true})];
  assert.equal(courses.length,9);
  assert.equal(computeCreditDashboard(courses).accumulated,0);
  const approved = courses.map(c=>c.credits===6?{...c,recognitionEvidence:"fixture",recognitionConfirmed:true,recognizedCredits:6}:c);
  assert.deepEqual(computeCreditDashboard(approved),{listed:28, registered:16,passed:0,recognized:12,accumulated:12,
    predicted:12,inProgress:16,failed:0,exempt:12,eligible:16,graded:0});
  const report = computeFullGpaReport(approved);
  assert.equal(report.projectedDtbc.totalEligibleCreditsInScope,16);
  for(const plan of optimizeGpaTarget({courses:approved,targetGpa4:3.8}).plans){
    assert.equal(plan.proposals.length,7);
    assert.equal(plan.creditsPassed,16);
    assert.equal(plan.achievedRawGpa4,plan.proposals.reduce((sum,p)=>sum+p.credits*(Math.floor(p.targetScore10)-1)/2,0)/16);
  }
  assert.equal(verifyAiProposedPlan({courses,proposed:[{courseCode:"IT001",targetScore10:9}]}).validProposals.length,0);
});

test("V3-M2 • four arithmetic scenarios and raw boundary",()=>{
  const courses=[4,2,2,4,1,3].map((cr,i)=>row(String(i),cr,{manualFinal10:i===0||i===4?9:8,locked:true}));
  const scenarios:[number[],number][]=[[[],3.65625],[[1,5],3.8125],[[1,2,5],3.875],[[1,3],3.84375]];
  for(const [upgrades,raw] of scenarios){
    const simulated=courses.map((c,i)=>upgrades.includes(i)?{...c,manualFinal10:9}:c);
    assert.equal(computeFullGpaReport(simulated).projectedDtbc.rawGpa4,raw);
  }
  assert.equal(optimizeGpaTarget({courses,targetGpa4:3.66}).feasible,false);
  assert.equal(optimizeGpaTarget({courses,targetGpa4:3.66,matchMode:"display"}).feasible,true);
});

test("V3-M3 • partial, zero, assessment ceiling and valid equal-score increments",()=>{
  const c=row("GK",4,{weights:{qt:20,gk:20,th:20,da:0,ck:40},scores:{qt:10,gk:10,th:null,da:null,ck:null}});
  const s=computeMissingComponentTargets(c,9,{strictRaw:true});
  assert.equal(s.knownContribution,4);
  assert.equal(s.missingWeightRatio,.6);
  assert.equal(s.requiredMissingAvgRaw,5/.6);
  assert.equal(Math.ceil(s.requiredMissingAvgRaw!*100),834);
  assert.equal(40000+833*60,89980);
  assert.equal(40000+900*20+800*40,90000);
  assert.ok(4+s.missingComponents[0].neededScore!*.2+s.missingComponents[1].neededScore!*.4>=9);
  const zero={...c,manualFinal10:9,scores:{...c.scores,gk:0}};
  assert.equal(evaluateCourse(zero).maxReachable10,8);
  assert.equal(optimizeGpaTarget({courses:[zero],targetGpa4:4}).feasible,false);
  for(const ck of [39,41,0])assert.equal(evaluateCourse({...c,weights:{...c.weights,ck}}).hasValidWeights,false);
  for(const value of [NaN,Infinity,11,-1])assert.equal(evaluateCourse({...c,manualFinal10:value}).score10,null);
});

test("V3-M4 • undefined GPA, locked unknowns and infeasible passing",()=>{
  for(const courses of [[],[row("Z",0)],[row("X",4,{specialGrade:"M"})],[row("L",2,{locked:true})]]){
    const result=optimizeGpaTarget({courses,targetGpa4:3.8});
    assert.equal(result.feasibility,"INSUFFICIENT_DATA");
    assert.equal(result.gapToTarget,null);
    assert.equal(result.plans.length,0);
  }
  const partial=row("A",3,{status:"official",scores:{qt:0,th:null,da:null,gk:null,ck:null},weights:{qt:80,ck:20,gk:0,th:0,da:0}});
  assert.equal(optimizeGpaTarget({courses:[partial],targetGpa4:1}).feasibility,"INFEASIBLE");
  const unknown=optimizeGpaTarget({courses:[row("A",3)],targetGpa4:4});
  assert.equal(unknown.theoretical,true);
  assert.equal(unknown.gapToTarget,null);
  assert.equal(unknown.plans.filter(plan=>!plan.duplicateOf).length,1);
});

test("V3-M5 • partial recognition, replacement, retake, exam exemption, scope",()=>{
  const old=row("old",4,{courseCode:"M",classCode:"M.1",manualFinal10:4,status:"official"});
  const approved=row("new",4,{courseCode:"N",equivalentCourseCode:"M",recognitionEvidence:"fixture",recognitionConfirmed:true,recognizedCredits:2,courseExempt:true});
  const pass=row("pass",4,{courseCode:"M",classCode:"M.2",semester:"HK2 2026-2027",manualFinal10:8,status:"official",examExempt:true});
  assert.equal(computeCreditDashboard([old,approved]).accumulated,2);
  const courses=[old,approved,pass];
  assert.equal(computeCreditDashboard(courses).accumulated,4);
  assert.equal(computeCreditDashboard(courses).eligible,4);
  assert.equal(computeCreditDashboard(courses,old.semester).failed,2);
  const strategy=buildMultiCourseStrategyReport({courses,targetGpa4:3.8,scope:old.semester});
  assert.equal(strategy.strategies.safe.projectedRawGpa4,1.5);
  assert.equal(strategy.strategies.safe.items.length,2);
  assert.equal(computeFullGpaReport(courses).officialDtbctl.rawGpa4,3.5);
});

test("V3-M6 • exhaustive independent feasibility oracle, locked points and monotonicity",()=>{
  const points=[2,2.5,3,3.5,4];
  for(const cap of [6,8,10]){
    const courses=[row("F",2,{manualFinal10:8,locked:true,status:"official"}),row("A",3),
      row("B",1,{weights:{qt:50,gk:0,th:0,da:0,ck:50},scores:{qt:(cap-5)*2,gk:null,th:null,da:null,ck:null}})];
    const original=JSON.stringify(courses);
    const possible=points.flatMap(a=>points.slice(0,cap-4).map(b=>(7+3*a+b)/6));
    for(const targetGpa4 of [2.5,3,3.45,3.6,3.75,3.8,4]){
      const result=optimizeGpaTarget({courses,targetGpa4});
      assert.equal(result.maxPossibleRawGpa4,Math.max(...possible));
      assert.equal(result.feasible,possible.some(g=>g>=targetGpa4));
      for(const plan of result.plans){
        assert.deepEqual(plan.proposals.map(p=>p.courseId),["A","B"]);
        const [a,b]=plan.proposals;
        assert.ok(b.targetScore10<=cap);
        const raw=(7+3*(Math.floor(a.targetScore10)-1)/2+(Math.floor(b.targetScore10)-1)/2)/6;
        assert.equal(plan.achievedRawGpa4,raw);
        assert.equal(plan.meetsTarget,raw>=targetGpa4);
        assert.equal(plan.meetsTarget,result.feasible);
      }
    }
    assert.equal(JSON.stringify(courses),original);
  }
  for(let grade=0;grade<100;grade++){
    const gpa=(v:number)=>computeFullGpaReport([row("A",4,{manualFinal10:v}),row("B",2,{manualFinal10:7})]).projectedDtbc.rawGpa4!;
    assert.ok(gpa((grade+1)/10)>=gpa(grade/10));
  }
  for(const threshold of [3,4,5,6,7,8,9]){
    assert.ok(convertUitScore10(threshold-.1).point4<convertUitScore10(threshold).point4);
    assert.equal(convertUitScore10(threshold+.1).point4,convertUitScore10(threshold).point4);
  }
});
