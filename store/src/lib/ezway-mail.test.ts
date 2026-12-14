import { test } from "node:test";
import assert from "node:assert/strict";
import { ezwayAlertMail, ezwayMail, needsEzway } from "./ezway-mail";

const o = { orderNo: "G1", accessKey: "k1", market: "tw", country: "TW", contactName: "王小明", contactPhone: "0912345678", contactEmail: "a@b.tw", supplierOrderId: "O1", trackingNo: "SF123", trackingCarrier: "顺丰" };

test("EZ WAY applies only to TW orders shipped by the supplier", () => {
  assert.equal(needsEzway(o), true);
  assert.equal(needsEzway({ ...o, country: "US" }), false);
  assert.equal(needsEzway({ ...o, supplierOrderId: null }), false);
});

test("EZ WAY customer mail has steps, phone and the order link", () => {
  const n = ezwayMail(o, "https://x.tw", "Kindmark", "notice");
  assert.match(n.subject, /EZ WAY/);
  assert.match(n.html, /易利委/);
  assert.match(n.html, /申報相符/);
  assert.match(n.text, /0912345678/);
  assert.equal(n.url, "https://x.tw/orders/G1?key=k1#ezway");
  assert.match(ezwayMail(o, "https://x.tw", "Kindmark", "remind").subject, /提醒/);
});

test("EZ WAY store alert lists orders with contact and admin link", () => {
  const m = ezwayAlertMail([{ ...o, id: 7, ezwayMailAt: 1 }], "https://x.tw");
  assert.match(m.subject, /1 張/);
  assert.match(m.text, /0912345678/);
  assert.match(m.html, /\/admin\/orders\/7/);
});
