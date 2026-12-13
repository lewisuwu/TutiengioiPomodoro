// node --import tsx scripts/cursors.cjs
(async function copyFrames() {
  const fs = await import("node:fs");
  const { smallCursorFrames, largeCursorFrames } =
    await import("../src/components/cursorSizesV15.ts");
  const { companionCursorFrames } =
    await import("../src/components/companionCursorFrames.ts");
  fs.mkdirSync("public/cursors", { recursive: true });
  for (const [size, table] of [
    [48, smallCursorFrames],
    [64, companionCursorFrames],
    [80, largeCursorFrames],
  ])
    for (const [id, frames] of Object.entries(table))
      frames.forEach((value, i) => {
        const png = Buffer.from(
          value.split("base64,")[1].split(")")[0],
          "base64",
        );
        if (png.readUInt32BE(16) !== size || png.readUInt32BE(20) !== size)
          throw Error("PNG");
        fs.writeFileSync(
          "public/cursors/" + id + "-" + size + "-" + i + ".png",
          png,
        );
      });
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
