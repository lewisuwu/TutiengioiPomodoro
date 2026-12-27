import React,{useEffect,useState} from "react";

type Entry={part:number,time:string,title:string,minutes:number,kind:string};
const labels=["Buổi sáng","Buổi chiều & tối","Chưa hoàn thành"];
function download(day:string,rows:Entry[]){
  const cells=[["Ngày","Buổi","Giờ kết thúc / ngày tạo","Nhiệm vụ","Kết quả","Phút tập trung"],
    ...rows.map(r=>[day,labels[r.part],r.time,r.title,r.kind,String(r.minutes)])];
  const csv=cells.map(row=>row.map(v=>'"'+(/^[\s]*[+=@-]/.test(v)?"'":"")+v.replaceAll('"','""')+'"').join(",")).join("\r\n");
  const a=document.createElement("a");
  a.href=URL.createObjectURL(new Blob(["\uFEFFsep=,\r\n",csv],{type:"text/csv;charset=utf-8"}));
  a.download="Nhat-ky-"+day+".csv";a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),3000);
}
export const Journal=React.memo(function Journal({today,revision}:{today:string;revision:string}){
  const [picked,pick]=useState("");
  const day=picked||today;
  const [version,reload]=useState(0);
  const [data,set]=useState<{day:string;rows:Entry[]|null}>();
  useEffect(()=>{
    const controller=new AbortController();
    fetch("/api/journal?day="+day,{signal:controller.signal,cache:"no-store"})
      .then(async res=>{if(!res.ok)throw Error();const rows=await res.json();if(!controller.signal.aborted)set({day,rows})})
      .catch(()=>{if(!controller.signal.aborted)set({day,rows:null})});
    return ()=>controller.abort();
  },[day,revision,version]);
  const rows=data?.day===day?data.rows:undefined;
  return <section className="chronicle">
    <h3>Nhật ký tu luyện</h3>
    <div className="row-wrap">
      <input className="input" type="date" aria-label="Ngày xem" max={today} value={day} onChange={e=>pick(e.target.value>today?"":e.target.value)}/>
      <button className="btn btn-secondary btn-sm" onClick={()=>{pick("");reload(n=>n+1)}}>Hôm nay</button>
      <button className="btn btn-primary btn-sm" disabled={!rows?.length} onClick={()=>rows&&download(day,rows)}>Xuất CSV</button>
    </div>
    {rows===null?<button className="btn" onClick={()=>reload(n=>n+1)}>Chưa tải được • Thử lại</button>:!rows?<p>Đang mở sổ…</p>:<>
      <strong>{rows.reduce((n,r)=>n+r.minutes,0)} phút tập trung · {rows.filter(r=>r.kind==="Xong việc").length} việc đã xong</strong>
      <small>Giờ Việt Nam · Tính theo giờ kết thúc phiên hoặc lúc đánh dấu xong việc.</small>
      {labels.map((label,i)=>{
        const part=rows.filter(r=>r.part===i);
        return <section key={label}>
          <h4 style={{backgroundImage:"linear-gradient(90deg,#041623ed,#04162344),url(/images/realms/realm-"+[2,5,8][i]+".webp)"}}>{label} · {i===2?part.length+" việc":part.reduce((n,r)=>n+r.minutes,0)+" phút"}</h4>
          {part.length?<table><thead><tr><th>{i===2?"Ngày tạo":"Giờ"}</th><th>Nhiệm vụ</th><th>{i===2?"Trạng thái":"Kết quả"}</th></tr></thead>
          <tbody>{part.map((r,k)=><tr key={k}><td>{r.time}</td><td>{r.title}</td><td>{r.minutes?r.minutes+" phút":r.kind}</td></tr>)}</tbody></table>:<small>{i===2?"Không còn việc tồn.":"Chưa có hoạt động."}</small>}
        </section>
      })}
      <small>Buổi sáng trước 12 giờ. Việc tồn gồm cả việc từ ngày trước. Việc cũ thiếu giờ hoàn thành chỉ hiện qua các phiên đã lưu.</small>
    </>}
  </section>
});
