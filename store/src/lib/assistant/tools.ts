import "server-only";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { localize, moneyFmt, type Market } from "@/config/markets";
import { dictFor } from "@/i18n";
import { getProductsByIds, listProducts } from "@/lib/catalog";
import { priceRange } from "@/lib/pricing";
import { trackingUrl } from "@/lib/ship-mail";
import { AiError, aiConfig, generateAiImage } from "@/lib/ai-image";
import { AI_STYLES } from "@/lib/ai-styles";
import { readStored, saveRandom } from "@/lib/storage";

/** 給畫面顯示的內容（商品卡、AI 圖、開始排版按鈕），由工具呼叫產生，跟模型的文字回覆一起回傳 */
export type ChatCard = { sku: string; name: string; price: string | null; url: string; image: string | null };
export type ChatUi = { products: ChatCard[]; images: string[]; actions: { label: string; url: string }[] };

/** user：已登入的會員（只能查自己帳號的訂單）；未登入為 null */
export type ChatUser = { id: number; email: string } | null;
type Ctx = { m: Market; who: string; isMember: boolean; user: ChatUser; ui: ChatUi };

/** 未登入查訂單每天最多試幾次（防止亂猜訂單編號） */
const GUEST_LOOKUPS = 5;
const today = () => new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
async function lookupAttempt(who: string) {
  const key = `order:${who}`;
  const [r] = await db.select({ n: schema.aiUsage.count }).from(schema.aiUsage).where(and(eq(schema.aiUsage.who, key), eq(schema.aiUsage.day, today())));
  if ((r?.n ?? 0) >= GUEST_LOOKUPS) return false;
  await db.insert(schema.aiUsage).values({ who: key, day: today(), count: 1 }).onConflictDoUpdate({ target: [schema.aiUsage.who, schema.aiUsage.day], set: { count: sql`${schema.aiUsage.count} + 1` } });
  return true;
}
type Args = Record<string, unknown>;
const S = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const N = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() && Number.isFinite(Number(v)) ? Number(v) : null);

/** Gemini 的工具定義（欄位型別用 OpenAPI 子集） */
export const TOOL_DECLARATIONS = [
  { name: "search_products", description: "Search the store catalogue. Returns up to 10 products with SKU, name, starting unit price, minimum order and category.", parameters: { type: "OBJECT", properties: {
    query: { type: "STRING", description: "Short keywords for the product type in the store language, e.g. 保溫杯, tote bag, 毛毯. Leave empty to browse a category." },
    category: { type: "STRING", description: "Optional category slug from the category list." },
    max_unit_price: { type: "NUMBER", description: "Optional maximum starting unit price in the store currency." },
  } } },
  { name: "show_products", description: "Show product cards (photo, name, price, link) to the customer. Call after choosing the best matches.", parameters: { type: "OBJECT", properties: {
    skus: { type: "ARRAY", items: { type: "STRING" }, description: "1-6 SKUs, best first." },
  }, required: ["skus"] } },
  { name: "get_product_details", description: "Full details of one product: description, material, sizes, colours, price tiers by quantity, print positions and methods, production days.", parameters: { type: "OBJECT", properties: {
    sku: { type: "STRING" },
  }, required: ["sku"] } },
  { name: "lookup_order", description: "Look up the customer's OWN order: status, payment, items and tracking. If the customer is signed in, only orders of their account are searched (order_no optional; without it the latest orders are listed). If not signed in, both the order number and the email used on the order are required.", parameters: { type: "OBJECT", properties: {
    order_no: { type: "STRING" }, email: { type: "STRING", description: "Only needed when the customer is not signed in." },
  } } },
  { name: "create_artwork", description: "Create artwork for printing and show it to the customer. Without photo_url it draws an original image from the description. With photo_url (a photo the customer uploaded in this chat) it redraws or edits that photo: change its style and/or apply the described changes. Returns the new image URL.", parameters: { type: "OBJECT", properties: {
    description: { type: "STRING", description: "What to draw, or how to change the uploaded photo, in detail (subject, mood, colours, background). No brands, logos of others, copyrighted characters or celebrities." },
    photo_url: { type: "STRING", description: "Optional URL of a photo the customer uploaded in this chat (starts with /files/uploads/)." },
    style: { type: "STRING", description: `Optional style id: ${AI_STYLES.map((s) => s.id).join(", ")}` },
  }, required: ["description"] } },
  { name: "prepare_design", description: "Give the customer a button that opens the product page with the artwork ready to place in the online designer (they then choose options, lay out, add to cart and pay).", parameters: { type: "OBJECT", properties: {
    sku: { type: "STRING" }, artwork_url: { type: "STRING", description: "Optional URL returned by create_artwork." },
  }, required: ["sku"] } },
];

async function productBySku(sku: string, m: Market) {
  const [row] = await db.select({ id: schema.products.id }).from(schema.products).where(and(eq(schema.products.sku, sku.toUpperCase()), eq(schema.products.active, true)));
  return row ? (await getProductsByIds([row.id], m))[0] ?? null : null;
}
const strip = (s: string | null | undefined, n: number) => (s ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, n);

/** 執行一個工具；回傳給模型的資料（JSON） */
export async function runTool(name: string, args: Args, c: Ctx): Promise<unknown> {
  const { m } = c, money = moneyFmt(m);
  switch (name) {
    case "search_products": {
      const q = S(args.query, 60), category = S(args.category, 60) || undefined, max = N(args.max_unit_price);
      let rows = await listProducts({ q, category, limit: 30 }, m);
      // 整句找不到時，拆成單字逐一找
      if (!rows.length && q) for (const w of q.split(/[\s,，、]+/).filter((x) => x.length >= 2)) { rows = await listProducts({ q: w, category, limit: 30 }, m); if (rows.length) break; }
      if (!rows.length && category) rows = await listProducts({ category, limit: 30 }, m);
      const items = rows.map((r) => ({ r, min: priceRange(r.tiers)?.min ?? null })).filter((x) => max == null || (x.min != null && x.min <= max)).slice(0, 10);
      return { count: items.length, products: items.map(({ r, min }) => ({ sku: r.sku, name: r.name, from_unit_price: min != null ? money(min) : null, min_qty: r.moq, category: r.categoryName })) };
    }
    case "show_products": {
      const skus = (Array.isArray(args.skus) ? args.skus : []).map((x) => S(x, 30).toUpperCase()).filter(Boolean).slice(0, 6);
      const ids = skus.length ? await db.select({ id: schema.products.id, sku: schema.products.sku }).from(schema.products).where(and(inArray(schema.products.sku, skus), eq(schema.products.active, true))) : [];
      const full = await getProductsByIds(ids.map((x) => x.id), m);
      const cards = skus.flatMap((s) => { const p = full.find((x) => x.sku === s); if (!p) return []; const min = priceRange(p.pricing.tiers)?.min; return [{ sku: p.sku, name: p.name, price: min != null ? money(min) : null, url: localize(`/products/${p.slug}`, m), image: p.sampleImage ?? p.images[0] ?? null }]; });
      for (const card of cards) if (!c.ui.products.some((x) => x.sku === card.sku)) c.ui.products.push(card);
      return { shown: cards.map((x) => x.sku), not_found: skus.filter((s) => !cards.some((x) => x.sku === s)) };
    }
    case "get_product_details": {
      const p = await productBySku(S(args.sku, 30), m);
      if (!p) return { error: "not found" };
      return {
        sku: p.sku, name: p.name, url: localize(`/products/${p.slug}`, m), category: p.categoryName, summary: strip(p.summary, 300), description: strip(p.description, 900),
        material: p.material, size: p.sizeText, colours: p.colors.map((x) => x.name), sizes: p.sizes, min_qty: p.pricing.moq, production_days: p.leadDays,
        price_tiers: p.pricing.tiers.map((t) => ({ from_qty: t.minQty, unit_price: money(t.unitPrice) })),
        print_positions: p.positions.map((x) => x.name), print_methods: p.methods.map((x) => x.name), can_design_online: p.positions.length > 0,
      };
    }
    case "lookup_order": {
      const no = S(args.order_no, 40).toUpperCase(), email = S(args.email, 120).toLowerCase();
      const d = dictFor(m);
      const summary = (o: typeof schema.orders.$inferSelect) => ({
        order_no: o.orderNo, status: d.order.statuses[o.status] ?? o.status, paid: o.paid,
        total: moneyFmt({ symbol: m.currency === o.currency ? m.symbol : `${o.currency} `, currency: o.currency })(o.total),
        placed: new Date(o.createdAt * 1000).toISOString().slice(0, 10),
      });
      let o: typeof schema.orders.$inferSelect | undefined;
      if (c.user) {
        // 會員：只查自己帳號底下的訂單，別人的訂單編號一律當成找不到
        if (!no) {
          const mine = await db.select().from(schema.orders).where(eq(schema.orders.userId, c.user.id)).orderBy(desc(schema.orders.createdAt)).limit(5);
          return mine.length ? { found: true, orders: mine.map(summary), note: "These are the signed-in customer's latest orders." } : { found: false, message: "This account has no orders yet." };
        }
        [o] = await db.select().from(schema.orders).where(and(eq(schema.orders.orderNo, no), eq(schema.orders.userId, c.user.id)));
        if (!o) return { found: false, message: "No order with this number on the signed-in customer's account. Only their own orders can be looked up." };
      } else {
        if (!no || !email) return { found: false, message: "Ask for the order number and the email used on the order, or ask the customer to sign in." };
        if (!(await lookupAttempt(c.who))) return { found: false, message: "Too many lookups today. Ask the customer to sign in to see their orders, or contact us." };
        [o] = await db.select().from(schema.orders).where(eq(schema.orders.orderNo, no));
        // 訂單編號或 Email 對不上一律回同樣的訊息，不透露訂單是否存在
        if (!o || o.contactEmail.trim().toLowerCase() !== email) return { found: false, message: "No order matches this order number and email." };
      }
      const items = await db.select().from(schema.orderItems).where(eq(schema.orderItems.orderId, o.id));
      // 只回狀態與物流，不回收件人姓名、電話、地址
      return {
        found: true, ...summary(o), items: items.map((i) => ({ name: i.name, qty: i.qty })),
        tracking_no: o.trackingNo, carrier: o.trackingCarrier, tracking_url: o.trackingNo ? trackingUrl(o.trackingNo, m.locale) : null,
        note: c.user ? `The customer can open the full order under ${localize("/account", m)}.` : "The customer can open the full order from the link in their order email.",
      };
    }
    case "create_artwork": {
      if (!aiConfig()) return { error: "AI artwork is not available right now." };
      const style = S(args.style, 20), photo = S(args.photo_url, 200);
      const m2 = /^\/files\/uploads\/([A-Za-z0-9_-]+\.(?:png|jpe?g|webp))$/.exec(photo);
      const image = m2 ? (await readStored(["uploads", m2[1]]))?.data ?? null : null;
      if (photo && !image) return { error: "The uploaded photo could not be found; ask the customer to upload it again." };
      try {
        const png = await generateAiImage({ mode: image ? "style" : "text", styleId: AI_STYLES.some((s) => s.id === style) ? style : "", prompt: S(args.description, 300), image }, c.who, c.isMember);
        const url = await saveRandom("uploads", ".png", png);
        c.ui.images.push(url);
        return { image_url: url, shown_to_customer: true };
      } catch (e) {
        const code = e instanceof AiError ? e.code : "provider";
        return { error: code === "limit" || code === "cap" ? "The customer's daily AI artwork allowance is used up; they can try tomorrow or upload their own image." : code === "blocked" || code === "refused" ? "This content cannot be generated (brands, characters or unsafe content). Ask for a different idea." : "Artwork generation failed; suggest trying again later or uploading an image." };
      }
    }
    case "prepare_design": {
      const p = await productBySku(S(args.sku, 30), m);
      if (!p) return { error: "product not found" };
      if (!p.positions.length) return { error: "This product cannot be designed online; the customer can order it from the product page.", url: localize(`/products/${p.slug}`, m) };
      const art = S(args.artwork_url, 200);
      const okArt = /^\/files\/uploads\/[A-Za-z0-9_-]+\.(png|jpe?g|webp)$/.test(art);
      const url = `${localize(`/products/${p.slug}`, m)}${okArt ? `?art=${encodeURIComponent(art)}` : ""}`;
      const label = `${m.locale === "en" ? "Design" : "開始排版"}：${p.name}`.slice(0, 60);
      if (!c.ui.actions.some((x) => x.url === url)) c.ui.actions.push({ label, url });
      return { button_shown: true, url, with_artwork: okArt };
    }
    default:
      return { error: `unknown tool ${name}` };
  }
}
