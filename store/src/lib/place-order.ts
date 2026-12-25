import "server-only";
import { TW_ID_ENABLED, normTwId, validTaxId, validTwId } from "./tw-id";
import { randomInt } from "node:crypto";
import { inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { getUser } from "@/lib/auth";
import type { trackingFromCookies } from "@/lib/ga-server";
import type { metaFromRequest } from "@/lib/meta-track";
import type { attributionFromRequest } from "@/lib/attribution";
import { guestUserId, newAccessKey } from "@/lib/order-access";
import { priceCart, sanitizeLines } from "@/lib/checkout";
import { computeTotals } from "@/lib/pricing";
import { dictFor } from "@/i18n";
import { payOptions } from "@/lib/pay-options";
import { localize, type Market } from "@/config/markets";
import { isDestination } from "@/config/destinations";

const clip = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
/** 只接受本站 /files/ 下的檔案路徑 */
const fileUrl = (v: unknown) => (typeof v === "string" && /^\/files\/[\w\-./%]+$/.test(v) && !v.includes("..") ? v : null);

function orderNo() {
  const d = new Date();
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  return `G${ymd}${String(randomInt(0, 1_000_000)).padStart(6, "0")}`;
}

export type PlaceResult = { status: number; body: { error: string } | { orderNo: string; payUrl: string | null; paypalUrl?: string | null; cardUrl?: string | null; orderUrl: string; total: number } };
type Tracking = Partial<ReturnType<typeof trackingFromCookies> & ReturnType<typeof metaFromRequest> & ReturnType<typeof attributionFromRequest>>;

/** 建立訂單（結帳頁與線上客服共用）；金額一律由伺服器重算。source 會記在訂單上方便後台辨識 */
export async function placeOrder(body: Record<string, unknown> | null, m: Market, tracking: Tracking): Promise<PlaceResult> {
  const E = dictFor(m).errors;
  // 沒登入也能下單（訪客結帳），訂單用專屬連結查看
  const user = await getUser();
  const userId = user?.id ?? (await guestUserId()), accessKey = newAccessKey();
  const lines = sanitizeLines(body?.items);
  if (!body || !lines?.length) return { status: 400, body: { error: E.emptyCart } };

  // 寄送國家（任何站都能寄到其他國家）；台灣用台灣的地址格式，其他國家要填城市與郵遞區號
  const dest = isDestination(typeof body.zoneCode === "string" ? body.zoneCode : null) ? String(body.zoneCode) : m.country;
  const tw = dest === "TW";
  const contact = {
    contactName: clip(body.contactName, 80), contactPhone: clip(body.contactPhone, 40), contactEmail: clip(body.contactEmail, 120),
    address: clip(body.address, 300), postcode: (tw ? clip(body.postcode, 10).replace(/\D/g, "") : clip(body.postcode, 12).toUpperCase()) || null,
    // 寄台灣的報關證號：個人填身分證字號；公司收件用統一編號（送供應商時是「公司名稱 統編」）
    recipientIdNo: !tw || !TW_ID_ENABLED ? null : body.recipientType === "company" ? normTwId(body.taxId) || null : normTwId(body.recipientIdNo) || null,
    city: clip(body.city, 80) || null, region: clip(body.region, 80) || null, country: dest, company: clip(body.company, 120) || null, taxId: clip(body.taxId, 20) || null, note: clip(body.note, 2000) || null,
  };
  if (!contact.contactName || !contact.contactPhone || !contact.address || (!tw && (!contact.city || !contact.postcode)) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.contactEmail)) {
    return { status: 400, body: { error: E.incomplete } };
  }
  // 寄台灣：報關要收件人身分證字號，公司收件要公司名稱＋統一編號
  const zhMsg = m.locale === "zh-TW";
  if (tw && TW_ID_ENABLED && body.recipientType === "company") {
    if (!contact.company || !validTaxId(contact.recipientIdNo)) {
      return { status: 400, body: { error: zhMsg ? "公司收件請填寫公司名稱與正確的統一編號（寄台灣的包裹報關需要）" : "For a company recipient, enter the company name and a valid 8-digit Taiwan business number (required for Taiwan customs)." } };
    }
    contact.taxId = contact.recipientIdNo;
  } else if (tw && TW_ID_ENABLED && !validTwId(contact.recipientIdNo)) {
    return { status: 400, body: { error: zhMsg ? "請填寫正確的收件人身分證字號（寄台灣的包裹報關需要）" : "Please enter the recipient's valid Taiwan ID / ARC number (required for Taiwan customs)." } };
  }
  const mode = body.mode === "sea" ? "sea" : "air";

  // 一律以伺服器重算的金額為準
  const priced = await priceCart(lines, dest);
  const bad = priced.lines.find((l) => !l.ok);
  if (bad && !bad.ok) return { status: 400, body: { error: bad.error } };
  const ship = priced.shipping.find((s) => s.mode === mode) ?? priced.shipping.find((s) => s.flat);
  const zone = priced.zones.find((z) => z.code === priced.zoneCode);
  if (!ship || !zone) return { status: 400, body: { error: E.noShip } };
  const ok = priced.lines.flatMap((l) => (l.ok ? [l] : []));
  // 供應商按設計生產的商品（HC-）不能買素面：沒有印刷面、沒有排版也沒有稿件就不能下單
  const rawItems = (Array.isArray(body.items) ? body.items : []) as Record<string, unknown>[];
  const blank = ok.find((l) => {
    const i = lines.findIndex((x) => x.id === l.id);
    return l.product.sku.startsWith("HC-") && !l.quote.prints.length && !lines[i]?.designId && !fileUrl(rawItems[i]?.artworkUrl);
  });
  if (blank) return { status: 400, body: { error: `${blank.product.name}：${dictFor(m).product.needPrint}` } };
  const totals = computeTotals(ok.map((l) => l.quote), ship.fee, 0);

  const raw = body.items as Record<string, unknown>[];
  const designIds = raw.map((r) => (typeof r.designId === "string" ? r.designId : null));
  const wanted = designIds.filter((x): x is string => !!x);
  const designs = wanted.length ? await db.select().from(schema.designs).where(inArray(schema.designs.id, wanted)) : [];

  const no = orderNo();
  await db.transaction(async (tx) => {
    const [order] = await tx
      .insert(schema.orders)
      .values({
        orderNo: no, userId, accessKey, ...tracking, ...contact, zoneCode: zone.code, zoneName: zone.name, shippingMode: mode, paymentMethod: m.payment, market: m.code, currency: m.currency, ...totals,
        totalWeightKg: priced.pack.weightKg, totalCbm: priced.pack.cbm,
      })
      .returning();
    await tx.insert(schema.orderItems).values(
      ok.map((l, i) => {
        const design = designs.find((d) => d.id === designIds[i] && d.productId === l.product.id);
        return {
          orderId: order.id, productId: l.product.id, sku: l.product.sku, name: l.product.name, colorName: clip(raw[i].colorName, 40) || null, sizeName: clip(raw[i].sizeName, 40) || null,
          qty: l.quote.qty, unitPrice: l.quote.unitAllIn, lineTotal: l.quote.total, breakdown: { quote: l.quote, labels: l.labels },
          designId: design?.id ?? null, previewUrl: design?.previewUrl ?? l.product.images[0] ?? null, artworkUrl: fileUrl(raw[i].artworkUrl),
        };
      }),
    );
  });
  // 有設定線上金流就直接帶去付款
  // 付款方式：客戶選 PayPal（該幣別 PayPal 可收）就帶去 PayPal，否則用這個市場原本的金流
  // 台灣另外可以選 Stripe 刷卡（payMethod = card）
  const opt = payOptions(m.payment, m.currency), link = (ch: string) => `/api/${ch}/pay?orderNo=${no}&key=${accessKey}`;
  const main = opt.main ? link(opt.main) : null, card = opt.card ? link("stripe") : null, pp = opt.paypal ? link("paypal") : null;
  const payUrl = (body.payMethod === "paypal" ? pp : body.payMethod === "card" ? card : main) ?? main ?? card ?? pp;
  return { status: 200, body: { orderNo: no, payUrl, paypalUrl: pp && pp !== payUrl ? pp : null, cardUrl: card && card !== payUrl ? card : null, orderUrl: localize(`/orders/${no}?new=1&key=${accessKey}`, m), total: totals.total } };
}
