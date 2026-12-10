import { test } from "node:test";
import assert from "node:assert/strict";
import { accountMail } from "./account-mail";

test("account mails: reset and link, local language with English fallback", () => {
  const r = accountMail("reset", { locale: "zh-TW", lang: "zh-TW", name: "王小明", url: "https://x.test/reset?token=abc", brand: "Kindmark" });
  assert.match(r.subject, /重設/);
  assert.match(r.html, /reset\?token=abc/);
  assert.match(r.text, /1 小時/);
  const l = accountMail("link", { locale: "en", lang: "en-US", name: "Sam", url: "https://x.test/account/link?token=t", brand: "Kindmark", count: 2 });
  assert.match(l.text, /2 orders/);
  assert.match(l.html, /account\/link\?token=t/);
  const j = accountMail("link", { locale: "ja", lang: "ja-JP", name: "太郎", url: "https://x.test/jp/account/link?token=t", brand: "Kindmark", count: 3 });
  assert.match(j.text, /3件/);
  const fr = accountMail("reset", { locale: "fr", lang: "fr-FR", name: "Léa", url: "u", brand: "Kindmark" });
  assert.match(fr.subject, /Réinitialisez/);
  const ar = accountMail("reset", { locale: "ar", lang: "ar", name: "A", url: "u", brand: "Kindmark" });
  assert.match(ar.subject, /Reset your/);
  assert.doesNotMatch(accountMail("reset", { locale: "en", lang: "en", name: "<b>x</b>", url: "u", brand: "K" }).html, /<b>x<\/b>/);
});
