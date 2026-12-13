import {useState} from "react";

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
const options=[
 ["default","Mặc định",""],
 ["blade","Thanh kiếm",'<path fill="url(#p)" stroke="#152438" stroke-width="5" d="M3 3L47 14L106 73L126 53L133 63L115 84L140 107L130 110L103 94L84 110L74 101L94 81L16 36Z"/>'],
 ["lotus","Kim liên",'<path fill="url(#g)" d="M78 100Q7 104 4 29L49 55L45 9L80 48L115 9L111 55L156 29Q153 104 78 100Z"/><path fill="#ffebad" d="M80 7Q34 70 80 99Q126 70 80 7Z"/>'],
 ["jade","Linh ngọc",'<path fill="url(#p)" stroke="#ffd979" stroke-width="6" d="M80 4L130 55L80 106L30 55Z"/>'],
 ["yin","Âm dương",'<circle cx="80" cy="55" r="51" fill="#fff3cd" stroke="#bd8037" stroke-width="4"/><path fill="#182839" d="M80 5A50 50 0 0 0 80 105A25 25 0 0 0 80 55A25 25 0 0 1 80 5"/><circle cx="80" cy="30" r="7"/><circle cx="80" cy="80" r="7" fill="white"/>'],
 ["fox","Linh hồ",art.fox],["sage","Kiếm tiên",art.sage],["shadow","Ảnh nhẫn",art.shadow],["titan","Thiên giáp",art.titan]
];
const cursors=options.map(([id,label,body])=>({id,label,url:body?icon('<g transform="translate(22 18) scale(.84)">'+body+'</g><path fill="#ffdf86" stroke="#0c2232" stroke-width="6" d="M4 4L61 22L32 33L18 56Z"/>',colors[id]||"#ef9f40",32):""}));
export function applyPointer(owner?:string,id?:string){
 try{id??=localStorage.getItem("pointer."+owner)||""}catch{}
 const url=owner&&cursors.find(c=>c.id===id)?.url;
 const root=document.documentElement;
 root.classList.toggle("magic-pointer",!!url);
 root.style.setProperty("--pointer-art",url?url+" 1 6":"auto");
}
export function PointerPicker({owner}:{owner:string}){
 const [chosen,choose]=useState(()=>{try{return localStorage.getItem("pointer."+owner)||"default"}catch{return "default"}});
 return <section className="surface"><h2>Pháp khí con trỏ</h2><p className="surface-subtitle">Chọn dáng chuột trên thiết bị này. Đầu mũi vàng là điểm bấm.</p>
 <div className="pointer-list">{cursors.map(c=><button type="button" key={c.id} aria-pressed={chosen===c.id} onClick={()=>{
 choose(c.id);applyPointer(owner,c.id);try{localStorage.setItem("pointer."+owner,c.id)}catch{}
 }}><i style={{backgroundImage:c.url||"none"}}>{!c.url?"↖":""}</i>{c.label}</button>)}</div></section>
}
