import { test } from "node:test";
import assert from "node:assert/strict";
import { hcText } from "./hc-text";

test("hcText turns CJK / math dashes into ASCII hyphen", () => {
  assert.equal(hcText("白鳥1丁目1−2 マンハイム"), "白鳥1丁目1-2 マンハイム");
  assert.equal(hcText("１－２－３"), "1-2-3");
  assert.equal(hcText("3‐4–5—6"), "3-4-5-6");
  assert.equal(hcText("2ー15ー3"), "2-15-3");
  assert.equal(hcText("コーポ101"), "コーポ101");
  assert.equal(hcText("  a　b  "), "a b");
  assert.equal(hcText(null), "");
});

test("emoji are removed before sending to HiCustom", async () => {
  const { noEmoji } = await import("./hc-text");
  assert.equal(noEmoji("謝謝😊 杯墊要2個❤️"), "謝謝 杯墊要2個");
  assert.equal(noEmoji("宜蘭市中山路1號"), "宜蘭市中山路1號");
  assert.equal(hcText("白鳥1丁目🏠1−2"), "白鳥1丁目1-2");
});
