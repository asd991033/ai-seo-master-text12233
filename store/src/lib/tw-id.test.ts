import { test } from "node:test";
import assert from "node:assert/strict";
import { nameWithId, normTwId, validTwId } from "./tw-id";

test("台灣身分證字號與居留證號檢查碼", () => {
  assert.equal(validTwId("A123456789"), true);
  assert.equal(validTwId("a123456789"), true);
  assert.equal(validTwId(" A12345 6789 "), true);
  assert.equal(validTwId("Ａ１２３４５６７８９"), true);
  assert.equal(validTwId("A123456788"), false);
  assert.equal(validTwId("A323456789"), false);
  assert.equal(validTwId("A12345678"), false);
  assert.equal(validTwId(""), false);
  assert.equal(validTwId("A800000014"), true); // 新式居留證
  assert.equal(validTwId("AA00000009"), true); // 舊式居留證
  assert.equal(validTwId("AA00000008"), false);
});

test("姓名後面接身分證字號", () => {
  assert.equal(nameWithId("王小明", "a123456789"), "王小明 A123456789");
  assert.equal(nameWithId(" 王小明 ", null), "王小明");
  assert.equal(nameWithId("王小明 A123456789", "A123456789"), "王小明 A123456789");
  assert.equal(normTwId("a 123-456 789"), "A123456789");
});
