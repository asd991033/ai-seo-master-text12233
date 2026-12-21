import { test } from "node:test";
import assert from "node:assert/strict";
import { markets } from "@/config/markets";
import { countryName, destinationList, isDestination, shippingTo } from "@/config/destinations";

test("任何站都能選寄到其他國家，運費換算成目前站的幣別", () => {
  // 自己國家：用站台設定
  assert.deepEqual(shippingTo("FR", markets.fr), { ...markets.fr.shipping });
  // 台灣站寄法國：法國站的 €6.99 換成台幣
  const twFr = shippingTo("FR", markets.tw)!;
  assert.equal(twFr.fee, Math.round((markets.fr.shipping.fee / markets.fr.rate) * markets.tw.rate));
  // 法國站寄斯洛維尼亞（沒有自己站台的歐盟國家）= 法國站同一套
  assert.deepEqual(shippingTo("SI", markets.fr), { fee: markets.fr.shipping.fee, freeOver: markets.fr.shipping.freeOver, days: "8–14" });
  // 有自己站台的國家（奧地利）：用奧地利站的運費
  assert.deepEqual(shippingTo("AT", markets.fr), { ...markets.at.shipping });
  // 法國站寄柬埔寨：用亞洲區美元運費換算成歐元
  const hk = shippingTo("KH", markets.fr)!;
  assert.ok(hk.fee > 5 && hk.fee < 12 && hk.days === "7–12");
  assert.equal(shippingTo("XX", markets.fr), null);
  assert.ok(isDestination("BR") && !isDestination("EU"));
  // 日本站：日圓沒有小數；法國站寄日本用日本站的運費換算
  assert.deepEqual(shippingTo("JP", markets.jp), { ...markets.jp.shipping });
  assert.ok(Number.isInteger(shippingTo("FR", markets.jp)!.fee));
  assert.equal(shippingTo("JP", markets.fr)!.days, markets.jp.shipping.days);
  assert.equal(countryName("JP", "zh-TW"), "日本");
  assert.equal(destinationList(markets.de)[0].code, "DE", "目前站的國家排第一");
});
