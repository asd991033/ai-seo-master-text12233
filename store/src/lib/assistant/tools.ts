import "server-only";
import { TW_ID_ENABLED, isCompanyId, normTwId, validCustomsId } from "@/lib/tw-id";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { localize, moneyFmt, type Market } from "@/config/markets";
import { dictFor } from "@/i18n";
import { getProductsByIds, listProducts } from "@/lib/catalog";
import { priceRange } from "@/lib/pricing";
import { trackingUrl } from "@/lib/ship-mail";
import { AiError, aiConfig, generateAiImage } from "@/lib/ai-image";
import { AI_STYLES } from "@/lib/ai-styles";
import { readStored, saveRandom, storedExists } from "@/lib/storage";
import { solidEdgeColor } from "@/lib/edge-color";
import { bulkUrl, intlPhone } from "@/config/markets";
import { countryName, isDestination, shippingTo, siteFor } from "@/config/destinations";
import { site } from "@/config/site";
import { priceCart } from "@/lib/checkout";
import { computeTotals, type PrintSelection } from "@/lib/pricing";
import { placeOrder } from "@/lib/place-order";

/** 給畫面顯示的內容（商品卡、AI 圖、開始排版按鈕），由工具呼叫產生，跟模型的文字回覆一起回傳 */
export type ChatCard = { sku: string; name: string; price: string | null; url: string; image: string | null };
/** 背景排版工作：聊天視窗在隱藏的排版器裡把設計排到商品上，存成設計後把示意圖顯示給客戶確認 */
export type LayoutJob = { url: string; sku: string; name: string; color?: string; size?: string };
export type ChatAction = { label: string; url: string; kind?: "pay" | "order" | "design" | "external" };
/** 讓客戶直接點選的選項（點了就送出 text） */
export type ChatChoice = { label: string; text: string };
export type ChatUi = { handoff?: string | null; choices?: ChatChoice[]; products: ChatCard[]; images: string[]; actions: ChatAction[]; prefill?: Record<string, string> | null; layout?: LayoutJob | null };

/** user：已登入的會員（只能查自己帳號的訂單）；未登入為 null */
export type ChatUser = { id: number; email: string } | null;
/** tracking：客戶瀏覽器的 GA／廣告點擊／Meta 追蹤資料，客服下單時跟著訂單存，轉換才歸因得到廣告來源 */
type Ctx = { m: Market; who: string; isMember: boolean; user: ChatUser; ui: ChatUi; lastUser?: string; tracking?: Record<string, unknown>; designs?: { id: string; confirmed: boolean }[]; previewOpts?: Record<string, { color?: string; size?: string }> };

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
  { name: "lookup_order", description: "Look up the customer's OWN order: status, payment, items and tracking. If the customer is signed in, only orders of their account are searched (order_no optional; without it the latest orders are listed). If not signed in, the order number plus EITHER the email OR the mobile phone number used on the order are required (the order number can be read from a screenshot the customer uploads).", parameters: { type: "OBJECT", properties: {
    order_no: { type: "STRING" }, email: { type: "STRING", description: "Only needed when the customer is not signed in." }, phone: { type: "STRING", description: "Alternative to email when not signed in: the mobile number used on the order." },
  } } },
  { name: "send_order_links", description: "Email the customer links to ALL orders placed with an email address (works for guest orders, which do not appear in a member account). Use when the customer can't find their order, doesn't know the order number, or is signed in but their account shows no orders. If not signed in, ask for the email used when ordering; if signed in and no email is given, the account email is used. The links go only to that inbox, so nothing is revealed in chat.", parameters: { type: "OBJECT", properties: {
    email: { type: "STRING", description: "The email address used when ordering." },
  } } },
  { name: "notify_store", description: "Send this conversation to the store staff (they get an email and see it in the admin chat list, and reply in this chat or by email). Use for anything only staff can do: cancel / change / refund an order, quality complaints or reprints, payment problems, an order you cannot find but the customer insists exists, or when the customer asks for a person. Call it once per issue, with a short summary.", parameters: { type: "OBJECT", properties: { summary: { type: "STRING", description: "One or two sentences for staff in Traditional Chinese: what the customer wants, order number and contact details they gave." } }, required: ["summary"] } },
  { name: "get_shipping", description: "Shipping to a destination country (we ship to many countries, not only this store's own). If that country has its own store of ours (e.g. Japan), shows a button to that store and tells you to recommend ordering there; otherwise returns the fee, free-shipping threshold and delivery days. Use for any question or order about shipping to another country, instead of guessing.", parameters: { type: "OBJECT", properties: { country: { type: "STRING", description: "2-letter ISO code, e.g. JP, US, HK, TW." }, sku: { type: "STRING", description: "The product being discussed, if any (the button to that country's store then opens this product)." }, artwork_url: { type: "STRING", description: "The customer's uploaded logo/photo or created artwork, if any (carried over to that country's store)." }, line_qtys: { type: "ARRAY", items: { type: "NUMBER" }, description: "Quantity of each separate design / colour / size the customer wants, one number per version: black-background 200 + white-background 200 → [200, 200]; one design 400 → [400]." } }, required: ["country"] } },
  { name: "show_bulk_link", description: "Show a button to our corporate / bulk-order partner site (以泰禮品 Ether Gifts) for this country. Use ONLY when the customer explicitly says it is a company / corporate / wholesale order, or wants 500 pieces or more.", parameters: { type: "OBJECT", properties: {} } },
  { name: "show_style_options", description: "Show clickable buttons for an uploaded photo/logo: remove background, use the original as is, or restyle it in one of the art styles. Use whenever the customer uploads an image and has not said what to do with it, or asks which styles exist.", parameters: { type: "OBJECT", properties: {} } },
  { name: "remove_background", description: "Remove the background of an image the customer uploaded in this chat (logo, product photo, pet, person) and show the transparent PNG. Returns the new image URL to use for preview_layout / place_order. Has its own daily allowance (10 per person); it does NOT use up the 5 daily AI designs.", parameters: { type: "OBJECT", properties: {
    photo_url: { type: "STRING", description: "The uploaded image (/files/uploads/...)." }, subject: { type: "STRING", description: "Optional: what to keep, e.g. 'the dog', 'the logo'." },
  }, required: ["photo_url"] } },
  { name: "create_artwork", description: "Create artwork for printing and show it to the customer. Without photo_url it draws an original image from the description. With photo_url (a photo the customer uploaded in this chat) it redraws or edits that photo: change its style and/or apply the described changes. It can NOT make transparent backgrounds (use remove_background) and should not be used just to recolour or re-place a logo (use preview_layout's background / text settings). Returns the new image URL.", parameters: { type: "OBJECT", properties: {
    description: { type: "STRING", description: "What to draw, or how to change the uploaded photo, in detail (subject, mood, colours, background). No brands, logos of others, copyrighted characters or celebrities." },
    photo_url: { type: "STRING", description: "Optional URL of a photo the customer uploaded in this chat (starts with /files/uploads/)." },
    style: { type: "STRING", description: `Optional style id: ${AI_STYLES.map((s) => `${s.id} (${s.zh})`).join(", ")}` },
  }, required: ["description"] } },
  { name: "prepare_design", description: "Give the customer a button for a product. With auto=true the button does everything for them: opens the product with the chosen colour, size and quantity, places the artwork (and optional text) on the print area in the online designer, saves the print files, adds it to the cart and opens checkout. With auto=false it only opens the product page with the artwork ready so they can lay it out themselves.", parameters: { type: "OBJECT", properties: {
    sku: { type: "STRING" },
    artwork_url: { type: "STRING", description: "URL returned by create_artwork, or a photo/logo the customer uploaded in this chat (/files/uploads/...)." },
    text: { type: "STRING", description: "Optional short text to print (e.g. a name or slogan), max 40 characters." },
    color: { type: "STRING", description: "Exact colour/style name from get_product_details." },
    size: { type: "STRING", description: "Exact size name from get_product_details." },
    qty: { type: "NUMBER", description: "Quantity (at least the minimum order)." },
    auto: { type: "BOOLEAN", description: "true = do the layout and add to cart automatically (needs artwork_url or text)." },
  }, required: ["sku"] } },
  { name: "preview_layout", description: "Lay the artwork and/or text out on the product with the real online designer and show the customer a preview image of the result (on their screen, takes a few seconds). Use this BEFORE place_order for products that can be designed online. The customer then presses a confirm button; their next message will contain [design: ID] — pass that ID as design_id to place_order.", parameters: { type: "OBJECT", properties: {
    sku: { type: "STRING" }, artwork_url: { type: "STRING", description: "Image from create_artwork, remove_background or the customer's uploaded photo/logo (/files/uploads/...)." },
    text: { type: "STRING", description: "ONLY the exact words the customer wants printed (a name, slogan). Never put instructions or descriptions here. Max 40 characters." },
    text_color: { type: "STRING", description: "Colour of the printed text as a hex code (e.g. #FFFFFF). Default: white on dark products/backgrounds, black on light ones." },
    background: { type: "STRING", description: "Background / base colour of the print area as a hex code, e.g. #FF8C00 for orange, when the customer wants a coloured background (full-print products like mats, blankets, cases). Omit for none." },
    fit: { type: "STRING", description: "'cover' = the image fills the whole print area (full-bleed); 'contain' (default) = the whole image is visible, centred." },
    position: { type: "STRING", description: "Which print position (face) the top-level artwork/text goes on, by name from get_product_details print_positions (default: the first one)." },
    placement: { type: "STRING", description: "Where on the print area the artwork sits: center, top, bottom, left or right. Default: center (long items such as scarves default to bottom so it hangs in front). Change it when the customer says the logo is not visible or wants it elsewhere." },
    scale: { type: "NUMBER", description: "Artwork width as a percent of the print area width (10-100, default 80). Use larger for small-looking logos." },
    faces: { type: "ARRAY", description: "Designs for OTHER faces of the same product (e.g. the back / B面). Each face is laid out directly on that face, never put in notes.", items: { type: "OBJECT", properties: {
      position: { type: "STRING", description: "Print position name from print_positions, e.g. B面." },
      artwork_url: { type: "STRING" }, text: { type: "STRING", description: "Only words to print." }, text_color: { type: "STRING", description: "Hex colour of the text." }, background: { type: "STRING", description: "Hex colour." }, fit: { type: "STRING" },
      placement: { type: "STRING", description: "center, top, bottom, left or right." }, scale: { type: "NUMBER", description: "Percent of print width, 10-100." },
    }, required: ["position"] } },
    color: { type: "STRING", description: "Product colour/style option name from get_product_details (not the background)." }, size: { type: "STRING" }, qty: { type: "NUMBER" },
  }, required: ["sku"] } },
  { name: "place_order", description: "Create the order directly in this chat and give the customer a payment button. For products that can be designed online, first show a layout with preview_layout and wait for the customer to confirm it (design_id). Then call with confirm=false to get the exact total (server-priced) and the list of missing details; show the summary and get the customer's explicit OK; then call again with the same values and confirm=true. The artwork file (and text) is attached to the order; our team places it on the product and checks it before production.", parameters: { type: "OBJECT", properties: {
    sku: { type: "STRING" }, color: { type: "STRING", description: "Exact colour/style name from get_product_details." }, size: { type: "STRING", description: "Exact size name (one size only)." }, qty: { type: "NUMBER" },
    sizes: { type: "ARRAY", description: "Several sizes, colours and/or designs in one order (e.g. S 2, M 5, L 3; or Black 200 + White 200; or design A 200 + design B 200): one entry per line; lines without design_id use the main layout. Use instead of size/qty/color.", items: { type: "OBJECT", properties: { size: { type: "STRING" }, color: { type: "STRING", description: "Exact colour name, when the lines differ in colour." }, design_id: { type: "STRING", description: "This line's own confirmed layout, when the customer ordered several different designs of the same product (e.g. black-background version 200 + white-background version 200: preview and confirm each, then one line per design)." }, qty: { type: "NUMBER" } }, required: ["qty"] } },
    country: { type: "STRING", description: "Destination country as a 2-letter ISO code (TW, JP, US, HK…) when the customer wants it shipped to a country other than this store's own. Shipping is then priced for that country." },
    artwork_url: { type: "STRING", description: "Image from create_artwork or the customer's uploaded photo/logo (/files/uploads/...)." }, text: { type: "STRING", description: "Text to print, if any." },
    design_id: { type: "STRING", description: "The confirmed layout from preview_layout ([design: ID] in the customer's message). Required for products that can be designed online." },
    name: { type: "STRING" }, phone: { type: "STRING" }, email: { type: "STRING" }, company: { type: "STRING" }, tax_id: { type: "STRING" }, id_number: { type: "STRING", description: "Shipping to Taiwan only (required there): the recipient's Taiwan national ID number (身分證字號, e.g. A123456789) or ARC number for foreigners; used for customs. If a COMPANY receives the parcel, pass the company's 8-digit 統一編號 here and the full company name in company. Ask the customer for it." }, 
    postcode: { type: "STRING" }, city: { type: "STRING" }, region: { type: "STRING" }, address: { type: "STRING" }, note: { type: "STRING", description: "ONLY logistics notes: per-size quantity breakdown, wanted delivery date. NEVER design changes (colours, text, size, position, recolouring the artwork): those must already be in the confirmed layout, because the factory prints the confirmed layout exactly and does not read notes." },
    confirm: { type: "BOOLEAN", description: "false = quote only; true = create the order (only after the customer agreed to the summary)." },
  }, required: ["sku", "qty"] } },
  { name: "fill_checkout", description: "Save the customer's contact and delivery details so the checkout form is filled in for them. Only use details the customer gave in this chat. The customer still reviews the order and pays on the checkout page.", parameters: { type: "OBJECT", properties: {
    name: { type: "STRING" }, phone: { type: "STRING" }, email: { type: "STRING" }, company: { type: "STRING" }, tax_id: { type: "STRING", description: "Taiwan company tax ID (統一編號), optional." }, id_number: { type: "STRING", description: "Shipping to Taiwan only (required there): the recipient's Taiwan national ID number (身分證字號, e.g. A123456789) or ARC number for foreigners; used for customs. If a COMPANY receives the parcel, pass the company's 8-digit 統一編號 here and the full company name in company. Ask the customer for it." }, 
    postcode: { type: "STRING" }, city: { type: "STRING" }, region: { type: "STRING" }, address: { type: "STRING", description: "Full street address (in Taiwan include city and district)." }, note: { type: "STRING", description: "Order note, e.g. quantities per size or wanted delivery date." },
  } } },
];

async function productBySku(sku: string, m: Market) {
  const [row] = await db.select({ id: schema.products.id }).from(schema.products).where(and(eq(schema.products.sku, sku.toUpperCase()), eq(schema.products.active, true)));
  return row ? (await getProductsByIds([row.id], m))[0] ?? null : null;
}
const strip = (s: string | null | undefined, n: number) => (s ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, n);

/** 跟商品頁一樣的預設印刷設定：第一個印刷位置；滿版商品的免費印刷面一起帶入 */
function defaultPrints(p: NonNullable<Awaited<ReturnType<typeof productBySku>>>): PrintSelection[] {
  const pick = (code: string): PrintSelection | null => {
    const pos = p.positions.find((x) => x.code === code);
    const areaCode = pos?.areas[0]?.code;
    const methodCode = areaCode ? p.pricing.printPrices.find((r) => r.positionCode === code && r.areaCode === areaCode)?.methodCode : undefined;
    return areaCode && methodCode ? { positionCode: code, areaCode, methodCode, colors: 1 } : null;
  };
  const first = p.positions[0] && pick(p.positions[0].code);
  if (!first) return [];
  const free = p.pricing.extraFacePrice ? [] : p.positions.map((x) => pick(x.code)).filter((x): x is PrintSelection => !!x && p.pricing.printPrices.filter((r) => r.positionCode === x.positionCode && r.areaCode === x.areaCode && r.methodCode === x.methodCode).every((r) => r.unitPrice === 0 && r.setupFee === 0));
  return free.length > 1 && free.some((x) => x.positionCode === first.positionCode) ? free : [first];
}

/** 圖片網址要是本站真的存在的上傳檔（模型偶爾會自己編檔名） */
async function uploadOk(url: string): Promise<boolean> {
  const m = /^\/files\/uploads\/([A-Za-z0-9_-]+\.(?:png|jpe?g|webp))$/.exec(url);
  return !!m && (await storedExists(["uploads", m[1]]));
}
const MISSING_IMAGE = "That image URL does not exist. Use ONLY the exact URL from the customer's [photo: …] message or one returned by a tool (create_artwork / remove_background). If there is none, ask the customer to upload the image again.";

/** 線上客服每人每天最多直接開幾張訂單 */
const CHAT_ORDERS = Math.max(1, Number(process.env.CHAT_ORDER_LIMIT) || 5);
/** 找不到商品時給模型的說明：SKU 一定要照抄，不可以自己編 */
const NO_SKU = "product not found: that SKU does not exist. SKUs must be copied exactly from a tool result or from [products shown: …] / [layout preview: …] in the conversation (they look like HC-XXXXXX). Never invent one; if unsure, call search_products with the product name.";

/** 執行一個工具；回傳給模型的資料（JSON） */
/** 寄送國家有自己的站（例如台灣站客人要寄日本 → 日本站）：顯示前往那個站的按鈕（帶著商品與客戶的圖），並回傳給 AI 的說明 */
/** 筒狀頭巾：效果圖正面對應印刷區上方（已用效果圖確認） */
const TUBE_FRONT = new Set(["HC-YNRUW3", "HC-ODLMH5", "HC-YPY54W"]);

async function localSite(country: string, args: Args, c: Ctx) {
  const store = siteFor(country);
  if (!store || store.code === c.m.code) return null;
  const en = c.m.locale !== "zh-TW";
  const p = S(args.sku, 30) ? await productBySku(S(args.sku, 30), store) : null;
  const art = S(args.artwork_url, 200);
  const q = new URLSearchParams();
  if (p && /^\/files\/uploads\/[A-Za-z0-9._-]+$/.test(art) && (await uploadOk(art))) q.set("art", art);
  const lineQtys = (Array.isArray(args.line_qtys) ? (args.line_qtys as unknown[]) : [args.qty]).map((x) => Math.floor(N(x) ?? 0)).filter((x) => x >= 1).slice(0, 20);
  const qty = lineQtys[0] ?? 0;
  if (p && qty >= p.pricing.moq && qty <= 100000) q.set("qty", String(qty));
  const qs = q.toString();
  const url = `${localize(p ? `/products/${p.slug}` : "/", store)}${qs ? `?${qs}` : ""}`;
  const name = countryName(country, c.m.lang);
  if (!c.ui.actions.some((x) => x.url === url)) c.ui.actions.push({ label: (en ? `Order on our ${name} store${p ? `: ${p.name}` : ""}` : `前往${name}站下單${p ? `：${p.name}` : ""}`).slice(0, 60), url });
  const money3 = moneyFmt(store);
  return {
    use_local_store: true, country: name, button_shown: true,
    local_store_shipping: { fee_per_order: money3(store.shipping.fee), free_over: money3(store.shipping.freeOver), delivery_days_after_dispatch: store.shipping.days },
    ...(p && lineQtys.length ? { unit_price_per_line: lineQtys.map((n) => ({ qty: n, unit_price_one_face: money3([...p.pricing.tiers].reverse().find((t) => t.minQty <= n)?.unitPrice ?? p.pricing.tiers[0].unitPrice) })) } : {}),
    ...(p ? { local_store_price_tiers: p.pricing.tiers.map((t) => ({ from_qty: t.minQty, unit_price_one_face: money3(t.unitPrice) })), price_note: `If asked about price, quote unit_price_per_line (or these ${store.currency} tiers; approximate, one print face) — never this store's prices and never a total. Tiers apply per line: each design/colour/size is a separate line (e.g. 200 + 200 = two lines at the 200 tier). The exact total is shown at that store's checkout.` } : {}),
    note: `We have a dedicated ${name} store. Recommend the customer to order there (local currency, local delivery and payment): a button to it is shown below your message${p ? " and opens this product with their artwork" : ""}. Orders shipped to ${name} go through that store only: do not offer to order on this store instead, and do not create the order, make layouts or quote this store's prices for it in this chat (layouts made here do not carry over; the customer designs there, their uploaded artwork is carried over). You may quote the local store's shipping above. Never claim that store is cheaper or has better tier prices, and never invent a store name: every store is ${site.brand}. If the customer later asks for the link again, call get_shipping again — the button only appears in the reply where you call it.`,
  };
}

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
      if (!p) return { error: NO_SKU };
      // 全幅印花（整個商品表面都印你的圖，例如全印帆布袋）：顏色選項只是提把／滾邊等配件的顏色，商品本身的底色就是印上去的設計，可以是任何顏色（含白色、米白）
      // 與商品頁的「全幅印花」判斷相同
      const allOver = p.colors.length <= 1 && p.positions.length > 0 && p.methods.some((x) => x.code === "transfer" || x.code === "sublimation");
      return {
        sku: p.sku, name: p.name, url: localize(`/products/${p.slug}`, m), category: p.categoryName, summary: strip(p.summary, 300), description: strip(p.description, 900),
        material: p.material, size: p.sizeText, colours: p.colors.map((x) => x.name),
        ...(allOver ? { all_over_print: true, colour_note: "ALL-OVER PRINT: the customer's design (with any background colour they want — white, off-white, beige, any colour) covers the whole product surface. The colour option above is only the trim/handles/straps/base material colour, NOT the colour of the finished product. Never tell the customer this product is 'only black' or only one colour; explain the body can be any colour because it is printed, and the option name refers to the handles/trim." } : {}),
        sizes: p.sizes, min_qty: p.pricing.moq, production_days: p.leadDays,
        // 「起」價與商品卡、商品頁一致（最大數量級距的單價）；指定數量時用對應級距
        from_price: (() => { const r = priceRange(p.pricing.tiers); return r ? money(r.min) : null; })(),
        price_tiers: p.pricing.tiers.map((t) => ({ from_qty: t.minQty, unit_price_printing_included: money(t.unitPrice) })),
        pricing_note: "When you say a starting price (起 / from), use from_price exactly — it is what the product card and product page show. For a given quantity use the tier whose from_qty is the highest not above that quantity. Tiers apply to each order line separately (each colour, design or size is its own line: black 200 + white 200 = two lines of 200, priced at the 200 tier) — never say quantities are combined. These tier prices are approximate list prices for browsing only. Never add shipping or state a total from them. As soon as a layout is approved, call place_order confirm=false (it works before you have the contact details) and quote ONLY its unit_price, delivery and total.",
        print_positions: p.positions.map((x) => x.name), print_faces_note: "Each print position is a separate face that can carry its own design (e.g. A面 front, B面 back).", print_methods: p.methods.map((x) => x.name), can_design_online: p.positions.length > 0,
      };
    }
    case "lookup_order": {
      const no = S(args.order_no, 40).toUpperCase(), email = S(args.email, 120).toLowerCase();
      // 手機號碼比對：只看數字的最後 9 碼（09xx… 與 +886 9xx… 視為同一支）
      const tail = (v: string) => v.replace(/\D/g, "").slice(-9);
      const phone = tail(S(args.phone, 40));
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
          return mine.length ? { found: true, orders: mine.map(summary), note: "These are the signed-in customer's latest orders. Orders placed as a guest are not listed here; offer send_order_links if one is missing." } : { found: false, message: "This account has no orders. If they ordered as a guest (without signing in), the order is not in the account: offer send_order_links to email them the order links (ask which email they used, default the account email), or ask for the order number plus the order email/phone." };
        }
        [o] = await db.select().from(schema.orders).where(and(eq(schema.orders.orderNo, no), eq(schema.orders.userId, c.user.id)));
        if (!o) {
          // 會員用訂單編號查，但那張是訪客單：要對得上下單時的 Email 或手機才給看
          const [g] = await db.select().from(schema.orders).where(eq(schema.orders.orderNo, no));
          const okG = !!g && ((!!email && g.contactEmail.trim().toLowerCase() === email) || (phone.length >= 8 && tail(g.contactPhone ?? "") === phone) || g.contactEmail.trim().toLowerCase() === c.user.email.toLowerCase());
          if (!g || !okG) return { found: false, message: "No order with this number on the signed-in customer's account. It may have been placed as a guest: ask for the email or mobile number used on the order, or offer send_order_links." };
          o = g;
        }
      } else {
        if (!no || (!email && phone.length < 8)) return { found: false, message: "Ask for the order number and either the email or the mobile number used on the order. If they don't have the order number, use send_order_links with the email they used when ordering." };
        if (!(await lookupAttempt(c.who))) return { found: false, message: "Too many lookups today. Ask the customer to sign in to see their orders, or contact us." };
        [o] = await db.select().from(schema.orders).where(eq(schema.orders.orderNo, no));
        // 訂單編號或 Email 對不上一律回同樣的訊息，不透露訂單是否存在
        const okEmail = !!email && o?.contactEmail.trim().toLowerCase() === email;
        const okPhone = phone.length >= 8 && !!o && tail(o.contactPhone ?? "") === phone;
        if (!o || (!okEmail && !okPhone)) return { found: false, message: "No order matches this order number with that email or phone number." };
      }
      const items = await db.select().from(schema.orderItems).where(eq(schema.orderItems.orderId, o.id));
      // 只回狀態與物流，不回收件人姓名、電話、地址
      return {
        found: true, ...summary(o), items: items.map((i) => ({ name: i.name, qty: i.qty })),
        tracking_no: o.trackingNo, carrier: o.trackingCarrier, tracking_url: o.trackingNo ? trackingUrl(o.trackingNo, m.locale) : null,
        note: c.user ? `The customer can open the full order under ${localize("/account", m)}.` : "The customer can open the full order from the link in their order email.",
      };
    }
    case "send_order_links": {
      const email = (S(args.email, 120) || (c.user?.email ?? "")).trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.endsWith(".local")) return { sent: false, message: "Ask for the email address used when ordering." };
      if (!(await lookupAttempt(c.who))) return { sent: false, message: "Too many lookups today. Ask them to use the Find my order page or contact us." };
      const { sendOrderLinks } = await import("@/lib/order-notify");
      const ok = await sendOrderLinks(email, m);
      return { sent: ok, email, find_page: localize("/orders/find", m), message: ok ? "If any orders were placed with this email, the links have just been emailed there (tell them to check spam too). Don't claim whether orders exist." : "Could not send right now (maybe sent less than 10 minutes ago). Point them to the Find my order page." };
    }
    case "create_artwork": {
      if (!aiConfig()) return { error: "AI artwork is not available right now." };
      const style = S(args.style, 20), photo = S(args.photo_url, 200);
      const m2 = /^\/files\/uploads\/([A-Za-z0-9_-]+\.(?:png|jpe?g|webp))$/.exec(photo);
      const image = m2 ? (await readStored(["uploads", m2[1]]))?.data ?? null : null;
      if (photo && !image) return { error: "The uploaded photo could not be found; ask the customer to upload it again." };
      // AI 繪圖做不出真正的透明背景（會畫出假的灰白棋盤格，印出來就是一片格子）：去背一律用 remove_background
      if (/transparen|去背|透明|remove (the )?background|no background|without (a )?background|cut ?out/i.test(S(args.description, 300))) return { error: image ? "create_artwork cannot make a transparent background (it would draw a fake checkerboard). Call remove_background with this photo_url instead; for a different background colour use preview_layout's background on the cut-out image." : "create_artwork cannot make a transparent background. Draw it on a plain solid background instead (describe the background colour), or use remove_background on an uploaded image." };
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
      if (!p) return { error: NO_SKU };
      const en = m.locale !== "zh-TW";
      const art = S(args.artwork_url, 200);
      if (art && !(await uploadOk(art))) return { error: MISSING_IMAGE };
      const okArt = !!art;
      const text = S(args.text, 40);
      const q = new URLSearchParams();
      if (okArt) q.set("art", art);
      const notes: string[] = [];
      const color = S(args.color, 60), size = S(args.size, 60);
      if (color) { const hit = p.colors.find((x) => x.name.toLowerCase() === color.toLowerCase()); if (hit) q.set("color", hit.name); else notes.push(`colour "${color}" not found; options: ${p.colors.map((x) => x.name).join(", ")}`); }
      if (size) { const hit = p.sizes.find((x) => x.toLowerCase() === size.toLowerCase()); if (hit) q.set("size", hit); else notes.push(`size "${size}" not found; options: ${p.sizes.join(", ")}`); }
      const qty = N(args.qty);
      if (qty != null) { if (qty >= p.pricing.moq && qty <= 100000) q.set("qty", String(Math.floor(qty))); else notes.push(`quantity must be at least ${p.pricing.moq}`); }
      if (notes.length) return { error: notes.join("; ") + ". Ask the customer, then call again." };
      let auto = args.auto === true || args.auto === "true";
      if (auto && !p.positions.length && !okArt) return { error: "This product has no online designer; it needs an uploaded artwork file (artwork_url) to order automatically." };
      if (auto && !okArt && !text) return { error: "Automatic layout needs artwork_url or text." };
      if (auto) {
        q.set("auto", "1"); if (text && p.positions.length) q.set("text", text);
        // 有一整片底色的 Logo：整面用同一個底色（同 preview_layout）
        const m2 = okArt ? /\/files\/uploads\/([A-Za-z0-9._-]+)$/.exec(art) : null;
        const file = m2 ? await readStored(["uploads", m2[1]]) : null;
        const edge = file ? await solidEdgeColor(file.data) : null;
        if (edge) q.set("bg", edge);
      }
      if (!p.positions.length && !auto) return { error: "This product cannot be designed online; the customer can order it from the product page.", url: localize(`/products/${p.slug}`, m) };
      const qs = q.toString();
      const url = `${localize(`/products/${p.slug}`, m)}${qs ? `?${qs}` : ""}`;
      const label = `${auto ? (en ? "Lay out & add to cart" : "幫我排版並加入購物車") : en ? "Design" : "開始排版"}：${p.name}`.slice(0, 60);
      if (!c.ui.actions.some((x) => x.url === url)) c.ui.actions.push({ label, url });
      return { button_shown: true, auto, with_artwork: okArt, with_text: !!text, after_click: auto ? "The layout is done automatically, the item goes to the cart and checkout opens with any details saved by fill_checkout. The customer checks the preview, delivery and total, then pays." : "The product page opens with the artwork ready." };
    }
    case "preview_layout": {
      // 一則回覆只能顯示一張排版預覽（第二張會蓋掉第一張）：多個版本一次做一個
      if (c.ui.layout) return { error: "Only ONE preview can be shown per reply and one is already being shown. Do not call preview_layout again now: tell the customer this preview shows the first version, and that you will make the next version (e.g. the other background) after they confirm or comment on this one." };
      const p = await productBySku(S(args.sku, 30), m);
      if (!p) return { error: NO_SKU };
      if (!p.positions.length) return { error: "This product has no online designer; order it with the artwork file attached (place_order without design_id)." };
      // 每一面各自的設計（主設計＋其他面），位置要是這個商品真的有的面
      const posOf = (name: string) => { const n = name.trim().toLowerCase(); return n ? p.positions.find((x) => x.name.toLowerCase() === n || x.code.toLowerCase() === n || x.name.toLowerCase().includes(n) || n.includes(x.name.toLowerCase())) ?? null : p.positions[0]; };
      const okUrl = (u: string) => /^\/files\/uploads\/[A-Za-z0-9_-]+\.(png|jpe?g|webp)$/.test(u);
      // 商品有多種顏色時一定要先問客戶要哪一色（不然預覽會用預設色，客戶以為是他要的顏色）
      const color = S(args.color, 60), size = S(args.size, 60);
      const hitC = p.colors.find((x) => x.name.toLowerCase() === color.toLowerCase());
      if (color && !hitC) return { error: `colour "${color}" not found; options: ${p.colors.map((x) => x.name).join(", ")}` };
      if (!hitC && p.colors.length > 1) return { error: `This product comes in several colours: ${p.colors.map((x) => x.name).join(", ")}. Ask the customer which colour they want (do not pick one yourself), then call again with color.` };
      const prodColor = hitC ?? p.colors[0];
      const dark = (hex?: string) => { const m2 = /^#?([0-9a-f]{6})$/i.exec(hex ?? ""); if (!m2) return false; const n = parseInt(m2[1], 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) < 110; };
      const rawFaces = [{ position: S(args.position, 40), artwork_url: args.artwork_url, text: args.text, text_color: args.text_color, background: args.background, fit: args.fit, placement: args.placement, scale: args.scale }, ...(Array.isArray(args.faces) ? (args.faces as Args[]).slice(0, 8) : [])];
      const faces: { code: string; art?: string; text?: string; tc?: string; bg?: string; fit?: string; pos?: string; size?: number }[] = [];
      for (const f of rawFaces) {
        const art = S(f.artwork_url, 200), text = S(f.text, 40), bgc = S(f.background, 20).toLowerCase(), fit = S(f.fit, 10), tcIn = S(f.text_color, 20).toLowerCase();
        if (tcIn && !/^#[0-9a-f]{6}$/.test(tcIn)) return { error: "text_color must be a hex colour like #FFFFFF" };
        if (!art && !text && !bgc) continue;
        const pos = posOf(S(f.position, 40));
        if (!pos) return { error: `This product has no print position "${S(f.position, 40)}". It only has: ${p.positions.map((x) => x.name).join(", ")}. Tell the customer that face is not available.` };
        if (art && !(okUrl(art) && (await uploadOk(art)))) return { error: `${pos.name}: ${MISSING_IMAGE}` };
        if (bgc && !/^#[0-9a-f]{6}$/.test(bgc)) return { error: "background must be a hex colour like #FF8C00" };
        if (faces.some((x) => x.code === pos.code)) return { error: `Two designs were given for ${pos.name}; combine them into one face.` };
        let place = S(f.placement, 10).toLowerCase(), scale = Number(f.scale);
        // 筒狀頭巾／圍脖：印刷區的「上方」才是效果圖正面的中間（放「中間」會跑到下面的折邊），尺寸太大會繞到看不見的側面
        if (TUBE_FRONT.has(p.sku) && (!place || place === "center")) { place = "top"; if (!Number.isFinite(scale)) scale = 40; }
        // 圖片本身有一整片底色（例如藍底白字的 Logo）而沒有指定底色：整面自動用那個顏色，
        // 不然印出來只有中間一小塊有色方塊、四周空白或透明，看起來像排錯
        let autoBg = "";
        if (art && !bgc && fit !== "cover") {
          const m = /\/files\/uploads\/([A-Za-z0-9._-]+)$/.exec(art);
          const file = m ? await readStored(["uploads", m[1]]) : null;
          autoBg = file ? (await solidEdgeColor(file.data)) ?? "" : "";
        }
        const bgFinal = bgc || autoBg;
        // 文字顏色：沒指定時依底色（或商品顏色）自動黑白，避免黑衣服印黑字看不到
        const tc = text ? tcIn || (dark(bgFinal || prodColor?.hex) ? "#ffffff" : "#111111") : "";
        faces.push({ code: pos.code, ...(art ? { art } : {}), ...(text ? { text, tc } : {}), ...(bgFinal ? { bg: bgFinal } : {}), ...(fit === "cover" ? { fit } : {}),
          ...(["center", "top", "bottom", "left", "right"].includes(place) ? { pos: place } : {}), ...(Number.isFinite(scale) && scale >= 10 && scale <= 100 ? { size: Math.round(scale) } : {}) });
      }
      if (!faces.length) return { error: "Need artwork_url and/or text for at least one face." };
      const q = new URLSearchParams({ auto: "1", chat: "1", faces: JSON.stringify(faces) });
      if (hitC) q.set("color", hitC.name);
      const hitS = p.sizes.find((x) => x.toLowerCase() === size.toLowerCase());
      if (size && !hitS) return { error: `size "${size}" not found; options: ${p.sizes.join(", ")}` };
      if (hitS) q.set("size", hitS);
      const qty = N(args.qty);
      if (qty != null && qty >= p.pricing.moq) q.set("qty", String(Math.floor(qty)));
      c.ui.layout = { url: `${localize(`/products/${p.slug}`, m)}?${q}`, sku: p.sku, name: p.name, ...(hitC ? { color: hitC.name } : {}), ...(hitS ? { size: hitS } : {}) };
      // 實際套用的設定：AI 只能照這份描述，不可以說出沒有套用的設定（例如沒設底色卻說「已設定藍底」）
      const applied = faces.map((f) => ({ face: p.positions.find((x) => x.code === f.code)?.name, product_colour: prodColor?.name ?? null, artwork: !!f.art, text: f.text ?? null, text_colour: f.tc ?? null, background: f.bg ?? null, background_from_artwork: !!f.bg && !rawFaces.some((r) => S(r.background, 20).toLowerCase() === f.bg), fill: f.fit === "cover" ? "fills the whole area" : "whole image visible", placement: TUBE_FRONT.has(p.sku) && f.pos === "top" ? "front, centred (as seen on the preview)" : f.pos ?? "default", scale_percent: f.size ?? 80 }));
      return { preview_started: true, product: p.name, applied, note: "Describe the layout ONLY with the settings in applied (do not claim any colour, size or position that is not listed). If background_from_artwork is true, say the background colour was matched to the artwork's own background so the whole piece is that colour. The layout preview (one image per face) is being created on the customer's screen with confirm / adjust buttons. Tell them briefly to check the preview and press 確認 if they like it. Do NOT call place_order until their message contains [design: ID]." };
    }
    case "place_order": {
      let p = await productBySku(S(args.sku, 30), m);
      if (!p) {
        // SKU 打錯（模型偶爾會自己編）：用這段對話最後確認的排版找回商品
        for (const id of [S(args.design_id, 40), ...[...(c.designs ?? [])].reverse().map((d) => d.id)].filter(Boolean)) {
          const [d] = await db.select({ productId: schema.designs.productId }).from(schema.designs).where(eq(schema.designs.id, id));
          const [row] = d ? await db.select({ sku: schema.products.sku }).from(schema.products).where(eq(schema.products.id, d.productId)) : [];
          if (row && (p = await productBySku(row.sku, m))) break;
        }
      }
      if (!p) return { error: NO_SKU };
      const en = m.locale !== "zh-TW";
      const problems: string[] = [];
      const color = S(args.color, 60), size = S(args.size, 60);
      // 沒帶顏色時，用這段對話裡同商品最後一次排版預覽的顏色（客戶已經選過，不要再問）
      const pick = (x: string) => p.colors.find((y) => y.name.toLowerCase() === x.toLowerCase())?.name;
      const colorName = p.colors.length ? (pick(color) ?? pick(c.previewOpts?.[p.sku]?.color ?? "") ?? (p.colors.length === 1 ? p.colors[0].name : null)) : null;
      const linesHaveColour = Array.isArray(args.sizes) && (args.sizes as Args[]).length > 0 && (args.sizes as Args[]).every((x) => S(x.color, 60));
      if (p.colors.length > 1 && !colorName && !linesHaveColour) problems.push(`colour missing: pass color (use the colour the customer already chose for the preview; ask only if they never said one): ${p.colors.map((x) => x.name).join(", ")}`);
      const findSize = (x: string) => (p.sizes.length ? (p.sizes.find((y) => y.toLowerCase() === x.toLowerCase()) ?? (p.sizes.length === 1 ? p.sizes[0] : null) ?? (x ? null : p.sizes.find((y) => y === c.previewOpts?.[p.sku]?.size) ?? null)) : null);
      // 多個尺寸（例如 S 2 件、M 5 件）：每個尺寸一行，同一個排版
      const breakdown = (Array.isArray(args.sizes) ? (args.sizes as Args[]) : []).map((x) => ({ size: S(x.size, 60) || size, color: S(x.color, 60), design: S(x.design_id, 40), qty: Math.floor(N(x.qty) ?? 0) })).filter((x) => x.qty > 0);
      // 每一行可以有自己的顏色（例如黑 200＋白 200），沒寫就用整張單的顏色
      const sizeLines: { sizeName: string | null; colorName: string | null; design: string; qty: number }[] = breakdown.length ? breakdown.map((x) => ({ sizeName: findSize(x.size), colorName: x.color ? (pick(x.color) ?? null) : colorName, design: x.design, qty: x.qty })) : [{ sizeName: findSize(size), colorName, design: "", qty: Math.floor(N(args.qty) ?? 0) }];
      const badColor = breakdown.filter((x) => x.color && !pick(x.color));
      if (badColor.length && p.colors.length) problems.push(`unknown colour ${badColor.map((x) => `"${x.color}"`).join(", ")}: use one of ${p.colors.map((x) => x.name).join(", ")}`);
      if (p.sizes.length > 1 && sizeLines.some((x) => !x.sizeName)) problems.push(`choose a size for every line (use sizes=[{size, qty}] for several sizes): ${p.sizes.join(", ")}`);
      const sizeName = sizeLines[0].sizeName;
      const qty = sizeLines.reduce((a, x) => a + x.qty, 0);
      if (sizeLines.some((x) => x.qty < p.pricing.moq)) problems.push(`quantity per size must be at least ${p.pricing.moq}`);
      const art = S(args.artwork_url, 200), text = S(args.text, 80);
      if (art && !(await uploadOk(art))) return { ok: false, problems: [MISSING_IMAGE] };
      const okArt = !!art;
      // 排版：用 AI 給的 design_id；沒給或給錯時，自動用這段對話裡客戶最後確認（或打字同意）的那一個同商品排版
      let design: typeof schema.designs.$inferSelect | undefined;
      const given = S(args.design_id, 40) || sizeLines.find((x) => x.design)?.design || "";
      const candidates = [...new Set([given, ...[...(c.designs ?? [])].reverse().map((d) => d.id)].filter(Boolean))];
      let other: typeof schema.designs.$inferSelect | undefined;
      for (const id of candidates) {
        const [d] = await db.select().from(schema.designs).where(eq(schema.designs.id, id));
        if (d?.productId === p.id) { design = d; break; }
        if (d && !other && id === (c.designs ?? []).at(-1)?.id) other = d;
      }
      if (!design && p.positions.length) {
        if (other) {
          const [op] = await db.select({ sku: schema.products.sku, name: schema.products.name }).from(schema.products).where(eq(schema.products.id, other.productId));
          problems.push(`the customer's confirmed layout is for ${op?.sku} "${op?.name}", not ${p.sku}: call place_order with sku ${op?.sku}`);
        } else problems.push("no confirmed layout for this product yet: show it with preview_layout and ask the customer to press the ✓ confirm button under the preview (or say OK)");
      }
      // 同一張單多個設計（例如黑底款＋白底款）：每一行自己的排版，必須是同一個商品
      const lineDesigns = new Map<string, typeof schema.designs.$inferSelect>();
      for (const id of new Set(sizeLines.map((x) => x.design).filter(Boolean))) {
        const [d] = await db.select().from(schema.designs).where(eq(schema.designs.id, id));
        if (d?.productId === p.id) lineDesigns.set(id, d);
        else problems.push(`design_id ${id} on a line is not a confirmed layout of ${p.sku}: use the [design: …] ID of that version's confirmed preview`);
      }
      if (!design && !okArt && !text) problems.push("artwork_url (create_artwork or an uploaded image) and/or text to print is needed");
      // 備註不可以夾帶設計修改（換色、改字、放大…）：工廠照確認的排版印，不會看備註
      const noteIn = S(args.note, 1500);
      if (/(改|換|變)(成|為)?.{0,12}色|顏色|色號|放大|縮小|字體|改字|換字|移到|位置|去背|recolou?r|colou?r|bigger|smaller|font|move the|change the (logo|text|design)/i.test(noteIn)) problems.push("the note contains design changes, which are NOT allowed: the factory prints the confirmed layout exactly and never reads notes. Remove them from note. If the customer wants the change, make a new preview with the change (create_artwork for recolouring, preview_layout for size/position/text) and get it confirmed; if you cannot do it, tell them honestly it will be printed exactly as the confirmed preview");
      if (problems.length) return { ok: false, problems };
      // 有確認過的排版：印刷面跟著排版上有設計的面（例如 A面＋B面），價格才會正確
      const printsOf = (dd: typeof design): PrintSelection[] => {
        const designFaces = dd ? Object.entries(dd.data ?? {}) : [];
        return designFaces.length
          ? designFaces.flatMap(([code, d]) => {
              const methodCode = p.pricing.printPrices.find((r) => r.positionCode === code && r.areaCode === d.areaCode)?.methodCode;
              return methodCode ? [{ positionCode: code, areaCode: d.areaCode, methodCode, colors: 1 }] : [];
            })
          : defaultPrints(p);
      };
      const designOf = (x: (typeof sizeLines)[number]) => (x.design ? lineDesigns.get(x.design) : undefined) ?? design;
      const lines = sizeLines.map((x, i) => ({ id: `chat${i}`, productId: p.id, qty: x.qty, colorName: x.colorName, sizeName: x.sizeName, prints: printsOf(designOf(x)), designId: designOf(x)?.id ?? null }));
      const multiDesign = new Set(lines.map((x) => x.designId)).size > 1;
      // 寄送國家：任何站都能寄到其他國家，運費依國家計算
      const dest = S(args.country, 2).toUpperCase();
      if (dest && !isDestination(dest)) return { ok: false, problems: [`we do not ship to "${dest}" — ask the customer for another country`] };
      const shipTo = dest || m.country;
      // 寄到有自己站的國家（例如日本）：請客戶到那個國家的站下單（當地幣別、當地運費與付款）
      const local = await localSite(shipTo, { ...args, sku: p.sku, line_qtys: sizeLines.map((x) => x.qty) }, c);
      if (local) return { ok: false, ...local };
      const priced = await priceCart(lines, shipTo);
      const bad = priced.lines.find((x) => !x.ok);
      if (bad || priced.lines.length !== lines.length) return { ok: false, problems: [bad && !bad.ok ? bad.error : "cannot price this product"] };
      const quotes = priced.lines.flatMap((x) => (x.ok ? [x.quote] : []));
      const l = priced.lines[0] as Extract<(typeof priced.lines)[number], { ok: true }>;
      const ship = priced.shipping.find((x) => x.mode === "air") ?? priced.shipping.find((x) => x.flat);
      const total = computeTotals(quotes, ship?.fee ?? 0, 0);
      const money2 = moneyFmt(m);
      const itemsTotal = quotes.reduce((a, q) => a + q.total, 0);
      const summary = { layout_confirmed: !!design, product: p.name, ship_to: countryName(shipTo, m.lang), ...(new Set(lines.map((x) => x.colorName)).size > 1 ? {} : { colour: lines[0].colorName }), ...(lines.length > 1 ? { lines: lines.map((x, i) => ({ ...(x.colorName !== lines[0].colorName || new Set(lines.map((y) => y.colorName)).size > 1 ? { colour: x.colorName } : {}), size: x.sizeName, qty: x.qty, unit_price: money2(quotes[i].unitAllIn), line_total: money2(quotes[i].total), ...(multiDesign ? { design: `layout ${[...new Set(lines.map((y) => y.designId))].indexOf(x.designId) + 1}` } : {}) })) } : { size: sizeName, unit_price: money2(l.quote.unitAllIn) }), qty, print: l.labels?.join(" + "), items_total: money2(itemsTotal), delivery: money2(ship?.fee ?? 0), total: money2(total.total), artwork: okArt, text: text || null };
      const c0 = { name: S(args.name, 80), phone: S(args.phone, 40), email: S(args.email, 120).toLowerCase(), address: S(args.address, 300), postcode: S(args.postcode, 12), city: S(args.city, 80), region: S(args.region, 80), company: S(args.company, 120), taxId: S(args.tax_id, 20), idNo: shipTo === "TW" && TW_ID_ENABLED ? normTwId(args.id_number) : "" };
      const missing = (["name", "phone", "email", "address", ...(shipTo === "TW" ? (TW_ID_ENABLED ? ["idNo"] : []) : ["city", "postcode"])] as (keyof typeof c0)[]).filter((k) => !c0[k]).map((k) => (k === "idNo" ? "id_number (recipient's 身分證字號)" : k));
      if (c0.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c0.email)) missing.push("email (invalid)" as never);
      if (c0.idNo && !validCustomsId(c0.idNo)) missing.push("id_number (invalid: the 身分證字號 / 統一編號 check digit is wrong — ask the customer to check it)" as never);
      if (isCompanyId(c0.idNo) && !c0.company) missing.push("company (full company name — needed because id_number is a company 統一編號)" as never);
      if (isCompanyId(c0.idNo)) c0.taxId = c0.idNo;
      if (args.confirm !== true && args.confirm !== "true") return { ok: true, quote_only: true, summary, missing_details: missing, ...(shipTo === "TW" ? { ezway_reminder: "Shipping to Taiwan: when you ask for or repeat the recipient name and mobile, remind the customer that the name must be their real legal name exactly as verified in the EZ WAY 易利委 app (no nickname / English name / company name) and the mobile must be registered in EZ WAY, or customs returns the parcel." } : {}), never_show: "design IDs / [design: …] codes — call the versions by their description (e.g. 黑底款, 白底款)", next: missing.length ? "Ask for the missing details, show the summary, and get the customer's OK before confirm=true." : "Show the summary and ask the customer to confirm before calling again with confirm=true." };
      if (missing.length) return { ok: false, missing_details: missing };
      const key = `chatorder:${c.who}`, day = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
      const [u] = await db.select({ n: schema.aiUsage.count }).from(schema.aiUsage).where(and(eq(schema.aiUsage.who, key), eq(schema.aiUsage.day, day)));
      if ((u?.n ?? 0) >= CHAT_ORDERS) {
        c.ui.actions.push({ label: en ? `Order ${p.name} on the product page` : `到商品頁下單：${p.name}`, url: localize(`/products/${p.slug}`, m), kind: "design" });
        return { ok: false, error: "Order limit in chat reached for today. A button to the product page is shown below your message: tell the customer to use it (they design and check out there) or contact us." };
      }
      const note = [design ? "" : text ? `${en ? "Text to print" : "印刷文字"}：${text}` : "", S(args.note, 1500), design ? (en ? "(Ordered via online chat; layout confirmed by the customer)" : "（線上客服下單，客戶已確認排版）") : en ? "(Ordered via online chat; please lay out the attached artwork)" : "（線上客服下單，請依附件設計檔排版）"].filter(Boolean).join("\n");
      const phone = c0.phone.startsWith("+") ? c0.phone.replace(/[^\d+ ]/g, "") : intlPhone(m.dial, c0.phone);
      const r = await placeOrder({ items: lines.map((line) => ({ ...line, designId: line.designId ?? design?.id ?? null, artworkUrl: !line.designId && !design && okArt ? art : null })), contactName: c0.name, contactPhone: phone, contactEmail: c0.email, address: c0.address, postcode: c0.postcode, city: c0.city, region: c0.region, company: c0.company, taxId: c0.taxId, recipientIdNo: c0.idNo, recipientType: isCompanyId(c0.idNo) ? "company" : "person", note, mode: "air", zoneCode: shipTo }, m, c.tracking ?? {});
      if (!("orderNo" in r.body)) return { ok: false, error: r.body.error };
      await db.insert(schema.aiUsage).values({ who: key, day, count: 1 }).onConflictDoUpdate({ target: [schema.aiUsage.who, schema.aiUsage.day], set: { count: sql`${schema.aiUsage.count} + 1` } });
      const payTotal = money2(r.body.total);
      if (r.body.payUrl) c.ui.actions.push({ label: `${en ? "Pay now" : "前往付款"} ${payTotal}`, url: r.body.payUrl, kind: "pay" });
      if (r.body.cardUrl) c.ui.actions.push({ label: `${en ? "Pay by card (Stripe)" : "信用卡付款（Stripe）"} ${payTotal}`, url: r.body.cardUrl, kind: "pay" });
      if (r.body.paypalUrl) c.ui.actions.push({ label: `PayPal ${payTotal}`, url: r.body.paypalUrl, kind: "pay" });
      c.ui.actions.push({ label: `${en ? "View order" : "查看訂單"} ${r.body.orderNo}`, url: r.body.orderUrl, kind: "order" });
      return { ok: true, order_no: r.body.orderNo, total: payTotal, payment_button_shown: !!r.body.payUrl, note: "Order created and waiting for payment. Tell the customer to press the payment button (the order page link also lets them pay later). Production starts after payment and our artwork check." };
    }
    case "get_shipping": {
      const cc = S(args.country, 2).toUpperCase();
      const local = await localSite(cc, args, c);
      if (local) return local;
      const rule = isDestination(cc) ? shippingTo(cc, m) : null;
      if (!rule) return { ships: false, note: "We do not ship to this country; ask the customer for another destination or give the store contact." };
      const money3 = moneyFmt(m);
      return { ships: true, country: countryName(cc, m.lang), fee_per_order: money3(rule.fee), free_over: money3(rule.freeOver), delivery_days_after_dispatch: rule.days, note: "Flat fee per order, free when goods + printing reach free_over. To order, pass country to place_order; its total includes this shipping." };
    }
    case "remove_background": {
      if (!aiConfig()) return { error: "AI is not available right now." };
      const photo = S(args.photo_url, 200);
      const mm = /^\/files\/uploads\/([A-Za-z0-9_-]+\.(?:png|jpe?g|webp))$/.exec(photo);
      const image = mm ? (await readStored(["uploads", mm[1]]))?.data ?? null : null;
      if (!image) return { error: "The uploaded image could not be found; ask the customer to upload it again." };
      try {
        const png = await generateAiImage({ mode: "cutout", styleId: "", prompt: S(args.subject, 80), image }, c.who, c.isMember);
        const url = await saveRandom("uploads", ".png", png);
        c.ui.images.push(url);
        return { image_url: url, shown_to_customer: true, note: "Transparent PNG. Ask if it looks right, then continue (which product, preview_layout)." };
      } catch (e) {
        const code = e instanceof AiError ? e.code : "provider";
        return { error: code === "limit" || code === "cap" ? "Today's background-removal allowance is used up; they can use the original image, upload a file without background, or try tomorrow." : "Background removal failed; suggest using the original or trying again." };
      }
    }
    case "notify_store": {
      const summary = S(args.summary, 300);
      if (!summary) return { error: "summary is required" };
      c.ui.handoff = summary;
      return { notified: true, note: "The store staff have been notified with this summary. Tell the customer their request has been passed to our staff, who will reply in this chat (and by email if they gave one) — do not promise a time, a refund or a result." };
    }
    case "show_bulk_link": {
      // 只有客戶自己提到公司／批發／大量，或數量 500 以上才給企業採購按鈕（模型有時會主動推薦，造成干擾）
      const said = c.lastUser ?? "";
      const nums = (said.replace(/[,，]/g, "").match(/\d{3,}/g) ?? []).map(Number);
      if (!/公司|企業|批發|團購|大量|大宗|採購|尾牙|活動|bulk|wholesale|corporate|company|business|event/i.test(said) && !nums.some((n) => n >= 500)) {
        return { error: "Not a bulk request — the customer did not ask for corporate/wholesale or 500+ pieces. Do not mention the corporate site." };
      }
      const en = m.locale !== "zh-TW", url = bulkUrl(m.code);
      if (!c.ui.actions.some((x) => x.url === url)) c.ui.actions.push({ label: en ? "Bulk & corporate orders – Ether Gifts" : "企業採購／大量訂購（以泰禮品）", url, kind: "external" });
      return { button_shown: true, url, note: "Explain that bulk and corporate orders are handled by our corporate site Ether Gifts (以泰禮品), which offers volume pricing, more products and dedicated quotes; the button opens it in a new tab. They can still order smaller quantities here." };
    }
    case "show_style_options": {
      const en = m.locale !== "zh-TW";
      c.ui.choices = [
        { label: en ? "✂ Remove background" : "✂ 幫我去背", text: en ? "Please remove the background of this image" : "請幫這張圖去背" },
        { label: en ? "Use the original" : "原圖直接用", text: en ? "Use the original image as it is" : "這張圖不用改，原圖直接用" },
        ...AI_STYLES.map((s) => ({ label: en ? s.en : s.zh, text: en ? `Use the ${s.en} style` : `用「${s.zh}」風格` })),
      ];
      return { shown: AI_STYLES.map((s) => `${s.id} (${s.zh})`), note: "Buttons are shown; ask them to pick one. They can also describe their own changes. Each restyle uses 1 of 5 daily AI designs (background removal does not)." };
    }
    case "fill_checkout": {
      const map: Record<string, [string, number]> = { name: ["name", 60], phone: ["phone", 30], email: ["email", 120], company: ["company", 100], tax_id: ["taxId", 8], id_number: ["recipientIdNo", 12], postcode: ["postcode", 12], city: ["city", 60], region: ["region", 60], address: ["address", 200], note: ["note", 500] };
      const out: Record<string, string> = {};
      for (const [k, [key, max]] of Object.entries(map)) { const v = S(args[k], max); if (v) out[key] = v; }
      if (out.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(out.email)) return { error: "The email looks invalid; ask the customer again." };
      if (out.phone) out.phone = out.phone.replace(/[^\d+]/g, "");
      if (!TW_ID_ENABLED) { delete out.recipientIdNo; delete out.recipientType; }
      if (out.recipientIdNo) { out.recipientIdNo = normTwId(out.recipientIdNo); if (!validCustomsId(out.recipientIdNo)) return { error: "The 身分證字號 / 統一編號 check digit is wrong; ask the customer to check it." }; if (isCompanyId(out.recipientIdNo)) { out.taxId = out.recipientIdNo; out.recipientType = "company"; delete out.recipientIdNo; } }
      if (!Object.keys(out).length) return { error: "nothing to save" };
      c.ui.prefill = { ...(c.ui.prefill ?? {}), ...out };
      const need = ["name", "phone", "email", "address", ...(m.code === "tw" ? ["postcode", ...(!TW_ID_ENABLED ? [] : out.recipientType === "company" ? ["company"] : ["recipientIdNo"])] : ["city", "postcode"])].filter((k) => !out[k]);
      return { saved: Object.keys(out), still_missing: need, note: "Checkout will be filled in on this device. The customer can still edit everything there." };
    }
    default:
      return { error: `unknown tool ${name}` };
  }
}
