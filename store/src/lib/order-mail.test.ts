import { test } from "node:test";
import assert from "node:assert/strict";
import { linksMail, orderUrl, paidMail } from "./order-mail";

const o = { orderNo: "G1", accessKey: "k1", market: "tw", currency: "TWD", contactName: "小明", total: 1290, paid: true, createdAt: 1_800_000_000 };
test("付款確認信附上訂單專屬連結", () => {
  const m = paidMail(o, "https://x.test", "Kindmark");
  assert.equal(m.url, "https://x.test/orders/G1?key=k1");
  assert.match(m.subject, /付款成功/);
  assert.match(m.html, /G1/);
  assert.equal(orderUrl({ ...o, market: "fr" }, "https://x.test"), "https://x.test/fr/orders/G1?key=k1");
  const fr = paidMail({ ...o, market: "fr", currency: "EUR" }, "https://x.test", "Kindmark", (s) => `FR:${s}`);
  assert.match(fr.html, /FR:We have received your payment/);
});
test("訂單連結信：有訂單列出連結，沒有訂單寄說明", () => {
  const m = linksMail([o, { ...o, orderNo: "G2", accessKey: null, paid: false }], "zh-TW", "zh-TW", "https://x.test", "Kindmark");
  assert.match(m.html, /orders\/G1\?key=k1/);
  assert.match(m.html, /未付款/);
  const none = linksMail([], "en", "en-US", "https://x.test", "Kindmark");
  assert.match(none.text, /could not find any order/);
});
