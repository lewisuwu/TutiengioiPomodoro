import type { UitCourseRecord } from "@/lib/uitGpaEngine";

type Fields = Partial<Pick<UitCourseRecord, "courseExempt" | "examExempt" | "recognizedCredits" |
  "recognitionEvidence" | "recognitionConfirmed" | "recognitionDate" | "note">>;

export function RecognitionFields({course, change}: {
  course: Fields & Pick<UitCourseRecord,"courseCode"|"credits"|"locked">;
  change: (patch:Fields)=>void;
}) {
  const code = course.courseCode;
  const valid = !!course.recognitionEvidence?.trim() && (course.recognizedCredits ?? 0) > 0 &&
    (course.recognizedCredits ?? 0) <= course.credits;
  return <details style={{minWidth:150, whiteSpace:"normal", fontSize:13}}>
    <summary style={{cursor:"pointer", paddingBlock:6}}>
      {course.courseExempt && "Miễn học · "}{course.examExempt && "Miễn thi · "}
      {course.recognitionConfirmed && valid ? course.recognizedCredits+" TC đã xác nhận" : "Chi tiết công nhận"}
    </summary>
    <fieldset disabled={course.locked} style={{display:"grid", gap:6, minWidth:180, border:0}}>
      <label><input type="checkbox" checked={!!course.courseExempt} onChange={e=>change({courseExempt:e.target.checked})}/> Miễn học phần</label>
      <label><input type="checkbox" checked={!!course.examExempt} onChange={e=>change({examExempt:e.target.checked})}/> Miễn thi</label>
      <label>TC công nhận
        <input aria-label={"TC công nhận "+code} className="input" type="number" min={0} max={course.credits}
          value={course.recognizedCredits ?? ""} onChange={e=>{if(e.target.validity.valid) change({recognizedCredits:e.target.value===""?undefined:Number(e.target.value), recognitionConfirmed:false})}}/>
      </label>
      <label>Minh chứng
        <input aria-label={"Minh chứng "+code} className="input" maxLength={300} value={course.recognitionEvidence ?? ""}
          onChange={e=>change({recognitionEvidence:e.target.value, recognitionConfirmed:false})}/>
      </label>
      <label>Ngày xác nhận<input type="date" className="input" value={course.recognitionDate ?? ""}
        onChange={e=>change({recognitionDate:e.target.value})}/></label>
      <label>Ghi chú<input className="input" maxLength={300} value={course.note ?? ""} onChange={e=>change({note:e.target.value})}/></label>
      <label><input type="checkbox" aria-label={"Đã xác nhận "+code} disabled={!valid && !course.recognitionConfirmed}
        checked={!!course.recognitionConfirmed} onChange={e=>change({recognitionConfirmed:e.target.checked,
          recognitionDate:course.recognitionDate || new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Ho_Chi_Minh"}).format(new Date())})}/>
        Đã có xác nhận chính thức</label>
      {!valid && <small>Cần minh chứng và số TC hợp lệ để cộng tín chỉ.</small>}
    </fieldset>
  </details>;
}
