import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { baseUrl } from "@/lib/seo";
import { localize, marketList, type Market } from "@/config/markets";
import { marketReady } from "@/lib/market-ready";
import { OCCASIONS } from "@/config/occasions";
import { CHARACTERS } from "@/config/characters";
import { coverFor } from "@/lib/covers";
import { overseasBlocked } from "@/lib/overseas";

/**
 * Sitemap 依國家站拆檔：/sitemap.xml 是索引，/sitemaps/{cc}.xml 是各國家的網址。
 * 不放 hreflang（頁面 <head> 已有完整 hreflang），檔案小很多。
 * 內容在記憶體快取 1 小時，避免每次請求都重新查資料庫、組大字串。
 */
type Entry = { path: string; twOnly?: boolean; lastmod?: number; image?: string; changefreq?: string; priority: number };
const MAX_URLS = 45_000, MAX_BYTES = 40 * 1024 * 1024, TTL = 60 * 60 * 1000;

type Built = { at: number; files: Map<string, { xml: string; lastmod?: number }>; order: string[] };
let cache: Built | null = null;
let building: Promise<Built> | null = null;

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
const day = (ts: number) => new Date(ts * 1000).toISOString().slice(0, 10);
const max = (xs: (number | undefined)[]) => xs.reduce<number | undefined>((a, b) => (b == null ? a : a == null || b > a ? b : a), undefined);

async function entriesFor(): Promise<{ common: Entry[]; posts: { market: string; entry: Entry }[] }> {
  const base = baseUrl();
  const [products, cats, posts, dps] = await Promise.all([
    db.select({ id: schema.products.id, sku: schema.products.sku, name: schema.products.name, material: schema.products.material, slug: schema.products.slug, images: schema.products.images, sample: schema.products.sampleImage, categoryId: schema.products.categoryId, createdAt: schema.products.createdAt }).from(schema.products).where(eq(schema.products.active, true)),
    db.select({ id: schema.categories.id, slug: schema.categories.slug, parentId: schema.categories.parentId }).from(schema.categories),
    db.select({ slug: schema.posts.slug, updatedAt: schema.posts.updatedAt, market: schema.posts.market }).from(schema.posts).where(eq(schema.posts.published, true)),
    db.select({ productId: schema.designProducts.productId, slug: schema.designProducts.slug, cover: schema.designProducts.coverImage, occ: schema.designProducts.occasions, createdAt: schema.designProducts.createdAt }).from(schema.designProducts).where(eq(schema.designProducts.active, true)),
  ]);
  // 海外站下架的商品（陶瓷馬克杯）做成的設計款，只留在台灣站的網站地圖
  const blockedIds = new Set(products.filter((p) => overseasBlocked(p.name, p.material)).map((p) => p.id));
  const img = (u: unknown) => (typeof u === "string" && u ? (u.startsWith("/") ? base + u : u) : undefined);
  // 分類頁的更新時間 = 分類（含子分類）裡最新商品的上架時間
  const inCat = (id: number) => { const kids = new Set([id, ...cats.filter((c) => c.parentId === id).map((c) => c.id)]); return max(products.filter((p) => p.categoryId != null && kids.has(p.categoryId)).map((p) => p.createdAt)); };
  const newestProduct = max(products.map((p) => p.createdAt)), newestDesign = max(dps.map((d) => d.createdAt));
  const common: Entry[] = [
    { path: "/", priority: 1, changefreq: "weekly", lastmod: max([newestProduct, newestDesign]) },
    { path: "/products", priority: 0.9, changefreq: "daily", lastmod: newestProduct },
    ...CHARACTERS.map((c) => ({ path: `/characters/${c.key}`, priority: 0.8, changefreq: "weekly", image: img(c.images.hero) })),
    { path: "/designs", priority: 0.8, changefreq: "weekly", lastmod: newestDesign },
    // 只列出有設計款的送禮分區
    ...OCCASIONS.map((o) => ({ o, ds: dps.filter((d) => d.occ.split(",").includes(o.key)) })).filter((x) => x.ds.length).map(({ o, ds }) => ({ path: `/designs?for=${o.key}`, priority: 0.6, changefreq: "weekly", lastmod: max(ds.map((d) => d.createdAt)) })),
    { path: "/blog", priority: 0.7, changefreq: "weekly" },
    { path: "/guide", priority: 0.5, changefreq: "monthly" },
    { path: "/about", priority: 0.3, changefreq: "yearly" },
    { path: "/returns", priority: 0.3, changefreq: "yearly" },
    ...cats.map((c) => ({ path: `/products?category=${encodeURIComponent(c.slug)}`, priority: 0.7, changefreq: "weekly", lastmod: inCat(c.id) })),
    ...dps.map((d) => ({ path: `/designs/${d.slug}`, priority: 0.6, changefreq: "weekly", image: img(d.cover), lastmod: d.createdAt, twOnly: blockedIds.has(d.productId) })),
    ...products.map((p) => ({ path: `/products/${p.slug}`, priority: 0.6, changefreq: "weekly", image: img(coverFor(p.sku, p.sample) ?? (p.images as string[] | null)?.[0]), lastmod: p.createdAt, twOnly: !p.sku.startsWith("HC-") || overseasBlocked(p.name, p.material) })),
  ];
  const blogTime = new Map<string, number>();
  for (const p of posts) blogTime.set(p.market, Math.max(blogTime.get(p.market) ?? 0, p.updatedAt));
  // 文章列表頁的更新時間 = 該國最新文章
  return { common, posts: [...posts.map((p) => ({ market: p.market, entry: { path: `/blog/${p.slug}`, priority: 0.6, lastmod: p.updatedAt } })), ...[...blogTime].map(([market, t]) => ({ market, entry: { path: "@blog-index", priority: 0, lastmod: t } }))] };
}

function urlset(m: Market, list: Entry[]) {
  const base = baseUrl();
  const rows = list.map((e) => {
    const loc = esc(`${base}${localize(e.path, m) || "/"}`);
    return `<url><loc>${loc}</loc>${e.lastmod ? `<lastmod>${day(e.lastmod)}</lastmod>` : ""}${e.changefreq ? `<changefreq>${e.changefreq}</changefreq>` : ""}<priority>${e.priority}</priority>${e.image ? `<image:image><image:loc>${esc(e.image)}</image:loc></image:image>` : ""}</url>`;
  });
  return rows;
}
const wrap = (rows: string[]) => `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${rows.join("\n")}\n</urlset>\n`;

async function build(): Promise<Built> {
  const { common, posts } = await entriesFor();
  const files = new Map<string, { xml: string; lastmod?: number }>(), order: string[] = [];
  // 翻譯還沒完成的新語系站先不列入
  for (const m of marketList.filter((x) => marketReady(x))) {
    const blogIdx = posts.find((p) => p.market === m.code && p.entry.path === "@blog-index")?.entry.lastmod;
    const list = [...common.filter((e) => m.code === "tw" || !e.twOnly).map((e) => (e.path === "/blog" && blogIdx ? { ...e, lastmod: blogIdx } : e)), ...posts.filter((p) => p.market === m.code && p.entry.path !== "@blog-index").map((p) => p.entry)];
    const rows = urlset(m, list), lastmod = max(list.map((e) => e.lastmod));
    // 超過單檔上限時切成 {cc}-1.xml、{cc}-2.xml…
    const chunks: string[][] = [];
    let cur: string[] = [], bytes = 0;
    for (const r of rows) {
      if (cur.length >= MAX_URLS || bytes + r.length > MAX_BYTES) { chunks.push(cur); cur = []; bytes = 0; }
      cur.push(r); bytes += Buffer.byteLength(r) + 1;
    }
    if (cur.length) chunks.push(cur);
    chunks.forEach((c, i) => { const name = chunks.length === 1 ? m.code : `${m.code}-${i + 1}`; files.set(name, { xml: wrap(c), lastmod }); order.push(name); });
  }
  return { at: Date.now(), files, order };
}

async function data(): Promise<Built> {
  if (cache && Date.now() - cache.at < TTL) return cache;
  // 同時多個請求只建一次；舊資料在重建期間照常提供
  building ??= build().then((c) => (cache = c)).finally(() => { building = null; });
  return cache ?? building;
}

export async function sitemapIndex(): Promise<string> {
  const { files, order } = await data(), base = baseUrl();
  const rows = order.map((n) => { const f = files.get(n)!; return `<sitemap><loc>${esc(`${base}/sitemaps/${n}.xml`)}</loc>${f.lastmod ? `<lastmod>${day(f.lastmod)}</lastmod>` : ""}</sitemap>`; });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows.join("\n")}\n</sitemapindex>\n`;
}
export async function sitemapFile(name: string): Promise<string | null> {
  return (await data()).files.get(name)?.xml ?? null;
}
export const SITEMAP_HEADERS = { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" };
