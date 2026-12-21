import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanLinks, claimsHandoff, claimsNewImage, claimsPending, customerScript, stripProgressNotes, wrongLanguage } from "./assistant/links";

test("removes invented payment links but keeps tool and safe site links", () => {
  const seen = JSON.stringify({ url: "/api/ecpay/pay?orderNo=G1&key=k", tracking_url: "https://t.cat.com.tw/x?n=1" });
  const t = "[立即付款](https://www.kindmark.com/checkout/pay/G1) 或 [付款](/checkout/pay/G1)\n[常見問題](/guide#faq) [商品](/products/hc-1)\n追蹤 https://t.cat.com.tw/x?n=1 假的 https://evil.example/x\n[付](/api/ecpay/pay?orderNo=G1&key=k)";
  const out = cleanLinks(t, seen);
  assert.ok(!out.includes("kindmark.com/checkout"));
  assert.ok(!out.includes("(/checkout/pay/G1)"));
  assert.ok(out.includes("立即付款") && out.includes("[常見問題](/guide#faq)") && out.includes("[商品](/products/hc-1)"));
  assert.ok(out.includes("https://t.cat.com.tw/x?n=1") && !out.includes("evil.example"));
  assert.ok(out.includes("[付](/api/ecpay/pay?orderNo=G1&key=k)"));
});

import { brokenReply, stripPseudoTools } from "./assistant/links";
test("removes tool calls written as text and reports them", () => {
  const tools = ["show_style_options", "create_artwork"];
  const a = stripPseudoTools("您可以點選下方的按鈕選擇風格。\n\n{\n\"type\": \"show_style_options\"\n}", tools);
  assert.deepEqual(a.called, ["show_style_options"]);
  assert.equal(a.text, "您可以點選下方的按鈕選擇風格。");
  const b = stripPseudoTools("好的\n```json\n{\"tool\":\"show_style_options\"}\n```\n請選擇", tools);
  assert.ok(!b.text.includes("show_style_options") && b.text.includes("請選擇"));
  const c = stripPseudoTools("一般回覆 {不是工具} 沒事", tools);
  assert.equal(c.text, "一般回覆 {不是工具} 沒事");
  assert.deepEqual(c.called, []);
});

test("only links to pages that exist", () => {
  assert.equal(cleanLinks("[常見問題](/faq)", ""), "常見問題");
  assert.equal(cleanLinks("[常見問題](/guide#faq)", ""), "[常見問題](/guide#faq)");
  assert.equal(cleanLinks("[Shop](/us/products?category=bags)", ""), "[Shop](/us/products?category=bags)");
});

test("brokenReply: one-character or wrong-script replies are broken", () => {
  assert.equal(brokenReply("助", "en"), true);
  assert.equal(brokenReply("OK", "en"), true);
  assert.equal(brokenReply("好的，我幫你看看。", "zh-TW"), false);
  assert.equal(brokenReply("To centre your logo, use the alignment guides in the designer.", "en"), false);
  assert.equal(brokenReply("Sure, we can print 福 in red on the front of the mug for you.", "en"), false);
  assert.equal(brokenReply("請在排版頁把 logo 置中", "en"), true);
});

test("客人寫英文、回覆卻是中文：語言錯誤", () => {
  const en = customerScript(["Again half her head is cut off and her name is not shown [preview: 9067ce11]"]);
  assert.equal(en, "latin");
  assert.ok(wrongLanguage("非常抱歉，剛才的預覽確實切到了臉部，我已經重新調整了排版。", en));
  assert.ok(!wrongLanguage("I'm sorry, here is the new layout.", en));
  assert.ok(!wrongLanguage("好的，已經為您調整。", customerScript(["幫我把圖放大一點"])));
  assert.ok(!wrongLanguage("好的", customerScript(["OK [design: abc123]"])));
});

test("只回 Email／電話不改變語言；日文、中文客人的回覆語言", () => {
  // 中文客人只回 Email：沿用前面的中文，不能改用英文回
  const zh = customerScript(["我想查詢訂單 G20261210123456", "amy.chen@example.com"]);
  assert.equal(zh, "zh");
  assert.ok(wrongLanguage("Thank you! I found your order. It has been shipped and the tracking number is below.", zh));
  assert.ok(!wrongLanguage("謝謝，已經查到您的訂單，目前已出貨。", zh));
  // 日文客人：回覆全是漢字（中文）是錯的，日文（有假名）才對
  const ja = customerScript(["ブランケットを横向きにしてください"]);
  assert.equal(ja, "ja");
  assert.ok(wrongLanguage("好的，已經為您把毛毯改成橫向排版，請查看下方預覽。", ja));
  assert.ok(!wrongLanguage("かしこまりました。ブランケットを横向きに変更しました。", ja));
  const ko = customerScript(["시안이 안보여요"]);
  assert.ok(wrongLanguage("抱歉，預覽圖已經在下方了，請您再往下看一次確認。", ko));
  assert.equal(customerScript(["0912345678", "a@b.co"]), null);
});

test("說「請稍等，我馬上…」或假的進度說明", () => {
  assert.ok(claimsPending("請稍等，我馬上為您重新排版。"));
  assert.ok(claimsPending("(正在為您生成雙面完整預覽...)"));
  assert.ok(claimsPending("我現在立刻幫您查詢"));
  assert.ok(claimsPending("다시 한번 찾아보겠습니다. 잠시만 기다려 주세요."));
  assert.ok(!claimsPending("這款杯子 1 件 NT$245，10 件以上 NT$208。"));
  assert.equal(stripProgressNotes("好的\n（已執行）\n請看下方"), "好的\n\n請看下方");
  assert.equal(stripProgressNotes("排版完成（已執行），請確認"), "排版完成，請確認");
});

test("沒做圖卻說「這是我為您設計的」", () => {
  assert.ok(claimsNewImage("這是我為您重新設計的**極簡風格蘭花**："));
  assert.ok(claimsNewImage("I have created a watercolor design for Hannah's blanket!"));
  assert.ok(!claimsNewImage("請問您想要什麼風格？"));
  assert.ok(!claimsNewImage("這款杯子容量約 450ml。"));
});

test("說已轉達客服", () => {
  assert.ok(claimsHandoff("沒問題，我已經將您的需求（包含 7 個不同名字的排版需求與照片）轉達給我們的真人客服人員了。"));
  assert.ok(claimsHandoff("了解，我已經將您的訂單狀況反映給店長了。"));
  assert.ok(claimsHandoff("I have passed this on to our team, who will reply by email."));
  assert.ok(claimsHandoff("非常抱歉造成困擾，我現在立刻為您通報店長與後勤團隊。"));
  assert.ok(claimsHandoff("我已經正式將您的需求反映給後台了。"));
  assert.ok(!claimsHandoff("需要的話我可以幫您轉給客服人員，請問要轉嗎？"));
  assert.ok(!claimsHandoff("運費為 NT$150。"));
});
