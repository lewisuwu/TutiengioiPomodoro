(async function generate(){
const fs=await import("node:fs"),path=await import("node:path"),ts=(await import("typescript")).default,{Canvas,Image,Path2D}=await import("skia-canvas");
const root=path.resolve(__dirname,'..'); const src=fs.readFileSync(root+'/src/components/CompanionSprite.tsx','utf8');let body=src.slice(src.indexOf('const silhouettes'),src.indexOf('export function CompanionSprite')).replace('export function renderSprite','function renderSprite');
class BrowserImage extends Image {set src(v){super.src=root+'/public'+v}get src(){return super.src}}
const document={createElement:()=>new Canvas(1,1)};
const js=ts.transpile(body,{target:ts.ScriptTarget.ES2022});
const renderSprite=new Function('document','Image','Path2D',js+'\nreturn renderSprite;')(document,BrowserImage,Path2D);
(async()=>{const out={};for(let id=0;id<27;id++){const img=await renderSprite(id);if(img.width<10||img.height<10)throw Error('Bad sprite '+id);const cv=new Canvas(64,64),ctx=cv.getContext('2d'),k=52/Math.max(img.width,img.height),w=img.width*k,h=img.height*k;const poses=[[1,1,0,0],[1.12,.82,2,0],[.94,1.08,-3,-.08],[1.03,.96,0,0]];out[id]=poses.map(([sx,sy,dy,rot])=>{ctx.clearRect(0,0,64,64);ctx.save();ctx.translate(32,32+dy);ctx.rotate(rot);ctx.scale(sx,sy);ctx.drawImage(img,-w/2,-h/2,w,h);ctx.restore();ctx.fillStyle='#fff0b0';ctx.strokeStyle='#142438';ctx.lineWidth=1.2;ctx.beginPath();ctx.arc(32,32,2.2,0,Math.PI*2);ctx.fill();ctx.stroke();return `url(${cv.toURLSync('png')}) 32 32`});console.log(id,img.width,img.height)}fs.writeFileSync(root+'/src/components/companionCursorFrames.ts','// V14: 27 pre-rendered native cursor sprites, four poses each. Generated from original portraits.\nexport const companionCursorFrames: Record<number, string[]> = '+JSON.stringify(out)+';\n');})().catch(e=>{console.error(e);process.exit(1)});

})().catch(error=>{console.error(error);process.exitCode=1});
