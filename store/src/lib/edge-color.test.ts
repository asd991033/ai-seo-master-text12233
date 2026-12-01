import { test } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { solidEdgeColor } from "./edge-color";

const square = (bg: { r: number; g: number; b: number; alpha?: number }, inner = { r: 255, g: 255, b: 255 }) =>
  sharp({ create: { width: 400, height: 400, channels: 4, background: { alpha: 1, ...bg } } })
    .composite([{ input: { create: { width: 200, height: 200, channels: 4, background: { ...inner, alpha: 1 } } }, top: 100, left: 100 }]).png().toBuffer();

test("藍底 Logo 回傳底色", async () => assert.equal(await solidEdgeColor(await square({ r: 10, g: 115, b: 145 })), "#0a7391"));
test("白底回傳 null", async () => assert.equal(await solidEdgeColor(await square({ r: 255, g: 255, b: 255 }, { r: 0, g: 0, b: 0 })), null));
test("透明底回傳 null", async () => assert.equal(await solidEdgeColor(await square({ r: 0, g: 0, b: 0, alpha: 0 })), null));
test("邊緣雜色（照片）回傳 null", async () => {
  const noise = Buffer.alloc(100 * 100 * 3); for (let i = 0; i < noise.length; i++) noise[i] = (i * 37) % 256;
  assert.equal(await solidEdgeColor(await sharp(noise, { raw: { width: 100, height: 100, channels: 3 } }).png().toBuffer()), null);
});
