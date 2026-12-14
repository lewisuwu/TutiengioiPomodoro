import {useEffect,useRef} from "react";

// The original portraits remain intact. Clip the illustrated backdrops in
// source coordinates, and key flat backgrounds only from the outside.
const silhouettes:Record<number,string>={
  12:"M37 715 Q59 615 123 553 L114 486 Q41 460 52 385 Q60 350 91 326 Q90 138 214 70 Q263 42 338 34 L328 1 H416 L428 36 Q599 70 625 321 Q688 427 596 475 L581 534 Q649 633 663 715Z",
  17:"M2 670L124 550L203 463Q87 361 153 190Q172 123 239 95Q149 9 221 7Q255 6 262 67L244 92Q315 65 416 86L412 0H466L475 51L503 4H616L625 405Q651 565 548 708L657 907L92 916L148 686Z",
  6:"M37 690Q-16 529 60 396L101 286Q101 108 280 79Q246 67 258 44Q271 8 360 17Q320 32 324 75Q447 72 509 114L557 84L601 142L594 258Q678 321 692 527L727 635Q729 703 703 755L678 701L656 741L624 755L619 734L500 754L543 900L467 918L464 971H258L242 919L174 900L224 756L129 744L106 729L92 741L63 691Z",
  5:"M68 488Q19 364 83 206Q144 54 302 66L376 74L455 62L515 88L544 45L605 71L613 103L661 115L666 193L632 227L682 368L704 531L678 545Q708 784 626 869L577 897L620 945L567 992L489 994Q377 1060 243 1007L149 1000L108 957L159 905L93 878Q21 759 68 488Z",
  11:"M4 886L138 489L91 472L126 437L94 437L154 355L76 156L225 199Q250 163 305 150Q246 103 311 40Q365 10 350 140L410 144L593 40L581 277Q647 360 612 392L664 409L584 445L729 860L660 814L653 931L570 974H133L102 850Z"
};
const cache=new Map<number,Promise<HTMLCanvasElement>>();
let spriteQueue:Promise<void>=Promise.resolve();
const yieldFrame=()=>new Promise<void>(r=>setTimeout(r,0));
export function renderSprite(id:number){
 const prev=cache.get(id);if(prev)return prev;
 const loading=new Promise<HTMLCanvasElement>((resolve,reject)=>{
  const img=new Image();
  img.onload=()=>{
   const job=async()=>{
    await yieldFrame();
    const canvas=document.createElement("canvas"),scale=Math.min(1,260/img.height);
    const w=canvas.width=Math.max(1,Math.round(img.width*scale)),h=canvas.height=Math.max(1,Math.round(img.height*scale));
    const ctx=canvas.getContext("2d",{willReadFrequently:true})!;
    ctx.save();
    if(silhouettes[id]){
      ctx.scale(w/img.width,h/img.height);ctx.clip(new Path2D(silhouettes[id]));
      ctx.drawImage(img,0,0);
    }else ctx.drawImage(img,0,0,w,h);
    ctx.restore();
    const frame=ctx.getImageData(0,0,w,h),d=frame.data;
    if(!silhouettes[id]){
     const seen=new Uint8Array(w*h),q=new Int32Array(w*h);
     let tail=0;
     function visit(n:number){
       if(seen[n])return;seen[n]=1;
       const k=n*4,r=d[k],g=d[k+1],b=d[k+2],v=Math.min(r,g,b);
       if(id===20){
         if(Math.abs(r-255)>12||Math.abs(g-229)>13||Math.abs(b-195)>17)return;
       }else if(v<(id===1?229:222)||Math.max(r,g,b)-v>24)return;
       q[tail++]=n;d[k+3]=0;
     }
     for(let x=0;x<w;x++){visit(x);visit((h-1)*w+x)}
     for(let y=0;y<h;y++){visit(y*w);visit(y*w+w-1)}
     for(let j=0;j<tail;j++){
       const n=q[j];
       if(n%w)visit(n-1);if(n%w<w-1)visit(n+1);
       if(n>=w)visit(n-w);if(n<w*(h-1))visit(n+w);
     }
     // Keep the main silhouette for the peach illustration, excluding scattered decorations.
     if(id===20){
       const main=new Uint8Array(w*h);
       tail=0;
       const add=(n:number)=>{if(n>=0&&n<w*h&&!main[n]&&d[n*4+3]){main[n]=1;q[tail++]=n}};
       add(Math.floor(h*.55)*w+Math.floor(w*.5));
       for(let j=0;j<tail;j++){const n=q[j];add(n-w);add(n+w);if(n%w)add(n-1);if(n%w<w-1)add(n+1)}
       if(tail>w*h*.15)for(let n=0;n<w*h;n++)if(!main[n])d[n*4+3]=0;
     }
     ctx.putImageData(frame,0,0);
    }
    let x0=w,y0=h,x1=0,y1=0;
    for(let n=0;n<w*h;n++)if(d[n*4+3]>90){
      const x=n%w,y=Math.floor(n/w);
      x0=Math.min(x,x0);x1=Math.max(x,x1);y0=Math.min(y,y0);y1=Math.max(y,y1)
    }
    const sprite=document.createElement("canvas");
    sprite.width=Math.max(1,x1-x0+1);sprite.height=Math.max(1,y1-y0+1);
    sprite.getContext("2d")!.drawImage(canvas,-x0,-y0);
    resolve(sprite);
   };
   spriteQueue=spriteQueue.then(job,job);
  };
  img.onerror=reject;
  img.src="/companions/"+id+([4,7].includes(id)?".jpg":".webp");
 });
 cache.set(id,loading);void loading.catch(()=>cache.delete(id));return loading;
}
export function CompanionSprite({id}:{id:number}){
 const ref=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  let alive=true;
  renderSprite(id).then(img=>{
    const el=ref.current;if(!el||!alive)return;
    el.width=img.width;el.height=img.height;el.getContext("2d")?.drawImage(img,0,0);
  }).catch(()=>cache.delete(id));
  return ()=>{alive=false};
 },[id]);
 return <canvas aria-hidden ref={ref} className="companion-sprite"/>;
}
