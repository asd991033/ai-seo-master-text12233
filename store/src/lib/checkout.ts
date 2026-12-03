import "server-only";
import { getProductsByIds, listZones, type ProductFull } from "./catalog";
import { and, inArray, isNotNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { flatQuote, quoteLine, QuoteError, variantKey, type LineQuote, type PrintSelection } from "./pricing";
import { flatShipping, packItems, quoteAllModes, type Pack, type ShipQuote } from "./shipping";
import { currentMarket } from "@/market/server";
import { destinationList, isDestination, shippingTo } from "@/config/destinations";
import { t } from "@/i18n";
import { digitsOf } from "@/config/markets";

export type CartLineInput = { id: string; productId: number; qty: number; prints: PrintSelection[]; colorName?: string | null; sizeName?: string | null; designId?: string | null };

export type PricedLine =
  | { id: string; ok: true; quote: LineQuote; labels: string[]; product: ProductFull }
  | { id: string; ok: false; error: string };

export type PricedCart = {
  lines: PricedLine[];
  pack: Pack;
  zones: { code: string; name: string }[];
  zoneCode: string | null;
  shipping: ShipQuote[];
};

/** 把前端送來的購物車內容清洗成可信的結構 */
export function sanitizeLines(raw: unknown): CartLineInput[] | null {
  if (!Array.isArray(raw) || raw.length > 50) return null;
  const out: CartLineInput[] = [];
  for (const r of raw) {
    if (!r || typeof r !== "object") return null;
    const x = r as Record<string, unknown>;
    if (typeof x.productId !== "number" || !Array.isArray(x.prints) || x.prints.length > 10) return null;
    out.push({
      id: String(x.id ?? ""),
      productId: x.productId,
      qty: Number(x.qty),
      colorName: typeof x.colorName === "string" ? x.colorName.slice(0, 40) : null,
      sizeName: typeof x.sizeName === "string" ? x.sizeName.slice(0, 40) : null,
      designId: typeof x.designId === "string" ? x.designId.slice(0, 40) : null,
      prints: (x.prints as Record<string, unknown>[]).map((p) => ({
        positionCode: String(p?.positionCode ?? ""), areaCode: String(p?.areaCode ?? ""), methodCode: String(p?.methodCode ?? ""), colors: Number(p?.colors ?? 1),
      })),
    });
  }
  return out;
}

export function printLabel(p: ProductFull, s: PrintSelection): string {
  const pos = p.positions.find((x) => x.code === s.positionCode);
  const area = pos?.areas.find((a) => a.code === s.areaCode);
  const method = p.methods.find((m) => m.code === s.methodCode);
  return `${pos?.name ?? s.positionCode}｜${area?.name ?? s.areaCode}｜${method?.name ?? s.methodCode}${method?.perColor ? ` ${s.colors} ${t.product.colorsUnit}` : ""}`;
}

/** 這些設計稿中，屬於角色 IP 周邊（design_products.character 有值），或是從角色送禮款改文字存出來的 */
export async function ipDesignIds(ids: string[]): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const uniq = [...new Set(ids)];
  const children = await db.select({ id: schema.designs.id, parentId: schema.designs.parentId }).from(schema.designs)
    .where(and(inArray(schema.designs.id, uniq), isNotNull(schema.designs.parentId)));
  const all = [...new Set([...uniq, ...children.map((c) => c.parentId!)])];
  const rows = await db.select({ id: schema.designProducts.designId }).from(schema.designProducts)
    .where(and(inArray(schema.designProducts.designId, all), isNotNull(schema.designProducts.character)));
  const ip = new Set(rows.map((r) => r.id));
  return new Set(uniq.filter((id) => ip.has(id) || children.some((c) => c.id === id && ip.has(c.parentId!))));
}

/** 伺服器端重新計價：商品、印刷、版費，以及整張訂單的空運 / 海運運費 */
export async function priceCart(inputs: CartLineInput[], zoneCode: string | null): Promise<PricedCart> {
  const m = currentMarket();
  // 寄送國家：任何站都能寄到其他國家（zoneCode 就是國家代碼），預設是站台所在國家
  const dest = isDestination(zoneCode) ? zoneCode : m.country;
  // 台灣站寄台灣、而且運費設成依重量計價時，沿用後台的運送地區級距
  const legacy = m.code === "tw" && dest === "TW" && !(m.shipping.fee >= 0);
  const [products, twZones] = await Promise.all([getProductsByIds([...new Set(inputs.map((i) => i.productId))], m), legacy ? listZones() : Promise.resolve([])]);
  zoneCode = dest;
  const byId = new Map(products.map((p) => [p.id, p]));
  // 角色 IP 周邊：固定單價（一件售價加 20%），沒有數量折扣
  const ipDesigns = await ipDesignIds(inputs.map((i) => i.designId).filter((x): x is string => !!x));
  const digits = digitsOf(m.currency);
  const lines: PricedLine[] = inputs.map((i) => {
    const product = byId.get(i.productId);
    if (!product) return { id: i.id, ok: false, error: t.cart.lineError };
    try {
      const variant = variantKey(i.colorName, i.sizeName);
      const quote = i.designId && ipDesigns.has(i.designId) ? flatQuote(product.pricing, i.qty, i.prints, variant, digits) : quoteLine(product.pricing, i.qty, i.prints, variant);
      return { id: i.id, ok: true, quote, labels: quote.prints.map((s) => printLabel(product, s)), product };
    } catch (e) {
      return { id: i.id, ok: false, error: e instanceof QuoteError ? t.errors.quote[e.code] ?? e.message : t.cart.lineError };
    }
  });
  const pack = packItems(lines.flatMap((l) => (l.ok ? [{ ...l.product, qty: l.quote.qty }] : [])));
  const subtotal = lines.reduce((a, l) => a + (l.ok ? l.quote.goodsTotal + l.quote.printTotal + l.quote.setupTotal : 0), 0);
  const rule = shippingTo(dest, m);
  const zone = legacy ? twZones.find((z) => z.code === dest) ?? null : null;
  return {
    lines,
    pack,
    zones: destinationList(m),
    zoneCode: dest,
    shipping: !lines.some((l) => l.ok) ? [] : zone ? quoteAllModes(zone.rates, pack) : rule ? flatShipping(rule, subtotal) ?? [] : [],
  };
}
