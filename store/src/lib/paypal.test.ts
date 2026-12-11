import { test } from "node:test";
import assert from "node:assert/strict";
import { paypalAmountMatches, paypalSupports, paypalValue } from "./paypal";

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

test("paypal amount match compares numbers, not strings", () => {
  assert.equal(paypalAmountMatches("349.00", 349, "TWD"), true);
  assert.equal(paypalAmountMatches("349", 349, "TWD"), true);
  assert.equal(paypalAmountMatches("16.80", 16.8, "USD"), true);
  assert.equal(paypalAmountMatches("348.00", 349, "TWD"), false);
  assert.equal(paypalAmountMatches("16.79", 16.8, "USD"), false);
  assert.equal(paypalAmountMatches("abc", 349, "TWD"), false);
});
