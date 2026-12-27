import {gallery,accessible} from "./gallery";
import {warm,preloadGallery,selectCursor,clearCursor,cursorStatus} from "./cursor16";
import React,{useState,useSyncExternalStore,useEffect,useMemo} from "react";

const pair=(shape:string)=>shape+'<g transform="translate(160 0) scale(-1 1)">'+shape+'</g>';
const art:Record<string,string>={
 shadow:`
 <path fill="#e65a44" d="M94 56Q119 32 150 44Q131 46 123 56L155 52Q131 74 94 62"/>
 <path fill="url(#g)" d="M67 69L40 89L51 96L78 85L95 99L109 94L94 67"/>
 <path fill="#15203a" d="M52 50Q44 28 63 16Q90 1 106 30L110 52L99 67L109 81L74 76L49 64Z"/>
 <path fill="url(#g)" d="M51 41L60 20L81 13L68 23L103 29L109 40L77 33Z"/>
 <path fill="#060f22" d="M55 41L103 37L96 53L63 54Z"/>
 ${pair('<path fill="#abfff3" d="M60 42L76 46L69 49Z"/>')}
 <path fill="#ea6440" d="M51 53L85 58L106 48L100 62L66 68Z"/>
 <path fill="#fbe49c" d="M68 33L79 23L87 32L78 37Z"/>
 <path fill="#fff" d="M16 25Q29 54 59 73L64 69Z"/>
 <path stroke="#f8c568" stroke-width="4" d="M50 73L65 60M56 67L74 82"/>
 <path fill="url(#g)" d="M44 63L57 56L67 67L54 77Z"/>
 <path fill="#233251" d="M92 57L118 70L109 82L85 70Z"/>`,
 titan:`
 ${pair('<path fill="url(#g)" d="M68 59L14 8L23 44L7 35L24 66L16 61L39 89L66 74Z"/><path fill="#111c38" d="M55 61L23 26L35 53L24 49L45 69Z"/><path fill="url(#m)" d="M60 53L32 48L20 63L34 70L31 85L45 94L57 86L52 71Z"/><path d="M37 73L51 79M34 78L49 84"/><path fill="url(#m)" d="M62 69L48 96L67 101L80 79Z"/>')}
 <path fill="url(#g)" d="M48 56L80 43L112 56L98 80L80 92L60 81Z"/>
 <path fill="url(#m)" d="M54 43L60 20L80 10L100 20L106 43L92 57L68 57Z"/>
 <path fill="#0b1b32" d="M56 32L80 38L104 32L93 49L69 49Z"/>
 <path stroke="#64fff9" stroke-width="3" d="M65 39L78 43H82L95 39"/>
 <path fill="#ffe69a" d="M72 16L80 3L88 16L80 32Z"/>
 <circle cx="80" cy="68" r="13" fill="#15283d" stroke="#ffeabc"/><circle cx="80" cy="68" r="8" fill="url(#p)"/>`,
 fox:`
 ${pair('<path fill="url(#g)" d="M80 88Q13 104 6 48Q13 60 32 61Q10 40 30 9Q33 26 47 35Q43 17 63 6Q55 30 80 59Z"/><path fill="#fff4d3" d="M6 48L31 62L21 64L30 77ZM30 9L44 32L33 27L27 39Z"/>')}
 <ellipse cx="80" cy="77" rx="26" ry="21" fill="url(#m)"/>
 <path fill="url(#m)" d="M47 17L70 35H90L113 17L108 53L118 58L80 82L42 58L52 53Z"/>
 ${pair('<path fill="url(#g)" d="M53 29L68 41L55 49Z"/><path fill="#662647" d="M53 53L74 59L67 64Z"/><path fill="#fff5df" d="M62 79Q58 95 68 96L75 94L73 82"/>')}
 <path fill="#da5467" d="M80 33L86 44L80 53L74 44Z"/><path d="M76 68H84L80 72Z"/>
 <circle cx="80" cy="84" r="6" fill="#ffd476"/>`,
 sage:`
 <circle cx="80" cy="48" r="40" fill="none" stroke="#ffe091" stroke-width="2" stroke-dasharray="16 3"/>
 ${pair('<path fill="url(#g)" d="M77 44Q46 69 14 35Q15 61 45 72L25 79L70 82Z"/><path fill="url(#m)" d="M78 50L54 54L31 85L57 76L80 97Z"/>')}
 <path fill="#192540" d="M54 54Q48 20 80 20Q111 21 106 58L80 72Z"/>
 <ellipse cx="80" cy="46" rx="19" ry="17" fill="#ffe1b4"/>
 <path fill="#092037" d="M34 41L80 11L126 41L82 36Z" stroke="#ffd489"/>
 <path stroke="#1a2540" stroke-width="3" d="M67 46L74 48M93 46L86 48"/>
 <path fill="url(#g)" d="M62 60L79 75L96 60L88 86L72 86Z"/>
 <path fill="url(#m)" stroke="#ffde80" d="M9 92L136 78L150 81L139 86L11 97Z"/>
 <circle cx="80" cy="66" r="8" fill="url(#p)"/>`
};
function icon(body:string,color:string,size:number){
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 160 110"><defs>
 <linearGradient id="g" x2=".3" y2="1"><stop stop-color="#ffeda8"/><stop offset=".45" stop-color="${color}"/><stop offset="1" stop-color="#25214c"/></linearGradient>
 <linearGradient id="m" x2=".65" y2="1"><stop stop-color="white"/><stop offset=".54" stop-color="#ece5df"/><stop offset="1" stop-color="#7193b2"/></linearGradient>
 <radialGradient id="p"><stop stop-color="white"/><stop offset=".5" stop-color="#82fff6"/><stop offset="1" stop-color="#2271a9"/></radialGradient></defs>
 <g stroke="#151934" stroke-linejoin="round" stroke-width="1.6">${body}</g></svg>`;
 return 'url("data:image/svg+xml,'+encodeURIComponent(svg)+'")';
}
const colors:Record<string,string>={shadow:"#7564dc",titan:"#087a97",fox:"#f4759c",sage:"#25ac96"};
export const figure=(id:string)=>art[id]?icon(art[id],colors[id],160):'url("/images/realms/'+id+'.webp")';
const jewelry=[
 ["default","Mặc định","",""],
 ["blade","Băng kiếm","#56d5ff","blade"],
 ["lotus","Liên hoa","#ff88b8","lotus"],
 ["jade","Bích ngọc","#38e7ae","gem"],
 ["yin","Nguyệt thực","#b6a5ff","moon"],
 ["fox","Hồ hỏa","#ff9046","fire"],
 ["sage","Kiếm tiên","#ffce60","blade"],
 ["shadow","Tử tinh","#ae77ff","star"],
 ["titan","Huyền giáp","#58a0ff","gem"],
 ["snow","Tuyết liên","#a2ecff","lotus"],
 ["dawn","Nhật quang","#ffd681","star"],
 ["ruby","Chu tước","#ff5368","fire"],
 ["sky","Thanh nguyệt","#68f5e7","moon"]
];
const motifs:Record<string,string>={
 lotus:'<path d="M0 9Q-13 6-12-6Q-4-4 0 3Q4-4 12-6Q13 6 0 9Z"/><path d="M0 9Q-9 0 0-12Q9 0 0 9Z"/>',
 gem:'<path d="M0-12L9 0L0 12L-9 0Z"/><path fill="#fff9" d="M0-10L-6 0H0L5 1Z"/>',
 moon:'<path d="M5-10A11 11 0 1 0 11 5Q-5 8 5-10Z"/><path fill="white" d="M7-8L9-4L13-3L9-2L7 2L6-2L2-3L6-4Z"/>',
 fire:'<path d="M0 11C-12 9-11-2-6-6L-5 0Q1-5-1-14Q13-3 8 6Q6 10 0 11Z"/><path fill="white" d="M0 9Q-5 5 2-2Q6 7 0 9Z"/>',
 star:'<path d="M0-14L3-4L12 0L3 3L0 14L-3 3L-12 0L-3-4Z"/>',
 blade:'<path d="M-13 3L-8-3L0-1L8-3L13 3L4 2L2 13H-2L-4 2Z"/><path fill="white" d="M0-6L4 0L0 5L-4 0Z"/>'
};
function pointer(color:string,kind:string){
 const path=kind==="blade"?"M2 2L12 6L30 24L24 30L6 12Z":"M2 2L31 16L18 19L13 32Z";
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" viewBox="0 0 48 48">
 <defs><linearGradient id="a" x2=".85" y2="1"><stop stop-color="#fff"/><stop offset=".55" stop-color="${color}"/><stop offset="1" stop-color="#21325c"/></linearGradient></defs>
 <g stroke-linejoin="round"><path d="${path}" fill="url(#a)" stroke="#081527" stroke-width="4"/><path d="${path}" fill="url(#a)" stroke="white" stroke-width="1.5"/>
 <path fill="#fff" d="M3 3L16 13L15 16Z"/>
 <g transform="translate(28 28) rotate(-45) scale(.86)" fill="url(#a)" stroke="#071727" stroke-width="4">${motifs[kind]}</g>
 <g transform="translate(28 28) rotate(-45) scale(.86)" fill="url(#a)" stroke="#fff1b1" stroke-width="1.1">${motifs[kind]}</g></g></svg>`;
 return 'url("data:image/svg+xml,'+encodeURIComponent(svg)+'")';
}
const cursors=jewelry.map(([id,label,color,kind])=>({id,label,color,url:kind?pointer(color,kind):""}));

const readPointerPref=(key:string,fallback:string)=>{try{return localStorage.getItem(key)||fallback}catch{return fallback}};
let cleanup=()=>{};
export function applyPointer(owner?:string,id?:string,minutes=0,master=false){
 cleanup();
 id??=readPointerPref("pointer."+owner,"");
 const c=cursors.find(c=>c.id===id);
 const root=document.documentElement;
 if(owner&&id&&accessible(id,minutes,master)){
   root.classList.remove("magic-pointer");
   selectCursor(owner,id,readPointerPref("cursor-size."+owner,"64"),readPointerPref("cursor-fx."+owner,"♥"));
   return;
 }
 clearCursor();
 root.classList.toggle("magic-pointer",!!owner&&!!c?.url&&matchMedia("(hover:hover) and (pointer:fine)").matches);
 root.style.setProperty("--pointer-art",owner&&c?.url?c.url+" 1 1":"auto");
 if(!owner||!c?.url||!matchMedia("(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)").matches||root.classList.contains("perf-lite"))return;
 try{if(localStorage.getItem("spark."+owner)!=="on")return}catch{}
 let last=0;
 const pool=Array.from({length:9},()=>{
   const star=document.createElement("i");star.className="qi-star";star.style.color=c.color;
   star.style.left="0px";star.style.top="0px";
   star.setAttribute("aria-hidden","true");document.body.append(star);return star;
 });
 let index=0;
 const move=(e:PointerEvent)=>{
   if(document.hidden||e.pointerType!=="mouse"||performance.now()-last<75||e.buttons)return;
   last=performance.now();
   const star=pool[index++%pool.length];
   const x=Math.round(e.clientX),y=Math.round(e.clientY);
   star.animate([
     {opacity:.66,transform:`translate3d(${x}px,${y}px,0) scale(.95)`},
     {opacity:0,transform:`translate3d(${x}px,${y+5}px,0) rotate(95deg) scale(.12)`}
   ],320);
 };
 window.addEventListener("pointermove",move,{passive:true});
 cleanup=()=>{window.removeEventListener("pointermove",move);pool.forEach(s=>s.remove());cleanup=()=>{}};
}
export const CursorStatusLine = React.memo(function CursorStatusLine() {
 const status = useSyncExternalStore(cursorStatus.subscribe, cursorStatus.read, cursorStatus.empty);
 return <div style={{minHeight:"1.6em"}} role="status" aria-live="polite">{status}</div>;
});

export function PointerPicker({
 owner,
 minutes,
 master,
 savedCursor,
 savedSize,
 savedFx,
 onPersistCursor,
}:{
 owner:string;
 minutes:number;
 master:boolean;
 savedCursor?:string;
 savedSize?:string;
 savedFx?:string;
 onPersistCursor?:(patch:{cursorArt?:string;cursorSize?:string;cursorFx?:string})=>void;
}){
 const [scale,setScale]=useState(()=>readPointerPref("cursor-size."+owner,savedSize||"64"));
 const [fx,setFx]=useState(()=>readPointerPref("cursor-fx."+owner,savedFx||"♥"));
 // `art` is the stable companion identity. Never derive the selected card from
 // the sorted gallery position: unlock sorting changes positions at runtime.
 const [chosen,choose]=useState(()=>readPointerPref("pointer."+owner,savedCursor||"default"));
 useEffect(()=>{
   const sync = (event:Event)=>{
     const detail=(event as CustomEvent).detail;
     if(detail.owner===owner){choose(detail.art);setScale(detail.size)}
   };
   window.addEventListener("cursor-applied",sync);
   return ()=>window.removeEventListener("cursor-applied",sync);
 },[owner]);
 const [spark,toggle]=useState(()=>{try{return localStorage.getItem("spark."+owner)==="on"}catch{return false}});
 const [collectionOpen,setCollectionOpen]=useState(false);
 const unlockedCount = useMemo(()=>gallery.filter(c=>master||minutes>=c.at).length,[master,minutes]);
 return <section className="surface"><h2>Pháp khí con trỏ</h2><label>Kích thước <select value={scale} onChange={e=>{const next=e.target.value;setScale(next);try{localStorage.setItem("cursor-size."+owner,next)}catch{}applyPointer(owner,readPointerPref("pointer."+owner,chosen),minutes,master);onPersistCursor?.({cursorSize:next})}}>{[48,64,80].map(n=><option key={n} value={String(n)}>{n}</option>)}</select></label><label> Hiệu ứng click <select value={fx} onChange={e=>{const next=e.target.value;setFx(next);try{localStorage.setItem("cursor-fx."+owner,next)}catch{}applyPointer(owner,readPointerPref("pointer."+owner,chosen),minutes,master);onPersistCursor?.({cursorFx:next})}}>{["♥","✦","❀","off"].map(n=><option key={n} value={n}>{n}</option>)}</select></label><p className="surface-subtitle">Chọn dáng chuột trên thiết bị này. Đầu mũi pháp khí hoặc chấm kim quang giữa bạn đồng hành là điểm bấm.</p>
 <div className="pointer-list">{cursors.map(c=><button type="button" key={c.id} aria-pressed={chosen===c.id} onClick={()=>{
 choose(c.id);try{localStorage.setItem("pointer."+owner,c.id)}catch{}applyPointer(owner,c.id,minutes,master);onPersistCursor?.({cursorArt:c.id});
 }}><i style={{backgroundImage:c.url||"none"}}>{!c.url?"↖":""}</i>{c.label}</button>)}</div>
 <details className="cursor-collection" onToggle={e=>{
   const open=e.currentTarget.open;
   setCollectionOpen(open);
   if(open)preloadGallery(gallery.filter(c=>master||minutes>=c.at).map(c=>c.art),scale);
 }}><summary>Con trỏ bạn đồng hành · {unlockedCount}/{gallery.length}</summary>
 {collectionOpen && <>
 <CursorStatusLine />
 <p>Chọn một bạn đã mở để đồng hóa trực tiếp thành con trỏ chuột. Khung con trỏ 48–80 px · nhún nhẹ tự nhiên và thả tim ngay khi nhấn chuột trái.</p>
 <div className="pointer-list" role="list">{gallery.map(c=>{
   const ready=master||minutes>=c.at;
   const num=Number(c.art.slice(5));
   return <button type="button" role="listitem" data-companion-id={c.art} key={c.art} onPointerEnter={()=>ready&&warm(c.art,scale)} onFocus={()=>ready&&warm(c.art,scale)} disabled={!ready} aria-pressed={chosen===c.art&&ready} onClick={()=>{
     // Card, canvas portrait and decorative layers must resolve to this card's
     // immutable id, not event target/index from a neighbouring card.
     if(!ready)return;
     choose(c.art);
     try{localStorage.setItem("pointer."+owner,c.art)}catch{cursorStatus.set("Không lưu được lựa chọn trên thiết bị này.")}
     applyPointer(owner,c.art,minutes,master);
     onPersistCursor?.({cursorArt:c.art});
   }}><img src={`/cursors/${num}-80-0.png`} alt="" width={80} height={80} loading="lazy" decoding="async" className="companion-sprite"/>{c.name}<small>{ready?(chosen===c.art?"Đang dùng":"Chọn"):"🔒 "+c.at/60+" giờ"}</small></button>
 })}</div></>}
 </details>
 <label className="trail-toggle"><input type="checkbox" checked={spark} onChange={e=>{
 const v=e.target.checked;toggle(v);try{localStorage.setItem("spark."+owner,v?"on":"off")}catch{}applyPointer(owner,readPointerPref("pointer."+owner,chosen),minutes,master);
 }}/> Vệt tinh tú cho con trỏ pháp khí</label></section>
}
