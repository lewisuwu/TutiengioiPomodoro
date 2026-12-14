import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { gallery, accessible } from "../src/components/gallery";
import { framesFor } from "../src/components/cursor16";
import { adapt, totals } from "../src/lib/study16";
import {
  REALMS,
  getVietnamDateKey,
  calculateFocusExp,
  getNextRealm,
} from "../src/lib/realms";
import {
  smallCursorFrames,
  largeCursorFrames,
} from "../src/components/cursorSizesV15";
import { companionCursorFrames } from "../src/components/companionCursorFrames";

test("V15 gallery unlock thresholds and reserved account", () => {
  assert.equal(gallery.length, 27);
  assert.equal(new Set(gallery.map((x) => x.art)).size, 27);
  const hours = [
    0, 2, 6, 9, 1, 12, 15, 18, 24, 30, 36, 45, 50, 60, 70, 80, 90, 100, 8, 16,
    3, 110, 28, 42, 5, 65, 13,
  ];
  hours.forEach((v, i) => {
    const id = "chibi" + i;
    assert(accessible(id, 0, true));
    assert(accessible(id, v * 60, false));
    assert(!accessible(id, v * 60 - 1, false));
  });
  assert(!accessible("chibi27", 99999, true));
});
test("companion cards retain stable art identities after unlock sorting", () => {
  const ids = gallery.map(({ art }) => art);
  assert.equal(new Set(ids).size, 27);
  for (let id = 0; id < 27; id++) assert(ids.includes(`chibi${id}`));
});
for (const { art } of gallery)
  for (const size of [48, 64, 80]) {
    test(art + " " + size + " px · 4 frames", async () => {
      const id = Number(art.slice(5));
      const original = (
        size === 48
          ? smallCursorFrames
          : size === 64
            ? companionCursorFrames
            : largeCursorFrames
      )[id];
      const frames = framesFor(art, String(size));
      assert.equal(frames.length, 4);
      for (const [index, { url, point }] of frames.entries()) {
        const png = await readFile("public" + url);
        assert.deepEqual(
          png,
          Buffer.from(
            original[index].split("base64,")[1].split(")")[0],
            "base64",
          ),
        );
        const { data, info } = await sharp(png)
          .ensureAlpha()
          .raw()
          .toBuffer({ resolveWithObject: true });
        assert.equal(info.width, size);
        assert.equal(info.height, size);
        assert.equal(point, size / 2);
        const alpha = data.filter((_, i) => i % 4 === 3);
        assert(alpha.some((x) => x === 0));
        assert(alpha.some((x) => x > 230));
      }
    });
  }
test("46 levels, 10 landscapes and five retreats", async () => {
  assert.equal(REALMS.length, 46);
  assert.equal(new Set(REALMS.map((r) => r.majorIndex)).size, 10);
  for (const r of REALMS)
    assert.equal(getNextRealm(r.level - 1)?.level, r.level);
  for (const [prefix, count] of [
    ["realm", 10],
    ["retreat", 4],
  ] as const)
    for (let i = 1; i <= count; i++)
      assert(
        (
          await sharp(
            "public/images/realms/" + prefix + "-" + i + ".webp",
          ).metadata()
        ).width! >= 760,
      );
  assert.equal(calculateFocusExp(15), 50);
  assert.equal(calculateFocusExp(30), 100);
});
test("Vietnam calendar and credited minutes", () => {
  const today = getVietnamDateKey(new Date("2026-12-13T17:00:00Z"));
  assert.equal(today, "2026-12-14");
  const t = totals(
    [today, "2026-12-13", "2026-11-30", "2025-12-31"].map((date, i) => ({
      date,
      id: String(i),
      code: i ? "course" : null,
      minutes: 25,
      art: "chibi2",
    })),
    today,
  );
  assert.deepEqual(t.periods, [25, 25, 50, 75]);
  assert.equal(t.subjects.course, 75);
  assert.equal(t.friends.chibi2, 100);
});
test("adaptive quality avoids single-sample oscillation", () => {
  assert.deepEqual(adapt(2, 26, 0), [2, -1]);
  assert.deepEqual(adapt(2, 27, -1), [1, 0]);
  assert.deepEqual(adapt(1, 59, 3), [1, 4]);
  assert.deepEqual(adapt(1, 60, 4), [2, 0]);
  assert.deepEqual(adapt(1, 46, -1), [1, 0]);
});
