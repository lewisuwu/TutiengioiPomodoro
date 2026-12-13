import {gallery} from "./gallery";
import {CompanionSprite} from "./CompanionSprite";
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
const spirits=[...originals,...gallery].sort((a,b)=>a.at-b.at);
function Portrait({art}:{art:string}){
 if(!art.startsWith("chibi"))return <i style={{backgroundImage:figure(art)}}/>;
 const i=Number(art.slice(5));
 return <CompanionSprite key={i} id={i}/>;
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
export function Guardian({owner,minutes,running,master,rest}:{rest:boolean;master:boolean;owner:string;minutes:number;running:boolean}) {
  const key = "guardian.v1."+owner;
  const [choice,setChoice] = useState(()=>{
    try {return localStorage.getItem(key)} catch {return null}
  });
  const [group,tab]=useState("Dị giới");
  const limit=master?Infinity:minutes;
  const active = spirits.find(s=>s.art===choice && limit>=s.at) ?? spirits[0];
  const next = spirits.find(s=>s.at>limit);
  const [opened,open]=useState(false);
  const [reaction,react]=useState("")
  const [preview,view]=useState("")
  const selected=spirits.find(s=>s.art===preview)??active
  useEffect(()=>{
   let timer=0
   const on=(e:Event)=>{
     const detail=(e as CustomEvent).detail
     if(detail?.owner&&detail.owner!==owner)return
     react(e.type==="session16"?"cheer":detail)
     clearTimeout(timer);timer=window.setTimeout(()=>react(""),2300)
   }
   const chosen=()=>setChoice(localStorage.getItem(key))
   window.addEventListener("guardian16",chosen);window.addEventListener("session16",on);window.addEventListener("spirit16",on)
   return ()=>{clearTimeout(timer);window.removeEventListener("guardian16",chosen);window.removeEventListener("session16",on);window.removeEventListener("spirit16",on)}
  },[owner,key])
  const book = useRef<HTMLDialogElement>(null);
  return <>
    <button type="button" data-mood={reaction||(running?rest?"rest":"focus":new Date().getHours()<6?"sleep":"idle")} className="spirit-perch" onPointerDown={e=>{if(document.documentElement.dataset.motion!=="off")e.currentTarget.animate([{scale:"0.85"},{scale:"1.08"},{scale:"1"}],260)}} aria-label={"Mở Bạn đồng hành, hộ pháp "+active.name}
      onClick={()=>{open(true);book.current?.showModal()}}>
      <Portrait art={active.art}/><span>{reaction==="cheer"?"Giỏi lắm!":running&&!rest?"Đang hộ pháp ✧":"Tĩnh dưỡng ☾"}</span>{running&&<Thoughts/>}
    </button>
    <dialog ref={book} className="spirit-book" aria-label="Bạn đồng hành" onKeyDown={e=>e.stopPropagation()}>
      <form method="dialog"><button aria-label="Đóng">×</button></form>
      <small>{master?"THIÊN ĐẠO • ĐÃ MỞ TOÀN BỘ":"ĐỒNG HÀNH"} • {minutes} PHÚT TU LUYỆN</small>
      <h2>Bạn đồng hành</h2>
      <div className="preview16"><Portrait art={selected.art}/><div><strong>{selected.name}</strong><p>{limit>=selected.at?"Đã mở":duration(minutes)+" / "+duration(selected.at)}</p><progress value={Math.min(limit,selected.at||1)} max={selected.at||1}/></div></div>
      <p>{next ? "Còn "+duration(next.at-minutes)+" để kết duyên cùng "+next.name+"." : "Các hộ pháp đã hội tụ. Chọn một hộ pháp đồng hành."}</p>
      <div className="spirit-tabs">{["Dị giới","Nguyên bản","Đã mở"].map(label=><button type="button" key={label} aria-pressed={group===label} onClick={()=>tab(label)}>{label}</button>)}</div>
      <div className="spirit-shelf">
      {opened && (group==="Dị giới"?gallery:group==="Nguyên bản"?originals:spirits.filter(s=>s.at<=limit)).map(s=><button type="button" className="spirit-entry" onPointerEnter={()=>view(s.art)} onFocus={()=>view(s.art)} key={s.art}
        disabled={s.at>limit} aria-pressed={active===s}
        onClick={()=>{
          setChoice(s.art);
          try {localStorage.setItem(key,s.art)} catch { /* Session only */ }
          book.current?.close();
        }}>
        <Portrait art={s.art}/><span><b>{s.name}</b><small>{s.lore}</small></span>
        <em>{s.at>limit?duration(s.at):active===s?"Đang chọn":"Chọn"}</em>
      </button>)}
      </div>
    </dialog>
  </>;
}
