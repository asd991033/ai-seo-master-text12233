import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanLinks } from "./assistant/links";

test("removes invented payment links but keeps tool and safe site links", () => {
  const seen = JSON.stringify({ url: "/api/ecpay/pay?orderNo=G1&key=k", tracking_url: "https://t.cat.com.tw/x?n=1" });
  const t = "[立即付款](https://www.kindmark.com/checkout/pay/G1) 或 [付款](/checkout/pay/G1)\n[常見問題](/faq) [商品](/products/hc-1)\n追蹤 https://t.cat.com.tw/x?n=1 假的 https://evil.example/x\n[付](/api/ecpay/pay?orderNo=G1&key=k)";
  const out = cleanLinks(t, seen);
  assert.ok(!out.includes("kindmark.com/checkout"));
  assert.ok(!out.includes("(/checkout/pay/G1)"));
  assert.ok(out.includes("立即付款") && out.includes("[常見問題](/faq)") && out.includes("[商品](/products/hc-1)"));
  assert.ok(out.includes("https://t.cat.com.tw/x?n=1") && !out.includes("evil.example"));
  assert.ok(out.includes("[付](/api/ecpay/pay?orderNo=G1&key=k)"));
});
