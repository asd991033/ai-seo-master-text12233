import { test } from "node:test";
import assert from "node:assert/strict";
import { overseasBlocked } from "./overseas";

test("海外站下架陶瓷馬克杯，其他杯類與杯墊照常", () => {
  assert.ok(overseasBlocked("客製化環保陶瓷馬克杯", "陶瓷(ceramics)"));
  assert.ok(overseasBlocked("客製化11oz雙彩杯禮盒裝 （雙面）", "陶瓷(ceramics)"));
  assert.ok(overseasBlocked("客製化環保陶瓷咖啡杯", "陶瓷(ceramics)"));
  assert.ok(!overseasBlocked("客製化20oz隨行杯（單銀邊）", "不鏽鋼(stainless steel)"));
  assert.ok(!overseasBlocked("客製化陶瓷杯墊4片裝", "陶瓷(ceramics)"));
  assert.ok(!overseasBlocked("客製化聖誕陶瓷圓形掛件", "陶瓷(ceramics)"));
});
