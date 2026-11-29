import { test } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { removeWhiteBackground } from "./white-bg";

const px = async (png: Buffer, x: number, y: number) => {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const i = (y * info.width + x) * 4;
  return [data[i], data[i + 1], data[i + 2], data[i + 3]];
};

test("white-background logo: outside becomes transparent, enclosed white stays", async () => {
  // 白底上一個紅色圓環，圓環中間是白色（被包住，應保留）
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" fill="#ffffff"/><circle cx="100" cy="100" r="70" fill="none" stroke="#cc1111" stroke-width="24"/></svg>`;
  const src = await sharp(Buffer.from(svg)).jpeg({ quality: 90 }).toBuffer();
  const out = await removeWhiteBackground(src);
  assert.ok(out, "should process a white-background image");
  assert.equal((await px(out!, 2, 2))[3], 0, "corner transparent");
  assert.equal((await px(out!, 100, 100))[3], 255, "enclosed white kept");
  assert.equal((await px(out!, 100, 30))[3], 255, "ring kept");
});

test("photo with a coloured background is left alone", async () => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" fill="#88aacc"/><circle cx="100" cy="100" r="50" fill="#ffffff"/></svg>`;
  assert.equal(await removeWhiteBackground(await sharp(Buffer.from(svg)).png().toBuffer()), null);
});

test("already transparent PNG is left alone", async () => {
  const png = await sharp({ create: { width: 100, height: 100, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer();
  assert.equal(await removeWhiteBackground(png), null);
});
