import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { transform } from "esbuild";
import { readFile } from "node:fs/promises";

const base = "http://127.0.0.1:3216";
const profile = await mkdtemp(join(tmpdir(), "cursor-qa-"));
const chrome = spawn(process.env.CHROMIUM || "/usr/bin/chromium", [
  "--headless", "--no-sandbox", "--disable-dev-shm-usage",
  "--blink-settings=primaryPointerType=4,availablePointerTypes=4,primaryHoverType=2,availableHoverTypes=2",
  "--remote-debugging-port=9328", "--user-data-dir=" + profile,
  "about:blank",
], {stdio:"ignore"});
let ws;
try {
  let page;
  for(let i=0;i<100&&!page;i++){
    try {
      const entries=await (await fetch("http://127.0.0.1:9328/json/list")).json();
      page=entries.find(entry=>entry.type==="page");
    } catch {}
    if(!page) await new Promise(resolve=>setTimeout(resolve,100));
  }
  assert(page);
  ws=new WebSocket(page.webSocketDebuggerUrl);
  await new Promise(resolve=>ws.addEventListener("open",resolve,{once:true}));
  let serial=0;
  const pending=new Map();
  ws.onmessage=event=>{
    const result=JSON.parse(event.data);
    pending.get(result.id)?.(result);
    pending.delete(result.id);
  };
  const send=(method,params={})=>new Promise((resolve,reject)=>{
    const id=++serial;
    pending.set(id,result=>result.error?reject(result.error):resolve(result.result));
    ws.send(JSON.stringify({id,method,params}));
  });
  const run=async expression=>{
    const result=await send("Runtime.evaluate",{expression,awaitPromise:true,returnByValue:true});
    assert(!result.exceptionDetails,result.exceptionDetails?.exception?.description);
    return result.result.value;
  };
  await send("Page.navigate",{url:base});
  for(let i=0;i<100;i++) {
    if(await run(`location.origin===${JSON.stringify(base)} && !!document.body && document.readyState==="complete"`))break;
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  const source=await readFile("src/components/cursor16.ts","utf8");
  const {code}=await transform(source.replaceAll("export ",""),{loader:"ts"});
  await run(`
    document.body.replaceChildren();
    document.body.style.cssText="margin:0;min-height:100vh";
    document.documentElement.style.cssText="";
    const button=document.createElement("button");
    button.textContent="Test";
    button.style.cssText="position:fixed;top:30px;left:30px;width:140px;height:70px;z-index:10";
    document.body.append(button);
    globalThis.clicks=0;button.onclick=()=>clicks++;
    globalThis.testButton=button;
    globalThis.engine=(()=>{${code}; return {selectCursor,clearCursor,framesFor,load,cursorStatus};})();
  `);
  console.log("assets",await run(`(async()=>{
    const {load,framesFor}=engine;
    let count=0;
    for(const size of ["48","64","80"]){
      for(let i=0;i<27;i++){
        const frames=framesFor("chibi"+i,size);
        await Promise.all(frames.map(f=>load(f).decoded));
        engine.selectCursor("tester","chibi"+i,size,"♥");
        const css=getComputedStyle(testButton).cursor;
        if(!css.includes(i+"-"+size+"-0.png")||!css.includes(" "+size/2+" "+size/2))throw Error(css);
        count+=frames.length;
      }
    }
    return count;
  })()`));
  assert.equal(await run(`(()=>{
    for(let i=0;i<100;i++)engine.selectCursor("tester","chibi"+i%27,["48","64","80"][i%3],"♥");
    return getComputedStyle(testButton).cursor.includes("18-48-0.png");
  })()`),true);
  assert.equal(await run('matchMedia("(hover:hover) and (pointer:fine)").matches'),true);
  await run(`new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))`);
  for(let i=0;i<200;i++){
    await send("Input.dispatchMouseEvent",{type:"mousePressed",x:80,y:60,button:"left",clickCount:1});
    await send("Input.dispatchMouseEvent",{type:"mouseReleased",x:80,y:60,button:"left",clickCount:1});
  }
  assert.equal(await run("clicks"),200);
  assert.equal(await run('document.querySelectorAll(".cursor-feedback").length'),1);
  assert.equal(await run(`(async()=>{
    engine.selectCursor("tester","chibi888","64","♥");
    for(let i=0;i<120&&!engine.cursorStatus.read().includes("giữ");i++)await new Promise(requestAnimationFrame);
    return engine.cursorStatus.read().includes("giữ")&&getComputedStyle(testButton).cursor.includes("18-48-0.png");
  })()`),true);
  const benchmark=await run(`(async()=>{
    const result=[];
    for(const size of ["off","48","64","80"]){
      engine.clearCursor();
      if(size!=="off")engine.selectCursor("tester","chibi17",size,"♥");
      let frames=0;const start=performance.now();let latency=0;
      while(performance.now()-start<600){
        await new Promise(requestAnimationFrame); frames++;
        const began=performance.now();
        testButton.dispatchEvent(new PointerEvent("pointerdown",{button:0,pointerType:"mouse",bubbles:true,clientX:80,clientY:60}));
        testButton.click();
        void getComputedStyle(testButton).cursor;
        latency+=performance.now()-began;
      }
      result.push({size,fps: +(frames*1000/(performance.now()-start)).toFixed(1),meanDispatchMs:+(latency/frames).toFixed(3)});
    }
    return result;
  })()`);
  console.log("100 switches, 200 browser clicks, fallback and a single effects node verified");
  console.log("isolated benchmark",JSON.stringify(benchmark));
} finally {
  ws?.close();
  if (chrome.exitCode === null && chrome.signalCode === null) {
    chrome.kill();
    await new Promise(resolve=>chrome.once("exit",resolve));
  }
  await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:100});
}
