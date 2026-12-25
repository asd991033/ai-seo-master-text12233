import { test } from "node:test";
import assert from "node:assert/strict";
import { payOptions } from "./pay-options";

test("付款方式：台灣以綠界為主、另有 Stripe 刷卡；其他市場只有 Stripe", () => {
  const keys = ["ECPAY_MERCHANT_ID", "ECPAY_HASH_KEY", "ECPAY_HASH_IV", "STRIPE_SECRET_KEY", "PAYPAL_CLIENT_ID", "PAYPAL_CLIENT_SECRET"];
  const old = keys.map((k) => process.env[k]);
  try {
    keys.forEach((k) => { process.env[k] = "x"; });
    assert.deepEqual(payOptions("ecpay", "TWD"), { main: "ecpay", card: true, paypal: true });
    assert.deepEqual(payOptions("stripe", "USD"), { main: "stripe", card: false, paypal: true });
    delete process.env.ECPAY_MERCHANT_ID;
    assert.deepEqual(payOptions("ecpay", "TWD"), { main: null, card: true, paypal: true });
    delete process.env.STRIPE_SECRET_KEY;
    assert.deepEqual(payOptions("stripe", "KES"), { main: null, card: false, paypal: false });
  } finally { keys.forEach((k, i) => { if (old[i] === undefined) delete process.env[k]; else process.env[k] = old[i]; }); }
});
