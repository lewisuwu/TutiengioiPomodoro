import assert from "node:assert/strict";
import sharp from "sharp";

for (let id = 0; id < 27; id++) {
  for (const size of [48, 64, 80]) {
    for (let frame = 0; frame < 4; frame++) {
      const path = `public/cursors/${id}-${size}-${frame}.png`;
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
console.log("324 cursor PNG: decode, dimensions and alpha verified.");
