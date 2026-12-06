import { test } from "node:test";
import assert from "node:assert/strict";
import { paypalSupports, paypalValue } from "./paypal";

test("PayPal 金額字串：沒有小數的幣別取整數，其他兩位小數", () => {
  assert.equal(paypalValue(1023, "TWD"), "1023");
  assert.equal(paypalValue(4999.6, "JPY"), "5000");
  assert.equal(paypalValue(16.8, "USD"), "16.80");
  assert.equal(paypalValue(336.2, "eur"), "336.20");
});

test("PayPal 只開放它能收的幣別", () => {
  for (const c of ["USD", "EUR", "GBP", "TWD", "JPY", "HKD", "AUD"]) assert.ok(paypalSupports(c), c);
  for (const c of ["KRW", "AED", "SAR", "IDR", "VND", "ZAR", "CLP", "BRL", "MYR", "INR"]) assert.ok(!paypalSupports(c), c);
});
