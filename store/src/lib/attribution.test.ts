import { test } from "node:test";
import assert from "node:assert/strict";
import { attributionFromRequest, fbcFromFbclid, fbcMatches, isProdHost, nextAttribution, parseAttribution, serializeAttribution, trackable } from "./attribution";

const T = 1_800_000_000;
test("落地時記下 utm 與廣告點擊代碼；有新的 utm 才覆蓋，第一次進站時間保留", () => {
  const a = nextAttribution(new URL("https://www.kindmarkz.com/designs?fbclid=test123&utm_source=fb&utm_medium=paid&utm_campaign=test"), "https://l.facebook.com/l.php?u=x", null, T)!;
  assert.equal(a.utm_source, "fb"); assert.equal(a.utm_medium, "paid"); assert.equal(a.utm_campaign, "test"); assert.equal(a.fbclid, "test123");
  assert.equal(a.landing, "/designs?fbclid=test123&utm_source=fb&utm_medium=paid&utm_campaign=test");
  assert.equal(a.referrer, "https://l.facebook.com/l.php");
  assert.equal(a.first, T);
  // 之後直接進站（沒有參數）：不覆蓋
  assert.equal(nextAttribution(new URL("https://www.kindmarkz.com/"), null, a, T + 100), null);
  // 站內換頁的 referer 是自己網域：不記
  const direct = nextAttribution(new URL("https://www.kindmarkz.com/"), "https://www.kindmarkz.com/x", null, T)!;
  assert.equal(direct.referrer, undefined); assert.equal(direct.utm_source, undefined);
  // 新的廣告點擊：覆蓋，但第一次進站時間不變
  const b = nextAttribution(new URL("https://www.kindmarkz.com/?gclid=G1&utm_source=google"), null, a, T + 500)!;
  assert.equal(b.gclid, "G1"); assert.equal(b.fbclid, undefined); assert.equal(b.first, T); assert.equal(b.ts, T + 500);
  assert.deepEqual(parseAttribution(serializeAttribution(b)), b);
  assert.equal(parseAttribution("%%%"), null);
});

test("_fbc 格式與比對", () => {
  assert.equal(fbcFromFbclid("abc", 1700000000000), "fb.1.1700000000000.abc");
  assert.ok(fbcMatches("fb.1.1700000000000.abc", "abc"));
  assert.ok(!fbcMatches("fb.1.1700000000000.abd", "abc"));
  assert.ok(!fbcMatches(undefined, "abc"));
});

test("下單時從 Cookie 取出來源欄位與網域；測試網域、測試單不送轉換", () => {
  const a = nextAttribution(new URL("https://www.kindmarkz.com/?utm_source=ig&utm_medium=paid&gbraid=GB"), null, null, T)!;
  const h = new Headers({ cookie: `x=1; km_attr=${encodeURIComponent(serializeAttribution(a))}`, host: "web-production-fc35b4b0.up.railway.app" });
  const r = attributionFromRequest(h);
  assert.equal(r.utmSource, "ig"); assert.equal(r.utmMedium, "paid"); assert.equal(r.gbraid, "GB"); assert.equal(r.firstSeenAt, T); assert.equal(r.gclid, null);
  assert.equal(r.sourceHost, "web-production-fc35b4b0.up.railway.app");
  assert.ok(isProdHost("www.kindmarkz.com") && isProdHost("kindmarkz.com:443") && !isProdHost("localhost") && !isProdHost(null));
  assert.ok(!trackable({ sourceHost: r.sourceHost }));
  assert.ok(trackable({ sourceHost: "www.kindmarkz.com" }));
  assert.ok(trackable({ sourceHost: null }), "舊訂單沒有網域照送");
  assert.ok(!trackable({ sourceHost: "www.kindmarkz.com", isTest: true }));
  assert.deepEqual(attributionFromRequest(new Headers()), { gclid: null, sourceHost: null });
});
