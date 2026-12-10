import { test } from "node:test";
import assert from "node:assert/strict";
import { canOptimize, imgUrl, responsive } from "./img";

test("只縮站內商品圖與 HiCustom 圖片，其他原樣", () => {
  assert.ok(canOptimize("/lifestyle/HC-1.webp"));
  assert.ok(canOptimize("https://nimg5.hicustom.com/static/productDet2/A-1-29-1-1000-b.jpg"));
  assert.ok(!canOptimize("/files/uploads/x.png"));
  assert.ok(canOptimize("/files/designs/0123abcd.jpg"));
  assert.ok(!canOptimize("/files/designs/x.svg"));
  assert.ok(!canOptimize("https://evil.example.com/a.jpg"));
  assert.ok(!canOptimize("https://hicustom.com.evil.io/a.jpg"));
  assert.ok(!canOptimize("/brand/logo.svg"));
  assert.equal(imgUrl("/files/uploads/x.png", 256), "/files/uploads/x.png");
  assert.equal(imgUrl("/lifestyle/HC-1.webp", 256), "/_next/image?url=%2Flifestyle%2FHC-1.webp&w=256&q=75");
  assert.deepEqual(responsive("data:image/png;base64,AA", [256, 384]), { src: "data:image/png;base64,AA" });
  assert.match(responsive("/lifestyle/HC-1.webp", [256, 384]).srcSet!, /w=256&q=75 256w, .*w=384&q=75 384w$/);
});
