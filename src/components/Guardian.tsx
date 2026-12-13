import {figure} from "./Figures";
import { useEffect, useRef, useState } from "react";

const originals = [
  {name:"Thanh Vân Hạc", art:"crane-jade", at:0, lore:"Hạc ngậm sương mai, dẫn đường qua biển mây."},
  {name:"Băng Loan", art:"phoenix-frost", at:25, lore:"Một tiếng ngân trên đỉnh tuyết, vạn niệm lắng xuống."},
  {name:"Xích Hoàng", art:"phoenix-fire", at:100, lore:"Từ tro tàn, lửa mới lại bừng lên."},
  {name:"Kim Phượng", art:"phoenix-gold", at:300, lore:"Cánh vàng rẽ mây, nắng tràn qua thiên môn."},
  {name:"Ngũ Sắc Thần Điểu", art:"phoenix-prism", at:600, lore:"Năm sắc hòa làm một, soi sáng con đường phi thăng."},
  {name:"Đào Hoa Linh Hồ",art:"fox",at:1200,lore:"Hồ ly giữ giấc mộng giữa rừng đào."},
  {name:"Tử Dạ Ảnh Nhẫn",art:"shadow",at:2400,lore:"Khăn đỏ lướt qua màn sương, thân nhẹ như bóng."},
  {name:"Thanh Vân Kiếm Tiên",art:"sage",at:4500,lore:"Ngự kiếm vượt ngàn tầng mây."},
  {name:"Thiên Cơ Thần Giáp",art:"titan",at:7200,lore:"Giáp bạc, cánh lam, trái tim là một viên linh ngọc."},
];
const gallery=[
 "Miku • Hoan ca","Alya • Nháy mắt","Tokito • Hà trụ","Neko Hitori","Luffy • Mũ rơm","Sakura • Kim sắc",
 "Nơ đỏ","Gundam • Hộ vệ","Gojo • Kính đen","Nezuko • Cổ vũ","Gojo • Vô hạn","Miêu linh hai màu",
 "Tiểu hoa","Miku • Lam âm","Thỏ nâu","Bạch miêu","Nơ hồng","Mộng đào"
].map((name,i)=>({name,art:"chibi"+i,at:60*[0,2,6,9,1,12,15,18,24,30,36,45,50,60,70,80,90,100][i],lore:"Dị giới"})).sort((a,b)=>a.at-b.at);
const spirits=[...originals,...gallery].sort((a,b)=>a.at-b.at);
function Portrait({art}:{art:string}){
 if(!art.startsWith("chibi"))return <i style={{backgroundImage:figure(art)}}/>;
 const i=Number(art.slice(5));
 return <i className="jade-frame" style={{backgroundImage:"url(/companions/"+i+([4,7].includes(i)?".jpg":".webp")+")",backgroundSize:([105,100,115,100,105,105,102,135,110,115,100,105,100,124,125,130,120,102][i])+"% auto",backgroundPosition:"50% "+[50,50,50,13,39,19,16,50,12,50,50,13,50,42,24,13,24,9][i]+"%"}}/>;
}
const duration=(m:number)=>[m>=60?Math.floor(m/60)+" giờ":"",m%60?m%60+" phút":""].filter(Boolean).join(" ")||"0 phút";
const lines=["Bạn đang làm tốt lắm!","Cố lên nào!","Cứ từng bước một nhé!","Vững tâm, đạo hữu!","Một chút nữa thôi, bạn làm được!","Mỗi phút đều là tiến bộ."];
function Thoughts(){
  const [line,show]=useState("");
  useEffect(()=>{
    let previous=-1, timer:ReturnType<typeof setTimeout>;
    function speak(){
      if(document.hidden){timer=setTimeout(speak,30000);return}
      let index=Math.floor(Math.random()*(lines.length-(previous<0?0:1)));
      if(previous>=0 && index>=previous)index++;
      previous=index;
      show(lines[index]);
      timer=setTimeout(()=>{show("");timer=setTimeout(speak,90000+Math.random()*90000)},5500);
    }
    timer=setTimeout(speak,20000+Math.random()*15000);
    return ()=>clearTimeout(timer);
  },[]);
  return line?<b className="thought">{line}</b>:null;
}
export function Guardian({owner,minutes,running}:{owner:string;minutes:number;running:boolean}) {
  const key = "guardian.v1."+owner;
  const [choice,setChoice] = useState(()=>{
    try {return localStorage.getItem(key)} catch {return null}
  });
  const [group,tab]=useState("Dị giới");
  const active = spirits.find(s=>s.art===choice && minutes>=s.at) ?? spirits[0];
  const next = spirits.find(s=>s.at>minutes);
  const book = useRef<HTMLDialogElement>(null);
  return <>
    <button type="button" className="spirit-perch" aria-label={"Mở Linh Thú Các, hộ pháp "+active.name}
      onClick={()=>book.current?.showModal()}>
      <Portrait art={active.art}/><span>Linh thú</span>{running&&<Thoughts/>}
    </button>
    <dialog ref={book} className="spirit-book" aria-label="Linh Thú Các" onKeyDown={e=>e.stopPropagation()}>
      <form method="dialog"><button aria-label="Đóng">×</button></form>
      <small>HỘ PHÁP • {minutes} PHÚT TU LUYỆN</small>
      <h2>Linh Thú Các</h2>
      <p>{next ? "Còn "+duration(next.at-minutes)+" để kết duyên cùng "+next.name+"." : "Các hộ pháp đã hội tụ. Chọn một hộ pháp đồng hành."}</p>
      <div className="spirit-tabs">{["Dị giới","Nguyên bản","Đã mở"].map(label=><button type="button" key={label} aria-pressed={group===label} onClick={()=>tab(label)}>{label}</button>)}</div>
      <div className="spirit-shelf">
      {(group==="Dị giới"?gallery:group==="Nguyên bản"?originals:spirits.filter(s=>s.at<=minutes)).map(s=><button type="button" className="spirit-entry" key={s.art}
        disabled={s.at>minutes} aria-pressed={active===s}
        onClick={()=>{
          setChoice(s.art);
          try {localStorage.setItem(key,s.art)} catch { /* Session only */ }
          book.current?.close();
        }}>
        <Portrait art={s.art}/><span><b>{s.name}</b><small>{s.lore}</small></span>
        <em>{s.at>minutes?duration(s.at):active===s?"Hộ pháp":"Chọn"}</em>
      </button>)}
      </div>
    </dialog>
  </>;
}
