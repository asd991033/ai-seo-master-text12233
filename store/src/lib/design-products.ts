import "server-only";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { currentMarket } from "@/market/server";
import type { Market } from "@/config/markets";
import { getProductsByIds, type ProductFull } from "./catalog";
import { flatQuote, priceRange, tiersFor, variantKey, type PrintSelection } from "./pricing";
import { tr } from "./tr";
import type { Locale } from "@/config/markets";
import { digitsOf } from "@/config/markets";

const { designProducts, designs } = schema;

export type DesignCard = {
  slug: string;
  title: string;
  style: string;
  image: string | null;
  productId: number;
  productName: string;
  fromPrice: number | null;
  occasions: string[];
  kind: "art" | "gift";
  character: string | null;
};

export type DesignFull = DesignCard & {
  description: string;
  designId: string;
  colorName: string | null;
  images: string[];
  product: ProductFull;
  /** 這份設計用到的印刷面（價格與下單用） */
  prints: PrintSelection[];
  faceNames: string[];
};

type Row = typeof designProducts.$inferSelect;
type DesignRow = { id: string; previewUrl: string | null; data: (typeof designs.$inferSelect)["data"] };

/** 設計款文字：中文站用中文；海外站用英文，法、西、義、德、巴西站再翻成當地語言 */
const loc = (r: Row, locale: Locale) => {
  const en = locale !== "zh-TW";
  return {
    title: tr((en && r.titleEn) || r.title, locale),
    description: tr((en && r.descriptionEn) || r.description, locale),
    style: tr((en && r.styleEn) || r.style, locale),
  };
};

/** 每一面的示意圖（排版器產生），沒有時用整體預覽圖 */
const mockupsOf = (d: DesignRow | undefined) => {
  if (!d) return [];
  // 只有底色、沒有圖案的面（例如帆布袋底部）不放進圖庫，看起來像壞掉的空白圖
  const hasArt = (j: unknown) => { const objs = (j as { canvas?: { objects?: unknown[] } } | null)?.canvas?.objects; return !Array.isArray(objs) || objs.length > 0; };
  const faces = Object.values(d.data ?? {}).filter((x) => hasArt(x.json)).map((x) => x.mockupUrl).filter((u): u is string => !!u);
  return faces.length ? faces : d.previewUrl ? [d.previewUrl] : [];
};

/** 設計稿用到的印刷面 → 價格計算用的印刷選項（每一面用該面第一個可用的印刷方式） */
function printsOf(p: ProductFull, d: DesignRow | undefined): { prints: PrintSelection[]; names: string[] } {
  const prints: PrintSelection[] = [], names: string[] = [];
  for (const [code, face] of Object.entries(d?.data ?? {})) {
    const pos = p.positions.find((x) => x.code === code);
    if (!pos) continue;
    const areaCode = pos.areas.some((a) => a.code === face.areaCode) ? face.areaCode : pos.areas[0]?.code;
    const methodCode = p.pricing.printPrices.find((r) => r.positionCode === code && r.areaCode === areaCode)?.methodCode;
    if (!areaCode || !methodCode) continue;
    prints.push({ positionCode: code, areaCode, methodCode, colors: 1 });
    names.push(pos.name);
  }
  return { prints, names };
}

const fromPrice = (p: ProductFull, colorName: string | null) => {
  const tiers = tiersFor(p.pricing, p.pricing.variants ? variantKey(colorName ?? p.colors[0]?.name ?? null, p.sizes[0] ?? null) : null);
  return priceRange(tiers)?.min ?? null;
};

async function load(where: ReturnType<typeof and>, limit: number, m: Market) {
  const rows = await db.select().from(designProducts).where(where).orderBy(desc(designProducts.sort), asc(designProducts.id)).limit(limit);
  if (!rows.length) return { rows, prods: new Map<number, ProductFull>(), ds: new Map<string, DesignRow>() };
  const ids = [...new Set(rows.map((r) => r.productId))];
  const [prods, ds, raw] = await Promise.all([
    getProductsByIds(ids, m),
    db.select({ id: designs.id, previewUrl: designs.previewUrl, data: designs.data }).from(designs).where(inArray(designs.id, rows.map((r) => r.designId))),
    db.select({ id: schema.products.id, colors: schema.products.colors }).from(schema.products).where(inArray(schema.products.id, ids)),
  ]);
  // 設計款記的是原始（中文）顏色名稱；英文站的顏色名稱已翻譯，依順序對應
  const rawColors = new Map(raw.map((x) => [x.id, x.colors.map((c) => c.name)]));
  const pm = new Map(prods.map((p) => [p.id, p]));
  for (const r of rows) {
    const p = pm.get(r.productId), i = r.colorName ? (rawColors.get(r.productId) ?? []).indexOf(r.colorName) : -1;
    if (p) r.colorName = i >= 0 ? p.colors[i]?.name ?? null : (p.colors[0]?.name ?? null);
  }
  return { rows, prods: pm, ds: new Map(ds.map((d) => [d.id, d])) };
}

/** 角色 IP 周邊的固定單價（一件售價加 20%，不分數量） */
function ipPrice(p: ProductFull, d: DesignRow | undefined, colorName: string | null, digits: number): number | null {
  try {
    const variant = p.pricing.variants ? variantKey(colorName ?? p.colors[0]?.name ?? null, p.sizes[0] ?? null) : null;
    return flatQuote(p.pricing, 1, printsOf(p, d).prints, variant, digits).unitAllIn;
  } catch { return null; }
}

function card(r: Row, p: ProductFull, d: DesignRow | undefined, locale: Locale, digits = 0): DesignCard {
  const l = loc(r, locale);
  return { slug: r.slug, title: l.title, style: l.style, image: r.coverImage ?? mockupsOf(d)[0] ?? null, productId: p.id, productName: p.name, fromPrice: r.character ? ipPrice(p, d, r.colorName, digits) : fromPrice(p, r.colorName), occasions: r.occasions.split(",").filter(Boolean), kind: r.kind, character: r.character ?? null };
}

/** 設計款列表；可只列某一件商品的設計款 */
export async function listDesignProducts(opts: { productId?: number; limit?: number } = {}, m: Market = currentMarket()): Promise<DesignCard[]> {
  const conds = [eq(designProducts.active, true), ...(opts.productId ? [eq(designProducts.productId, opts.productId)] : [])];
  const { rows, prods, ds } = await load(and(...conds), opts.limit ?? 200, m);
  // 商品在這個市場沒有販售（例如英文站只賣部分商品）就不列出
  return rows.flatMap((r) => { const p = prods.get(r.productId); return p ? [card(r, p, ds.get(r.designId), m.locale, digitsOf(m.currency))] : []; });
}

export async function getDesignProduct(slug: string, m: Market = currentMarket()): Promise<DesignFull | null> {
  const { rows, prods, ds } = await load(and(eq(designProducts.slug, slug), eq(designProducts.active, true)), 1, m);
  const r = rows[0], p = r && prods.get(r.productId), d = r && ds.get(r.designId);
  if (!r || !p || !d) return null;
  const { prints, names } = printsOf(p, d);
  const shots = mockupsOf(d);
  return {
    ...card(r, p, d, m.locale, digitsOf(m.currency)), description: loc(r, m.locale).description, designId: r.designId,
    colorName: r.colorName,
    images: [...(r.coverImage ? [r.coverImage] : []), ...shots, ...(r.gallery ?? [])], product: p, prints, faceNames: names,
  };
}
