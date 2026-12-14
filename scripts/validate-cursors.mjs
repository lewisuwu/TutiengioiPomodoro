import assert from "node:assert/strict";
import { mkdir, stat, writeFile } from "node:fs/promises";
import sharp from "sharp";

let sources;
let restored = 0;
async function restoreMissing(path, id, size, frame) {
  try {
    await stat(path);
    return;
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }

  if (!sources) {
    const { smallCursorFrames, largeCursorFrames } = await import("../src/components/cursorSizesV15.ts");
    const { companionCursorFrames } = await import("../src/components/companionCursorFrames.ts");
    sources = { 48: smallCursorFrames, 64: companionCursorFrames, 80: largeCursorFrames };
    await mkdir("public/cursors", { recursive: true });
  }

  const encoded = sources[size][id]?.[frame]?.split("base64,")[1]?.split(")")[0];
  assert(encoded, `Missing embedded PNG for ${path}`);
  try {
    await writeFile(path, Buffer.from(encoded, "base64"), { flag: "wx" });
    restored++;
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
  }
}

for (let id = 0; id < 27; id++) {
  for (const size of [48, 64, 80]) {
    for (let frame = 0; frame < 4; frame++) {
      const path = `public/cursors/${id}-${size}-${frame}.png`;
      await restoreMissing(path, id, size, frame);
      const image = sharp(path);
      const metadata = await image.metadata();
      assert.equal(metadata.format, "png", path);
      assert.equal(metadata.hasAlpha, true, path);
      const {data, info} = await image.raw().toBuffer({resolveWithObject:true});
      assert.equal(info.width, size, path);
      assert.equal(info.height, size, path);
      let visible = 0;
      let transparent = 0;
      for (let i = 3; i < data.length; i += 4) {
        if (data[i] > 0) visible++;
        else transparent++;
      }
      assert(visible >= 0.04 * size * size && transparent > 0, path);
    }
  }
}
console.log(`Restored ${restored} missing cursor PNGs.`);
console.log("324 cursor PNG: decode, dimensions and alpha verified.");
