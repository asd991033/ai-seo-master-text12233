import "server-only";
import { convertDims, unitFor } from "./units";
import { and, asc, eq, inArray, like, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import type { ProductPricing, Tier } from "./pricing";
import type { RateRow } from "./shipping";
import { toLocal, type Market } from "@/config/markets";
import { currentMarket } from "@/market/server";
import { term } from "@/i18n/terms";
import { tr } from "./tr";
import { localizeText, pricingFor, searchEn } from "./localize";
import { coverAlt, coverFor } from "./covers";
import { overseasAllowedSql } from "./overseas";

/** 海外站，或台灣站切成其他語言時，只列有多語翻譯的供應商商品（台灣自有商品只有中文） */
const hcOnly = (m: { code: string; locale: string }) => m.code !== "tw" || m.locale !== "zh-TW";

/** 海外站不賣的商品（陶瓷馬克杯，見 overseas.ts） */
const overseasConds = (m: { code: string }) => (m.code !== "tw" ? [overseasAllowedSql()] : []);

const { products, priceTiers, printPositions, printAreas, printPrices, printMethods, categories, shippingZones, shippingRates } = schema;

export type Product = typeof products.$inferSelect;
export type Area = typeof printAreas.$inferSelect;
export type Position = typeof printPositions.$inferSelect & { areas: Area[] };
export type Method = typeof printMethods.$inferSelect;
export type ProductFull = Product & {
  /** 新版情境封面的描述性 alt（沒有新封面時為 null） */
  sampleAlt?: string | null;
  categoryName: string | null;
  categorySlug: string | null;
  /** 商品掛在子分類時，這是它的大分類 */
  parentCategory?: { name: string; slug: string } | null;
  positions: Position[];
  methods: Method[];
  pricing: ProductPricing;
};

export async function listCategories() {
  return db.select().from(categories).orderBy(asc(categories.sort), asc(categories.id));
}

export type ProductCard = Pick<Product, "id" | "slug" | "sku" | "name" | "summary" | "images" | "moq" | "colors" | "sampleImage"> & {
  tiers: Tier[];
  categoryName: string | null;
  sampleAlt?: string | null;
};

export const PAGE_SIZE = 48;

export async function countProducts(opts: { category?: string; q?: string } = {}, m: Market = currentMarket()): Promise<number> {
  const [r] = await db.select({ n: sql<number>`count(*)` }).from(products).leftJoin(categories, eq(categories.id, products.categoryId)).where(and(...productConds(opts, m)));
  return r.n;
}

function productConds(opts: { category?: string; q?: string; featured?: boolean; exclude?: number }, m: Market) {
  const conds = [eq(products.active, true)];
  // 海外站（含同樣用中文的香港站）只上架 HiCustom 的商品（可寄送海外、有英文資料）
  if (hcOnly(m)) conds.push(like(products.sku, "HC-%"));
  conds.push(...overseasConds(m));
  // 選大分類時，底下所有子分類的商品都算
  const legacy = opts.category ? LEGACY_CATEGORIES[opts.category] : undefined;
  if (legacy) {
    const names = sql.join(legacy.parts.map((n) => sql`${n}`), sql`, `);
    conds.push(sql`(${categories.parentId} is null and ${categories.name} in (${names}) or ${categories.parentId} in (select id from categories where parent_id is null and name in (${names})))`);
  } else if (opts.category) conds.push(sql`(${categories.slug} = ${opts.category} or ${categories.parentId} = (select id from categories where slug = ${opts.category}))`);
  if (opts.exclude) conds.push(sql`${products.id} != ${opts.exclude}`);
  if (opts.featured) conds.push(eq(products.featured, true));
  if (opts.q?.trim()) {
    const kw = `%${opts.q.trim().replace(/[%_]/g, "")}%`;
    if (m.locale !== "zh-TW") {
      // 英文站搜尋英文品名（資料庫裡的品名是中文）
      const skus = searchEn(opts.q).slice(0, 400);
      conds.push(skus.length ? or(inArray(products.sku, skus), like(products.sku, kw))! : like(products.sku, kw));
    } else conds.push(or(like(products.name, kw), like(products.sku, kw), like(products.summary, kw))!);
  }
  return conds;
}

export async function listProducts(opts: { category?: string; q?: string; sort?: string; featured?: boolean; limit?: number; page?: number; exclude?: number } = {}, m: Market = currentMarket()): Promise<ProductCard[]> {
  const conds = productConds(opts, m);
  const rows = await db
    .select({
      id: products.id, slug: products.slug, sku: products.sku, name: products.name, summary: products.summary,
      images: products.images, moq: products.moq, colors: products.colors, categoryName: categories.name, sampleImage: products.sampleImage,
      minPrice: sql<number | null>`(select min(unit_price) from price_tiers where product_id = ${products.id})`,
    })
    .from(products)
    .leftJoin(categories, eq(categories.id, products.categoryId))
    .where(and(...conds))
    .orderBy(
      opts.sort === "price_asc" ? sql`(select min(unit_price) from price_tiers where product_id = ${products.id}) asc`
      : opts.sort === "price_desc" ? sql`(select min(unit_price) from price_tiers where product_id = ${products.id}) desc`
      : sql`${products.popularity} desc, ${products.id} desc`,
    )
    .limit(opts.limit ?? PAGE_SIZE)
    .offset(Math.max(0, (opts.page ?? 1) - 1) * (opts.limit ?? PAGE_SIZE));
  if (!rows.length) return [];
  const tiers = await db.select().from(priceTiers).where(inArray(priceTiers.productId, rows.map((r) => r.id))).orderBy(asc(priceTiers.minQty));
  return rows.map((r) => localizeText({ ...r, sampleImage: coverFor(r.sku, r.sampleImage), sampleAlt: coverAlt(r.sku, m.locale), tiers: tiers.filter((t) => t.productId === r.id).map((t) => ({ minQty: t.minQty, unitPrice: toLocal(t.unitPrice, m) })) }, m));
}

async function hydrate(rows: (Product & { categoryName: string | null; categorySlug: string | null })[], m: Market): Promise<ProductFull[]> {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const [tiers, positions, prices, methods] = await Promise.all([
    db.select().from(priceTiers).where(inArray(priceTiers.productId, ids)).orderBy(asc(priceTiers.minQty)),
    db.select().from(printPositions).where(inArray(printPositions.productId, ids)).orderBy(asc(printPositions.sort), asc(printPositions.id)),
    db.select().from(printPrices).where(inArray(printPrices.productId, ids)).orderBy(asc(printPrices.minQty)),
    db.select().from(printMethods).orderBy(asc(printMethods.sort), asc(printMethods.id)),
  ]);
  const areas = positions.length
    ? await db.select().from(printAreas).where(inArray(printAreas.positionId, positions.map((p) => p.id))).orderBy(asc(printAreas.sort), asc(printAreas.id))
    : [];
  const areaById = new Map(areas.map((a) => [a.id, a]));
  const posById = new Map(positions.map((p) => [p.id, p]));
  const methodById = new Map(methods.map((m) => [m.id, m]));

  return rows.map((r) => {
    const myPositions = positions.filter((p) => p.productId === r.id).map((p) => ({ ...p, areas: areas.filter((a) => a.positionId === p.id) }));
    const myPrices = prices.filter((x) => x.productId === r.id);
    const usedMethods = methods.filter((m) => myPrices.some((x) => x.methodId === m.id));
    // 印刷位置、面積與印刷方式的名稱：中文站原樣，英文站用英文，其他語系再翻成當地語言（只用於顯示，鍵值用代碼）
    const loc = (x: string) => tr(term(x, m.locale), m.locale);
    return {
      ...localizeText({ ...r, sampleImage: coverFor(r.sku, r.sampleImage), sampleAlt: coverAlt(r.sku, m.locale) }, m),
      // 印刷位置與面積名稱翻成該語系，面積尺寸（「滿版 28 × 30 cm」）換成該市場的單位
      positions: myPositions.filter((p) => p.areas.length > 0).map((p) => ({ ...p, name: loc(p.name), areas: p.areas.map((a) => ({ ...a, name: convertDims(loc(a.name), unitFor(m.code)) })) })),
      methods: m.locale !== "zh-TW" ? usedMethods.map((x) => ({ ...x, name: loc(x.name) })) : usedMethods,
      pricing: pricingFor({
        moq: r.moq,
        ...(r.variantPrices ? { variants: Object.fromEntries(Object.entries(r.variantPrices).map(([k, rows]) => [k, rows.map(([minQty, unitPrice]) => ({ minQty, unitPrice }))])) } : {}),
        ...(r.extraFacePrice > 0 ? { extraFacePrice: r.extraFacePrice } : {}),
        tiers: tiers.filter((t) => t.productId === r.id).map((t) => ({ minQty: t.minQty, unitPrice: t.unitPrice })),
        methods: usedMethods.map((m) => ({ code: m.code, name: m.name, perColor: m.perColor, maxColors: m.maxColors })),
        printPrices: myPrices.flatMap((x) => {
          const area = areaById.get(x.areaId);
          const pos = area && posById.get(area.positionId);
          const method = methodById.get(x.methodId);
          return area && pos && method
            ? [{ positionCode: pos.code, areaCode: area.code, methodCode: method.code, minQty: x.minQty, unitPrice: x.unitPrice, setupFee: x.setupFee }]
            : [];
        }),
      }, m, r.colors.map((c) => c.name), r.sizes),
    };
  });
}

const fullSelect = () =>
  db
    .select({ p: products, categoryName: categories.name, categorySlug: categories.slug })
    .from(products)
    .leftJoin(categories, eq(categories.id, products.categoryId));

export async function getProductBySlug(slug: string, m: Market = currentMarket()): Promise<ProductFull | null> {
  const rows = await fullSelect().where(and(eq(products.slug, slug), eq(products.active, true), ...(m.code !== "tw" ? [like(products.sku, "HC-%")] : []), ...overseasConds(m))).limit(1);
  const p = (await hydrate(rows.map((r) => ({ ...r.p, categoryName: r.categoryName, categorySlug: r.categorySlug })), m))[0] ?? null;
  if (!p?.categoryId) return p;
  const [parent] = await db.select({ name: sql<string>`pc.name`, slug: sql<string>`pc.slug` }).from(categories).innerJoin(sql`categories pc`, sql`pc.id = ${categories.parentId}`).where(eq(categories.id, p.categoryId));
  return { ...p, parentCategory: parent ? { name: tr(term(parent.name, m.locale), m.locale), slug: parent.slug } : null };
}

export async function getProductsByIds(ids: number[], m: Market = currentMarket()): Promise<ProductFull[]> {
  if (!ids.length) return [];
  const rows = await fullSelect().where(and(inArray(products.id, ids), eq(products.active, true), ...overseasConds(m)));
  return hydrate(rows.map((r) => ({ ...r.p, categoryName: r.categoryName, categorySlug: r.categorySlug })), m);
}

/**
 * 已經拆開的舊分類：舊網址仍然有效，會顯示拆出來的那幾個分類的全部商品。
 * 「家居用品」在 2026-11 拆成六個大分類。
 */
const LEGACY_CATEGORIES: Record<string, { name: string; parts: string[] }> = {
  "c-229a0246": { name: "家居用品", parts: ["毛毯・抱枕・寢具", "掛畫・牆面裝飾", "旗幟・戶外裝飾", "廚房・餐桌用品", "衛浴・地墊・窗簾", "鑰匙圈・生活小物"] },
};

export type CategoryNode = { id: number; slug: string; name: string; key: string; count: number; image: string | null; children: { id: number; slug: string; name: string; count: number }[] };

/** 大分類（含底下子分類的商品數）與各自的子分類。key 是原始的中文名稱，name 是目前語系的顯示名稱 */
export async function categoryCounts(m: Market = currentMarket()): Promise<CategoryNode[]> {
  const rows = await db
    .select({ id: categories.id, slug: categories.slug, name: categories.name, parentId: categories.parentId, sort: categories.sort, count: sql<number>`count(${products.id})` })
    .from(categories)
    .leftJoin(products, and(eq(products.categoryId, categories.id), eq(products.active, true), ...(hcOnly(m) ? [like(products.sku, "HC-%")] : []), ...overseasConds(m)))
    .groupBy(categories.id);
  const images = await db.select({ id: categories.id, parentId: categories.parentId, image: sql<string | null>`(select json_extract(p2.images, '$[0]') from products p2 where p2.category_id = ${categories.id} and p2.active = 1 order by p2.popularity desc limit 1)` }).from(categories);
  // 分類名稱：中文站原樣，英文站用英文，其他語系再翻成當地語言
  const loc = (x: string) => tr(term(x, m.locale), m.locale);
  const tops = rows.filter((r) => r.parentId == null).map((r) => {
    const kids = rows.filter((k) => k.parentId === r.id && k.count > 0).sort((a, b) => b.count - a.count);
    const image = images.find((i) => i.id === r.id)?.image ?? images.find((i) => i.parentId === r.id && i.image)?.image ?? null;
    return { id: r.id, slug: r.slug, name: loc(r.name), key: r.name, count: r.count + kids.reduce((a, k) => a + k.count, 0), image, children: kids.map((k) => ({ id: k.id, slug: k.slug, name: loc(k.name), count: k.count })) };
  });
  return tops.sort((a, b) => b.count - a.count);
}

/** 依網址代稱找分類（大分類或子分類），回傳它和所屬的大分類 */
export function findCategory(tree: CategoryNode[], slug: string | undefined) {
  if (!slug) return null;
  const legacy = LEGACY_CATEGORIES[slug];
  if (legacy) {
    // 舊分類：組成一個虛擬的大分類，底下是拆出來的各個分類
    const parts = tree.filter((t) => legacy.parts.includes(t.key));
    const top: CategoryNode = { id: -1, slug, name: parts[0] && parts[0].name !== parts[0].key ? tr(term(legacy.name, "en"), currentMarket().locale) : legacy.name, key: legacy.name, count: parts.reduce((a, x) => a + x.count, 0), image: parts[0]?.image ?? null, children: parts.map((x) => ({ id: x.id, slug: x.slug, name: x.name, count: x.count })) };
    return { top, sub: null, name: top.name, count: top.count, slug };
  }
  for (const top of tree) {
    if (top.slug === slug) return { top, sub: null, name: top.name, count: top.count, slug };
    const sub = top.children.find((c) => c.slug === slug);
    if (sub) return { top, sub, name: sub.name, count: sub.count, slug };
  }
  return null;
}

export type Zone = { code: string; name: string; rates: RateRow[] };

export async function listZones(): Promise<Zone[]> {
  const [zones, rates] = await Promise.all([
    db.select().from(shippingZones).orderBy(asc(shippingZones.sort), asc(shippingZones.id)),
    db.select().from(shippingRates).orderBy(asc(shippingRates.minUnits)),
  ]);
  return zones.map((z) => ({
    code: z.code,
    name: z.name,
    rates: rates.filter((r) => r.zoneId === z.id).map(({ mode, minUnits, rate, baseFee, minCharge, daysMin, daysMax }) => ({ mode, minUnits, rate, baseFee, minCharge, daysMin, daysMax })),
  }));
}
