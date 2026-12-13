import { useRef, useState } from "react";

const spirits = [
  {name:"Thanh Vân Hạc", art:"crane-jade", at:0, lore:"Hạc ngậm sương mai, dẫn đường qua biển mây."},
  {name:"Băng Loan", art:"phoenix-frost", at:25, lore:"Một tiếng ngân trên đỉnh tuyết, vạn niệm lắng xuống."},
  {name:"Xích Hoàng", art:"phoenix-fire", at:100, lore:"Từ tro tàn, lửa mới lại bừng lên."},
  {name:"Kim Phượng", art:"phoenix-gold", at:300, lore:"Cánh vàng rẽ mây, nắng tràn qua thiên môn."},
  {name:"Ngũ Sắc Thần Điểu", art:"phoenix-prism", at:600, lore:"Năm sắc hòa làm một, soi sáng con đường phi thăng."},
];
const plumage = (art:string) => ({backgroundImage:'url("/images/realms/'+art+'.webp")'});

export function Guardian({owner,minutes}:{owner:string;minutes:number}) {
  const key = "guardian.v1."+owner;
  const [choice,setChoice] = useState(()=>{
    try {return localStorage.getItem(key)} catch {return null}
  });
  const active = spirits.find(s=>s.art===choice && minutes>=s.at) ?? spirits[0];
  const next = spirits.find(s=>s.at>minutes);
  const book = useRef<HTMLDialogElement>(null);
  return <>
    <button type="button" className="spirit-perch" aria-label={"Mở Linh Thú Các, hộ pháp "+active.name}
      onClick={()=>book.current?.showModal()}>
      <i style={plumage(active.art)}/><span>Linh thú</span>
    </button>
    <dialog ref={book} className="spirit-book" aria-label="Linh Thú Các" onKeyDown={e=>e.stopPropagation()}>
      <form method="dialog"><button aria-label="Đóng">×</button></form>
      <small>HỘ PHÁP • {minutes} PHÚT TU LUYỆN</small>
      <h2>Linh Thú Các</h2>
      <p>{next ? "Còn "+(next.at-minutes)+" phút để kết duyên cùng "+next.name+"." : "Ngũ linh đã hội tụ. Chọn một hộ pháp đồng hành."}</p>
      {spirits.map(s=><button type="button" className="spirit-entry" key={s.art}
        disabled={s.at>minutes} aria-pressed={active===s}
        onClick={()=>{
          setChoice(s.art);
          try {localStorage.setItem(key,s.art)} catch { /* Session only */ }
          book.current?.close();
        }}>
        <i style={plumage(s.art)}/><span><b>{s.name}</b><small>{s.lore}</small></span>
        <em>{s.at>minutes?s.at+" phút":active===s?"Hộ pháp":"Chọn"}</em>
      </button>)}
    </dialog>
  </>;
}
