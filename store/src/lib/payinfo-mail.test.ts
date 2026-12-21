import { test } from "node:test";
import assert from "node:assert/strict";
import { payInfoOf } from "./ecpay";
import { payInfoMail, payInfoRows } from "./payinfo-mail";

test("綠界取號結果：ATM、超商代碼、條碼；失敗不記", () => {
  assert.deepEqual(payInfoOf({ RtnCode: "2", PaymentType: "ATM_TAISHIN", BankCode: "812", vAccount: "9103522175887271", ExpireDate: "2026/12/05", TradeAmt: "1290" }), { kind: "atm", bankCode: "812", account: "9103522175887271", expire: "2026/12/05", amount: 1290 });
  assert.deepEqual(payInfoOf({ RtnCode: "10100073", PaymentType: "CVS_CVS", PaymentNo: "LLL22251222", ExpireDate: "2026/12/09 20:23:59", TradeAmt: "500" }), { kind: "cvs", code: "LLL22251222", expire: "2026/12/09 20:23:59", amount: 500 });
  assert.equal(payInfoOf({ RtnCode: "10100073", PaymentType: "BARCODE_BARCODE", Barcode1: "A", Barcode2: "B", Barcode3: "C" })?.kind, "barcode");
  assert.equal(payInfoOf({ RtnCode: "0", PaymentType: "ATM_TAISHIN", vAccount: "1" }), null);
  assert.equal(payInfoOf({ RtnCode: "1", PaymentType: "Credit_CreditCard" }), null);
  assert.equal(payInfoOf({ RtnCode: "10100073", PaymentType: "CVS_CVS", PaymentNo: "X1", MerchantTradeNo: "G20261221123456ABCDE" })?.tradeNo, "G20261221123456ABCDE");
});

test("繳費資訊信與訂單頁欄位", () => {
  const info = { kind: "atm" as const, bankCode: "812", account: "9103522175887271", expire: "2026/12/05", amount: 1290 };
  const rows = payInfoRows(info, 1290, "TWD", "zh");
  assert.deepEqual(rows.map((r) => r[0]), ["銀行代碼", "轉帳帳號", "應繳金額", "繳費期限"]);
  assert.match(rows[2][1], /1,290/);
  const m = payInfoMail({ orderNo: "G1", accessKey: "k1", market: "tw", currency: "TWD", contactName: "小明", total: 1290, payInfo: info }, "https://x.test", "Kindmark");
  assert.equal(m.url, "https://x.test/orders/G1?key=k1");
  assert.match(m.html, /9103522175887271/);
  assert.match(m.subject, /繳費資訊/);
  assert.match(m.text, /繳費期限: 2026\/12\/05/);
});
