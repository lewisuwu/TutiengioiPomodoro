// Copy to a QA directory with playwright-core installed; run via local-integration.mjs.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";

export async function browserQA(base, password, ordinary) {
  assert.equal(base, "http://127.0.0.1:3216");
  const browser=await chromium.launch({
    executablePath: process.env.CHROMIUM,
    args:["--no-sandbox","--disable-dev-shm-usage",
      "--blink-settings=primaryPointerType=4,availablePointerTypes=4,primaryHoverType=2,availableHoverTypes=2"],
  });
  try {
    for(const [credentials, master] of [[{username:"lewis",password},true],[ordinary,false]]){
      const page=await browser.newPage({viewport:{width:1366,height:900}});
      await page.goto(base);
      const result=await page.request.post(base+"/api/auth/login",{data:credentials});
      assert.equal(result.status(),200);
      await page.reload();
      await page.locator(".tools16").waitFor();
      for(const width of [1366,390]){
        await page.setViewportSize({width,height:900});
        const gallery=page.locator('[data-panel="6"]');
        const scenic=page.getByRole("button",{name:"Ngắm cảnh",exact:true});
        if (master) {
          await gallery.waitFor();
          await gallery.click();
          await page.getByRole("button",{name:"Xem thành công",exact:true}).waitFor();
          await page.keyboard.press("Escape");
          await scenic.click();
          await page.locator(".scenic16").waitFor({state:"attached"});
          await page.locator(".scenic-toggle").click();
          await page.locator(".scenic16").waitFor({state:"detached"});
        } else {
          assert.equal(await gallery.count(),0);
          assert.equal(await scenic.count(),0);
        }
        await page.locator('[data-panel="0"]').click();
        assert.equal(await page.getByRole("button",{name:"Xem thiên kiếp",exact:true}).count(),master?1:0);
        await page.keyboard.press("Escape");
      }
      if(master){
        await page.setViewportSize({width:1366,height:900});
        await page.locator('[data-panel="3"]').click();
        for(const size of [48,64,80]){
          await page.locator(".size16 button").filter({hasText:size+" px"}).click();
          await page.waitForFunction(n=>getComputedStyle(document.body).cursor.includes("-"+n+"-0.png"),size);
        }
        await page.keyboard.press("Escape");
        await page.locator("#btn-start-session").click();
        await page.waitForFunction(()=>!!document.querySelector("#btn-pause-session, #btn-cancel-session") || /24:5[0-9]/.test(document.querySelector("#timer-display")?.textContent || ""));
        assert((await page.request.get(base+"/api/auth/me")).ok());
      }
      await page.close();
    }
    console.log("PASS desktop/mobile admin presentation, ordinary account hidden, three sizes and start Pomodoro");
  } finally {
    await browser.close();
  }
}
