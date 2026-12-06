import { test } from "node:test";
import assert from "node:assert/strict";
import { parseTwAddress } from "./tw-address";

const has = (v: unknown, want: Record<string, string>) => {
  assert.ok(v, "應該拆得出來");
  for (const [k, x] of Object.entries(want)) assert.equal((v as Record<string, string>)[k], x, k);
};

test("標準格式（沒寫郵遞區號時自動補上）", () => assert.deepEqual(parseTwAddress("台北市信義區市府路1號"), { postcode: "110", region: "TPE", city: "信義區", street: "市府路1號" }));
test("郵遞區號＋臺＋空白", () => has(parseTwAddress("110 臺北市 信義區 市府路1號"), { postcode: "110", region: "TPE", city: "信義區" }));
test("台灣開頭、舊縣名", () => has(parseTwAddress("台灣台北縣板橋區縣民大道1號"), { region: "NWT", city: "板橋區", street: "縣民大道1號" }));
test("沒寫縣、只寫縣轄市", () => has(parseTwAddress("彰化市中山路二段1號"), { region: "CHA", city: "彰化市", street: "中山路二段1號" }));
test("縣＋縣轄市", () => has(parseTwAddress("彰化縣彰化市中山路1號"), { region: "CHA", city: "彰化市" }));
test("同名的區用郵遞區號分辨", () => {
  has(parseTwAddress("東區光復路1號", "300"), { region: "HSZ", city: "東區" });
  has(parseTwAddress("東區光復路1號", "600"), { region: "CYI", city: "東區" });
  has(parseTwAddress("東區光復路1號", "401"), { region: "TXG", city: "東區" });
  assert.equal(parseTwAddress("東區光復路1號"), null);
});
test("只寫路名時用郵遞區號反查", () => has(parseTwAddress("中山路100號", "500"), { region: "CHA", city: "彰化市", street: "中山路100號" }));
test("寫了縣但沒寫鄉鎮時用郵遞區號", () => has(parseTwAddress("彰化縣中山路100號", "500"), { region: "CHA", city: "彰化市", street: "中山路100號" }));
test("縣市和郵遞區號矛盾時不亂猜", () => assert.equal(parseTwAddress("台北市中山路100號", "500"), null));
test("無法判斷", () => assert.equal(parseTwAddress("中山路100號"), null));
