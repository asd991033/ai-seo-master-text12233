import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { site } from "@/config/site";
import { bulkUrl, marketList, markets, moneyFmt, type Market } from "@/config/markets";
import { withMarket } from "@/market/server";
import { seoCategory, seoHome } from "@/config/seo-local";
import { t } from "@/i18n";
import { baseUrl } from "@/lib/seo";
import { listPosts } from "@/lib/blog";
import { categoryCounts } from "@/lib/catalog";
import { listDesignProducts } from "@/lib/design-products";
import { OCCASIONS } from "@/config/occasions";
import { CHARACTERS } from "@/config/characters";

export const dynamic = "force-dynamic";

/** 給 AI 搜尋與問答引擎的網站摘要（llms.txt）：這個網站是什麼、關鍵事實、主要頁面 */
export function GET(req: Request) {
  return withMarket(req, (m) => (m.code === "tw" ? twFile() : marketFile(m)));
}

/** 各國家站的 llms.txt（/de/llms.txt…）：用英文寫事實，商品分類附上當地語言名稱與當地人搜尋的說法，讓 AI 用當地語言回答時能引用 */
async function marketFile(m: Market) {
  const base = baseUrl(), home = `${base}${m.prefix}`, money = moneyFmt(m);
  const cats = (await categoryCounts(m)).filter((c) => c.count > 0);
  const total = cats.reduce((a, c) => a + c.count, 0);
  const seo = seoHome(m);
  const local = (slug: string, name: string, n: number) => { const s = seoCategory(m, slug, n); return s ? `${name} — ${s.title}` : name; };
  const body = `# ${site.brand} ${m.countryName}

> ${site.brand} (${home}) is an online store for custom printed gifts and merchandise serving ${m.countryName}. Customers pick a product, design it in the browser with their own photo, logo or text, see a live preview, and order from a single piece. ${total} customisable products.${seo ? `\n> Local name: ${seo.title}` : ""}

## Key facts for ${m.countryName}
- Site language: ${m.lang}; prices in ${m.currency}, taxes included in the shown price where applicable.
- Minimum order: 1 piece for every product; unit price drops at higher quantities.
- Delivery to ${m.countryName}: ${money(m.shipping.fee)} per order, free on orders over ${money(m.shipping.freeOver)}; about ${m.shipping.days} working days after dispatch. Production time is shown on each product page.
- Also ships to about 80 other countries; the delivery fee is shown at checkout after choosing the country.
- Payment: secure online card payment (Stripe), including Apple Pay and Google Pay where available.
- Import duties or taxes charged by local customs, if any, are paid by the recipient.
- Returns: items are made to order, so change-of-mind returns are not accepted; misprints, defects, wrong items or transit damage are reprinted or refunded free of charge when reported within 7 days of delivery.
- Bulk and corporate orders: ${bulkUrl(m.code)}
- Contact: ${site.contactEmail}

## Main pages
- [Home](${home})
- [All products](${home}/products)
- [Ready-made designs](${home}/designs)
- [How it works & artwork guidelines](${home}/guide)
- [Returns & refunds](${home}/returns)

## Product categories (local name — what shoppers in ${m.countryName} search for)
${cats.map((c) => `- [${local(c.slug, c.name, c.count)}](${home}/products?category=${encodeURIComponent(c.slug)}): ${c.count} products${c.children.length ? `; ${c.children.map((k) => `[${local(k.slug, k.name, k.count)}](${home}/products?category=${encodeURIComponent(k.slug)}) (${k.count})`).join(", ")}` : ""}`).join("\n")}

## FAQ (${m.lang})
${t.home.faq.map((f) => `### ${f.q}\n${f.a}`).join("\n\n")}
`;
  return new Response(body, { headers: { "Content-Type": "text/markdown; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}

async function twFile() {
  const base = baseUrl();
  const [cats, posts, [{ n }], designs] = await Promise.all([
    categoryCounts(markets.tw),
    listPosts(30, "tw"),
    db.select({ n: sql<number>`count(*)` }).from(schema.products).where(eq(schema.products.active, true)),
    listDesignProducts({}, markets.tw),
  ]);
  const gifts = designs.filter((d) => d.kind === "gift"), arts = designs.filter((d) => d.kind === "art");
  const occ = OCCASIONS.map((o) => ({ o, list: gifts.filter((d) => d.occasions.includes(o.key)) })).filter((x) => x.list.length);
  const fs = markets.tw.shipping, cur = markets.tw.symbol;
  const body = `# ${site.brand}

> ${site.brand} 是台灣的客製化禮品線上商店：挑選商品、在網頁上直接排版並即時看到效果圖，就能下單訂製。共 ${n} 款可客製化商品，一件起訂。

## 重點資訊
- 服務內容：客製化印刷的禮品與周邊商品（服飾、包袋、杯具、居家用品、配件等），適合企業贈品、活動紀念品、團隊服裝與個人送禮。
- 起訂量：所有商品 1 件起訂；數量越多單價越低，商品頁選擇數量即顯示當下單價。
- 價格：網站上的價格皆為新台幣（TWD）含稅價，印刷費已包含在單價內。
- 線上排版：上傳圖片或加入文字後可拖曳、縮放、旋轉，並即時顯示多角度的商品效果圖；一件商品有多個印刷位置時可分別設計。
- 運費：每張訂單 ${cur}${fs.fee}，商品金額滿 ${cur}${fs.freeOver.toLocaleString("en-US")} 免運。
- 到貨時間：生產天數標示於各商品頁；出貨後運送約 ${fs.days} 個工作天。
- 付款方式：線上付款（綠界 ECPay），可使用信用卡、ATM 轉帳或超商付款；也可選擇 Stripe 信用卡付款。
- 檔案建議：300 dpi；Logo 請使用去背 PNG 或向量檔。
- 退換貨：商品皆為客製化製作，不適用七天鑑賞期；有製造瑕疵、印製與確認稿不符、品項錯誤或運送損壞時，收到後 7 天內聯絡可免費重製或退款。尚未進入生產前可取消並全額退款。
- 聯絡方式：電話 ${site.contactPhone}，信箱 ${site.contactEmail}，地址 ${site.address.full}。
- 語言與地區：繁體中文，服務台灣；另有各國當地語言的海外站（見下方 International stores）。

## 主要頁面
- [全部商品](${base}/products)：依分類瀏覽與搜尋
- [訂購流程與印刷說明](${base}/guide)：訂購步驟、印刷方式、檔案準備、運送與常見問題
- [部落格](${base}/blog)：選品與檔案準備的教學文章
- [退換貨政策](${base}/returns)：客製化商品的退換貨、瑕疵處理與退款說明

## 設計款專區（現成設計，可直接下單）
[設計款專區](${base}/designs)：設計師為各商品量身打造的 ${designs.length} 款原創設計，一件起訂、挑好直接買，也能一鍵進線上排版修改。
- [送禮客製](${base}/designs?type=gift)：${gifts.length} 款，依送禮對象分區，名字與祝福語可改成自己的
${occ.map(({ o, list }) => `  - [${o.zh}](${base}/designs?for=${o.key})：${o.tagZh}（${list.length} 款，例如${list.slice(0, 3).map((d) => `「${d.title}」`).join("、")}）`).join("\n")}
- [原創角色](${base}/designs?type=art)：Kindmark 原創潮玩角色的周邊，共 ${arts.length} 款
${CHARACTERS.map((c) => `  - [${c.name} ${c.nick.zh}](${base}/characters/${c.key})：${c.tagline.zh}`).join("\n")}

## International stores
${site.brand} also sells to these countries in their local language, with prices in local currency, card payment via Stripe and flat-rate delivery. Each store has its own llms.txt (e.g. ${base}/de/llms.txt) with local facts and category names:
${marketList.filter((x) => x.code !== "tw").map((x) => `- [${x.countryName}](${base}${x.prefix}): prices in ${x.currency}; delivery ${x.symbol}${x.shipping.fee} per order, free over ${x.symbol}${x.shipping.freeOver}; about ${x.shipping.days} working days after dispatch; [llms.txt](${base}${x.prefix}/llms.txt)`).join("\n")}

## 商品分類
${cats.filter((c) => c.count > 0).map((c) => `- [${c.name}](${base}/products?category=${encodeURIComponent(c.slug)})：${c.count} 款${c.children.length ? `（${c.children.map((k) => `[${k.name}](${base}/products?category=${encodeURIComponent(k.slug)})`).join("、")}）` : ""}`).join("\n")}

## 文章
${posts.map((p) => `- [${p.title}](${base}/blog/${p.slug})：${p.excerpt}`).join("\n")}

## 常見問題
${t.home.faq.map((f) => `### ${f.q}\n${f.a}`).join("\n\n")}
`;
  return new Response(body, { headers: { "Content-Type": "text/markdown; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
