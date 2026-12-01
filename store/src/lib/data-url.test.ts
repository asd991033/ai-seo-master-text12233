import { test } from "node:test";
import assert from "node:assert/strict";
import { parseDataUrl } from "./data-url";

const PNG = { "image/png": ".png" };

test("解析一般 data URL", () => {
  const r = parseDataUrl(`data:image/png;base64,${Buffer.from("hello").toString("base64")}`, PNG);
  assert.equal(r?.ext, ".png");
  assert.equal(r?.data.toString(), "hello");
});
test("不允許的型別、格式錯誤、非 base64 字元都拒絕", () => {
  assert.equal(parseDataUrl("data:image/gif;base64,AAAA", PNG), null);
  assert.equal(parseDataUrl("data:image/png,AAAA", PNG), null);
  assert.equal(parseDataUrl("data:image/png;base64,AA<script>", PNG), null);
  assert.equal(parseDataUrl("data:image/png;base64,", PNG), null);
});
test("數十 MB 的印刷檔不會超出堆疊", () => {
  const big = "data:image/png;base64," + "A".repeat(60 * 1024 * 1024);
  const r = parseDataUrl(big, PNG);
  assert.ok(r && r.data.length > 40 * 1024 * 1024);
});
