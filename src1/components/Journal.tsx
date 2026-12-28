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
  return <section className="chronicle core-journal" aria-labelledby="journal-heading">
    <div className="core-journal-head">
      <div>
        <span className="core-section-kicker">STUDY RECORD</span>
        <h3 id="journal-heading">Nhật ký tu luyện</h3>
        <p>Theo dõi những phiên tập trung và nhiệm vụ đã hoàn thành.</p>
      </div>
      <div className="core-journal-actions">
        <input className="input" type="date" aria-label="Ngày xem" max={today} value={day} onChange={e=>pick(e.target.value>today?"":e.target.value)}/>
        <button type="button" className="btn btn-secondary btn-sm" onClick={()=>{pick("");reload(n=>n+1)}}>Hôm nay</button>
        <button type="button" className="btn btn-primary btn-sm" disabled={!rows?.length} onClick={()=>rows&&download(day,rows)}>Xuất CSV</button>
      </div>
    </div>
    {rows===null ? <div className="core-journal-state" role="alert"><strong>Chưa tải được nhật ký.</strong><span>Kiểm tra kết nối rồi thử tải lại.</span><button type="button" className="btn btn-secondary btn-sm" onClick={()=>reload(n=>n+1)}>Thử lại</button></div> : !rows ? <div className="core-journal-state" role="status"><span className="core-loading-dot"/>Đang mở sổ tu luyện…</div> : <>
      <div className="core-journal-summary">
        <strong>{rows.reduce((n,r)=>n+r.minutes,0)} <small>phút tập trung</small></strong>
        <span>{rows.filter(r=>r.kind==="Xong việc").length} việc đã xong</span>
        <small>Giờ Việt Nam · Theo giờ kết thúc phiên hoặc lúc đánh dấu xong việc.</small>
      </div>
      <div className="core-journal-groups">
        {labels.map((label,i)=>{
          const part=rows.filter(r=>r.part===i);
          return <section className="core-journal-group" key={label}>
            <h4 style={{backgroundImage:"linear-gradient(90deg,#041623ed,#04162344),url(/images/realms/realm-"+[2,5,8][i]+".webp)"}}><span>{label}</span><small>{i===2?part.length+" việc":part.reduce((n,r)=>n+r.minutes,0)+" phút"}</small></h4>
            {part.length ? <div className="core-journal-table-wrap"><table><thead><tr><th>{i===2?"Ngày tạo":"Giờ"}</th><th>Nhiệm vụ</th><th>{i===2?"Trạng thái":"Kết quả"}</th></tr></thead><tbody>{part.map((r,k)=><tr key={k}><td>{r.time}</td><td>{r.title}</td><td>{r.minutes?r.minutes+" phút":r.kind}</td></tr>)}</tbody></table></div> : <p className="core-journal-empty">{i===2?"Không còn việc tồn.":"Chưa có hoạt động."}</p>}
          </section>
        })}
      </div>
      <small className="core-journal-note">Buổi sáng trước 12 giờ. Việc tồn gồm cả việc từ ngày trước. Việc cũ thiếu giờ hoàn thành chỉ hiện qua các phiên đã lưu.</small>
    </>}
  </section>
});
