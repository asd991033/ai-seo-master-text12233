import { test } from "node:test";
import assert from "node:assert/strict";
import { markets } from "@/config/markets";
import { feedLanguage, normUrl, planFeeds, sourceBody } from "./gmc-plan";

const O = "https://www.kindmarkz.com";
test("Merchant Center：只幫還沒有資料來源的國家站建立 feed", () => {
  const ms = [markets.tw, markets.us, markets.at, markets.mo, markets.ar];
  const todo = planFeeds(ms, [
    // 同一個 feed 網址（寫法不同也算）
    { name: "a/1", fileInput: { fetchSettings: { fetchUri: "http://kindmarkz.com/us/feed/google.xml?x=1" } } },
    // 手動建立、同國家同語言
    { name: "a/2", primaryProductDataSource: { feedLabel: "TW", contentLanguage: "zh" } },
    // 同國家但語言不同：不算
    { name: "a/3", primaryProductDataSource: { countries: ["AT"], contentLanguage: "en" } },
  ], O);
  assert.deepEqual(todo.map((m) => m.code), ["at", "mo", "ar"]);
  assert.equal(normUrl("HTTPS://www.Kindmarkz.com/at/feed/google.xml/"), "kindmarkz.com/at/feed/google.xml");
  assert.equal(feedLanguage(markets.mo), "zh");
  const b = sourceBody(O, markets.at);
  assert.equal(b.fileInput.fetchSettings.fetchUri, "https://www.kindmarkz.com/at/feed/google.xml");
  assert.deepEqual(b.primaryProductDataSource, { feedLabel: "AT", contentLanguage: "de", countries: ["AT"] });
  assert.equal(sourceBody(O, markets.tw).fileInput.fetchSettings.fetchUri, "https://www.kindmarkz.com/feed/google.xml");
});
