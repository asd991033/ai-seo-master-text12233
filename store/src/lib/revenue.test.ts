import { test } from "node:test";
import assert from "node:assert/strict";
import { bucketKey, revenueSeries, toTwd } from "./revenue";

const at = (iso: string) => Date.parse(iso) / 1000;

test("依台灣時間切日、週（週一開始）、月", () => {
  // 台灣 12/20（週日）23:30 = UTC 15:30
  assert.equal(bucketKey(at("2026-12-20T15:30:00Z"), "day"), "2026-12-20");
  // 台灣 12/21 00:30 = UTC 12/20 16:30，算隔天
  assert.equal(bucketKey(at("2026-12-20T16:30:00Z"), "day"), "2026-12-21");
  assert.equal(bucketKey(at("2026-12-20T15:30:00Z"), "week"), "2026-12-14");
  assert.equal(bucketKey(at("2026-12-20T16:30:00Z"), "week"), "2026-12-21");
  assert.equal(bucketKey(at("2026-12-31T16:30:00Z"), "month"), "2027-01");
});

test("外幣換算台幣、扣掉退款，沒有營收的區間也列出", () => {
  assert.equal(toTwd(100, "TWD"), 100);
  assert.ok(Math.abs((toTwd(1, "USD") ?? 0) - 1 / 0.0313) < 1);
  assert.equal(toTwd(1, "XXX"), null);
  const now = at("2026-12-20T04:00:00Z");
  const rows = [
    { total: 1000, refundedAmount: null, currency: "TWD", paidAt: at("2026-12-20T01:00:00Z"), createdAt: 0 },
    { total: 500, refundedAmount: 200, currency: "TWD", paidAt: null, createdAt: at("2026-12-18T01:00:00Z") },
    { total: 9999, refundedAmount: null, currency: "TWD", paidAt: at("2026-11-01T01:00:00Z"), createdAt: 0 },
  ];
  const days = revenueSeries(rows, "day", now, 3);
  assert.deepEqual(days.map((d) => [d.key, d.twd, d.orders]), [["2026-12-18", 300, 1], ["2026-12-19", 0, 0], ["2026-12-20", 1000, 1]]);
  const months = revenueSeries(rows, "month", now, 2);
  assert.deepEqual(months.map((d) => [d.key, d.twd]), [["2026-11", 9999], ["2026-12", 1300]]);
  assert.equal(revenueSeries(rows, "week", now, 1)[0].label, "12/14–12/20");
});
