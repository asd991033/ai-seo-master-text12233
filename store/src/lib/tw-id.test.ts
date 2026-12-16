import { test } from "node:test";
import assert from "node:assert/strict";
import { recipientName, normTwId, validCustomsId, validTaxId, validTwId } from "./tw-id";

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

test("送供應商的姓名不接身分證字號（物流不收含數字的姓名）", () => {
  assert.equal(recipientName("王小明", "a123456789"), "王小明");
  assert.equal(recipientName(" 王小明 ", null), "王小明");
  assert.equal(recipientName("王小明A123456789", null), "王小明");
  assert.equal(recipientName("王小明 ａ１２３４５６７８９", null), "王小明");
  assert.equal(recipientName("36胡哲瑄", null), "胡哲瑄");
  assert.equal(recipientName("Amy Chen", null), "Amy Chen");
  assert.equal(normTwId("a 123-456 789"), "A123456789");
});

test("公司收件：統一編號檢查碼，送供應商用公司名稱", () => {
  assert.equal(validTaxId("22099131"), true); // 台積電
  assert.equal(validTaxId("04595257"), true);
  assert.equal(validTaxId("10458575"), true); // 第 7 碼是 7
  assert.equal(validTaxId("22099132"), false);
  assert.equal(validTaxId("2209913"), false);
  assert.equal(validCustomsId("22099131"), true);
  assert.equal(validCustomsId("A123456789"), true);
  assert.equal(validCustomsId("12345678"), false);
  assert.equal(recipientName("王小明", "22099131", "台灣積體電路製造股份有限公司"), "台灣積體電路製造股份有限公司");
  assert.equal(recipientName("王小明", "A123456789", "某公司"), "王小明");
});
