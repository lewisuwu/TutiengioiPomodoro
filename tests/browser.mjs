import { mkdirSync } from "node:fs";
import launch from "@sparticuz/chromium";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
export async function browserQA(base, password) {
  assert.equal(base, "http://127.0.0.1:3216");
  mkdirSync("../V16-PREVIEW", { recursive: true });
  const browser = await chromium.launch({
    args: [...launch.args, "--disable-gpu", "--disable-software-rasterizer"],
    executablePath: await launch.executablePath(),
  });
  try {
    const p = await browser.newPage({ viewport: { width: 1440, height: 960 } });
    p.setDefaultTimeout(24000);
    const shot = async (n) => {
      await p.waitForTimeout(380);
      await p.screenshot({ path: "../V16-PREVIEW/" + n + ".jpg", quality: 88 });
    };
    p.on("pageerror", (e) =>
      console.log("PAGE ERROR", e.message.slice(0, 155)),
    );
    p.on("console", (m) => {
      if (m.type() === "error") console.log("console", m.text().slice(0, 100));
    });
    let requests = 0;
    p.on("request", (r) => {
      if (r.url().includes("cultivation/breakthrough")) requests++;
    });
    await p.goto(base, { waitUntil: "domcontentloaded" });
    await p.click("#tab-auth-login");
    await p.fill("#login-username", "lewis");
    await p.fill("#login-password", password);
    await p.click("[aria-controls=login-password]");
    assert.equal(await p.getAttribute("#login-password", "type"), "text");
    await p.click("[aria-controls=login-password]");
    await p.click("#btn-submit-login");
    await p.waitForSelector("#nav-tab-thiendao");
    await p.waitForTimeout(1250);
    console.log(
      "login ok",
      await p.evaluate(() => [
        matchMedia("(hover:hover) and (pointer:fine)").matches,
        document.body.scrollWidth,
      ]),
    );
    await shot("01-Hero");
    await p.reload();
    await p.waitForSelector("#btn-start-session");
    console.log(
      "load",
      await p.evaluate(
        () => performance.getEntriesByType("navigation")[0].duration,
      ),
    );
    await p.waitForTimeout(800);
    await p
      .locator("#timer-display")
      .evaluate((el) => el.scrollIntoView({ block: "center" }));
    await shot("02-Pomodoro");
    const panel = async (i) => {
      await p.click('[data-panel="' + i + '"]');
      await p.waitForSelector(".atlas16[open]");
    };
    const close = async () => {
      await p.keyboard.press("Escape");
      await p.waitForSelector(".atlas16[open]", { state: "hidden" });
    };
    for (let i of [0, 1, 2, 3, 4, 5, 6]) {
      await panel(i);
      await shot(
        "0" +
          (3 + i) +
          "-" +
          [
            "Tien-do",
            "Dong-phu",
            "Phap-bao",
            "Dong-hanh",
            "Hoc-phu",
            "Thien-am",
            "Thien-kiep",
          ][i],
      );
      await close();
    }
    await p.click("#nav-tab-thiendao");
    await shot("10-Thien-Dao");
    await p.click("#nav-tab-altar");
    await p.setViewportSize({ width: 390, height: 844 });
    await p.evaluate(() => scrollTo(0, 0));
    await shot("11-Mobile");
    console.log(
      "width",
      await p.evaluate(() => [
        document.body.scrollWidth,
        document.documentElement.scrollWidth,
      ]),
    );
    await p.setViewportSize({ width: 1366, height: 768 });
    await panel(3);
    await p.locator(".size16").scrollIntoViewIfNeeded();
    await shot("19-Cursor-48-64-80");
    await p.click(".atlas16 .cursor-collection summary");
    const tested = await p.evaluate(async () => {
      const buttons = Array.from(
          document.querySelectorAll(".atlas16 .cursor-collection button"),
        ),
        select = document.querySelector(".atlas16 .surface select");
      let passed = 0,
        bad = [],
        lat = [];
      for (let size of [48, 64, 80]) {
        select.value = String(size);
        select.dispatchEvent(new Event("change", { bubbles: true }));
        for (let i = 0; i < buttons.length; i++) {
          const btn = buttons[i];
          btn.click();
          const css = getComputedStyle(btn).cursor;
          const t = performance.now();
          btn.dispatchEvent(
            new PointerEvent("pointerdown", {
              pointerType: "mouse",
              bubbles: true,
              button: 0,
            }),
          );
          const hit = getComputedStyle(btn).cursor;
          lat.push(performance.now() - t);
          if (
            css.includes("-" + size + "-0.png") &&
            css.includes(" " + size / 2 + " " + size / 2) &&
            hit.includes("-" + size + "-1.png")
          )
            passed++;
          else if (bad.length < 2)
            bad.push([size, i, css.slice(0, 110), hit.slice(0, 110)]);
        }
      }
      lat.sort((a, b) => a - b);
      return { passed, bad, p50: lat[40], p95: lat[76] };
    });
    console.log("cursor", tested);
    await p.waitForTimeout(1000);
    console.log(
      "current",
      await p.evaluate(() =>
        getComputedStyle(document.body).cursor.slice(0, 125),
      ),
    );
    await close();
    for (const [zone, name] of [
      [8, "12-Than-Long"],
      [10, "13-Thien-Mon"],
      [7, "14-Van-Kiem"],
      [4, "15-Tam-Ma"],
      [0, "16-That-Bai"],
    ]) {
      await panel(6);
      if (zone) await p.selectOption(".atlas16 select", String(zone));
      await p
        .getByText(zone ? "Xem thành công" : "Xem thất bại", { exact: true })
        .last()
        .click();
      await p.waitForSelector(".tribulation-backdrop .film16");
      await p.waitForTimeout(zone ? 1100 : 600);
      await shot(name);
      await p.click(".tribulation-backdrop .v15-skip");
      await shot(name + "-ket-qua");
      await p.keyboard.press("Escape");
      await p.waitForSelector(".tribulation-backdrop", { state: "hidden" });
    }
    console.log("gallery requests", requests);
    assert.equal(tested.passed, 81);
    assert.equal(requests, 0);
    const perf = async (name) => {
      const v = await p.evaluate(async () => {
        let start = performance.now(),
          times = [],
          last = start;
        return new Promise((resolve) => {
          function step(t) {
            if (t > last) times.push(t - last);
            last = t;
            if (t - start < 1800) return requestAnimationFrame(step);
            resolve([
              Math.round((times.length * 10000) / (t - start)) / 10,
              Math.round(((t - start) * 10) / times.length) / 10,
              Math.round(performance.memory.usedJSHeapSize / 1048576),
            ]);
          }
          requestAnimationFrame(step);
        });
      });
      console.log(name, JSON.stringify(v));
    };
    for (const level of ["low", "medium", "high", "ultra"]) {
      await panel(6);
      await p.locator(".atlas16 select").nth(1).selectOption(level);
      await close();
      await perf(level + " idle");
      await panel(6);
      await p.locator(".atlas16 select").first().selectOption("8");
      await p.getByText("Xem thành công", { exact: true }).last().click();
      await p.waitForSelector(".tribulation-backdrop .film16");
      await perf(level + " cinema");
      await p.click(".tribulation-backdrop .v15-skip");
      await p.keyboard.press("Escape");
      await p.waitForSelector(".tribulation-backdrop", { state: "hidden" });
    }
    for (const n of [1, 2, 3, 5, 6, 9]) {
      await panel(6);
      await p.locator(".atlas16 select").first().selectOption(String(n));
      await p.getByText("Xem thành công", { exact: true }).last().click();
      await p.waitForSelector(".tribulation-backdrop .film16");
      await p.waitForTimeout(340);
      await p.click(".tribulation-backdrop .v15-skip");
      await p.keyboard.press("Escape");
      await p.waitForSelector(".tribulation-backdrop", { state: "hidden" });
    }
    console.log("10 major previews, requests", requests);
    assert.equal(requests, 0);
    await panel(4);
    await p.fill('[name="subject"]', "Cấu trúc dữ liệu");
    await p.getByText("Thêm môn", { exact: true }).click();
    await p.fill('[name="name"]', "Thi Giải tích");
    await p.fill('[name="date"]', "2027-01-01");
    await p.getByText("Thêm lịch", { exact: true }).click();
    await p.click(".atlas16 .heat16 button");
    await close();
    await p.click("#btn-start-session");
    await p.waitForSelector("#pause16:enabled");
    await p.click("#pause16");
    await p.waitForSelector("#pause16:has-text('Tiếp tục')");
    const timer = await p.innerText("#timer-display");
    await p.reload({ waitUntil: "domcontentloaded" });
    await p.waitForSelector("#pause16:has-text('Tiếp tục')");
    await p.waitForTimeout(1200);
    assert.equal(await p.innerText("#timer-display"), timer);
    await panel(4);
    assert((await p.innerText(".atlas16")).includes("Thi Giải tích"));
    assert((await p.innerText(".atlas16")).includes("Cấu trúc dữ liệu"));
    await close();
    await p.click("#pause16");
    await p.waitForSelector("#pause16:has-text('Tạm dừng')");
    await p.click("#btn-toggle-zen-mode");
    await p.waitForSelector(".zen-focus-mode");
    await p.keyboard.press("Escape");
    await p.waitForSelector(".zen-focus-mode", { state: "detached" });
    await p.click("#btn-cancel-session");
    await p.click("#confirm-stop");
    await p.waitForSelector("#btn-start-session");
    console.log("PASS school, pause/reload/resume/zen/escape/cancel");
    for (const width of [320, 390, 768, 1024, 1366]) {
      await p.setViewportSize({ width, height: 900 });
      let worst = 0;
      for (const i of [0, 1, 2, 3, 4, 5, 6]) {
        await panel(i);
        const w = await p.evaluate(() => {
          const el = document.querySelector(".atlas16");
          return Math.max(
            document.documentElement.scrollWidth - innerWidth,
            el.scrollWidth - el.clientWidth,
          );
        });
        worst = Math.max(worst, w);
        await close();
      }
      console.log("width", width, "max overflow", worst);
    }
    await panel(1);
    await p.locator(".atlas16 select").first().selectOption("land1");
    await p.waitForTimeout(1750);
    await p.getByText("Ngắm cảnh", { exact: true }).click();
    await shot("17-Truc-Lam");
    await p.keyboard.press("Escape");
    await p.click("#btn-ribbon-breakthrough");
    await p.click("#btn-breakthrough-confirm");
    await p.waitForSelector(
      ".tribulation-backdrop:is(.phase-success,.phase-fail)",
    );
    await p.click(".tribulation-backdrop .v15-skip");
    await shot("18-Dot-pha-may-chu");
    await p.keyboard.press("Escape");
    console.log("POST after real attempt", requests);
    assert.equal(requests, 1);
    await p.click("#btn-quick-theme");
    await p.locator(".theme-popover-item:not(.is-active)").first().click();
    await p.waitForTimeout(850);
    await p.click("#nav-tab-settings");
    console.log("frame",await p.evaluate(()=>getComputedStyle(document.body).cursor.slice(0,100)))
    await p.waitForFunction(()=>getComputedStyle(document.body).cursor.includes("-80-0.png"),null,{timeout:4000});
    await p.reload({ waitUntil: "domcontentloaded" });
    await p.waitForSelector("#btn-start-session");
    console.log("frame",await p.evaluate(()=>getComputedStyle(document.body).cursor.slice(0,100)))
    await p.waitForFunction(()=>getComputedStyle(document.body).cursor.includes("-80-0.png"),null,{timeout:4000});
    await panel(4);
    assert.equal(
      await p
        .locator("input[name=subject]")
        .evaluate((el) => getComputedStyle(el).cursor),
      "text",
    );
    await close();
    await panel(1);
    await p.getByText("Chuyển động", { exact: true }).click();
    await close();
    await panel(6);
    await p.getByText("Xem thành công", { exact: true }).last().click();
    await p.waitForSelector("#btn-breakthrough-done-ok");
    assert.equal(
      await p.locator(".tribulation-backdrop canvas.film16").count(),
      0,
    );
    await p.keyboard.press("Escape");
    console.log(
      "PASS theme, cursor persistence, text field, reduced animation",
    );
    await p.click("#nav-tab-altar");
    await p.click("#btn-start-session");
    await p.waitForSelector("#pause16:enabled");
    await p.context().setOffline(true);
    await p.waitForTimeout(550);
    await p.context().setOffline(false);
    await p.reload({ waitUntil: "domcontentloaded" });
    await p.waitForSelector("#pause16");
    await p.click("#btn-cancel-session");
    await p.click("#confirm-stop");
    await p.waitForSelector("#btn-start-session");
    console.log("PASS brief offline/reconnect/reload");
  } finally {
    await browser.close();
  }
}
