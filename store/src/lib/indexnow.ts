import "server-only";
import { overseasBlocked } from "@/lib/overseas";
import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { baseUrl } from "@/lib/seo";
import { localize, marketList, marketOf } from "@/config/markets";
import { marketReady } from "@/lib/market-ready";

/**
 * IndexNow：商品、分類、設計款、部落格文章有新增／修改／下架時，通知 Bing、Yandex 等搜尋引擎重新抓取。
 * 做法：每次執行時把這些頁面的內容做成指紋，跟上次存在 settings 的指紋比對，只送有變動的網址
 * （一個商品變動就送它所有國家版本的網址）。驗證檔在 public/{KEY}.txt。
 * 失敗只寫 log，不影響其他功能；非正式站（SITE_URL 不是 kindmarkz.com）不送。
 */
export const INDEXNOW_KEY = "87e697e0e654e58eb41a11a694b688ef";
const SNAP_KEY = "indexnow_snapshot";
const BATCH = 10_000;

const h = (v: unknown) => createHash("sha1").update(JSON.stringify(v)).digest("base64url").slice(0, 12);

/** 目前網站上每一頁的指紋。key 的格式：「範圍|路徑」，範圍 all＝所有國家、tw＝只有台灣站、其他＝該國家站 */
async function snapshot(): Promise<Record<string, string>> {
  const [products, cats, posts, dps] = await Promise.all([
    db.select().from(schema.products).where(eq(schema.products.active, true)),
    db.select().from(schema.categories),
    db.select().from(schema.posts).where(eq(schema.posts.published, true)),
    db.select().from(schema.designProducts).where(eq(schema.designProducts.active, true)),
  ]);
  const out: Record<string, string> = {};
  for (const p of products) {
    const { slug, name, summary, description, material, sizeText, images, colors, sizes, sampleImage, categoryId } = p;
    out[`${p.sku.startsWith("HC-") && !overseasBlocked(p.name, p.material) ? "all" : "tw"}|/products/${slug}`] = h([name, summary, description, material, sizeText, images, colors, sizes, sampleImage, categoryId, (p as { realPhotos?: unknown }).realPhotos]);
  }
  for (const c of cats) out[`all|/products?category=${encodeURIComponent(c.slug)}`] = h([c, products.filter((p) => p.categoryId === c.id).map((p) => p.slug).sort()]);
  for (const d of dps) { const { id: _id, sort: _s, ...rest } = d as typeof d & { id: number }; out[`all|/designs/${d.slug}`] = h(rest); }
  for (const p of posts) out[`${p.market}|/blog/${p.slug}`] = h([p.title, p.excerpt, p.content, p.coverUrl, p.seoTitle, p.seoDescription]);
  return out;
}

function urlsFor(key: string): string[] {
  const i = key.indexOf("|"), scope = key.slice(0, i), path = key.slice(i + 1), base = baseUrl();
  const ms = scope === "all" ? marketList.filter((m) => marketReady(m)) : [marketOf(scope)];
  return ms.map((m) => base + (localize(path, m) || "/"));
}

export async function submitUrls(urls: string[]): Promise<boolean> {
  const base = baseUrl();
  const host = new URL(base).host;
  let ok = true;
  for (let i = 0; i < urls.length; i += BATCH) {
    try {
      const res = await fetch("https://api.indexnow.org/indexnow", {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({ host, key: INDEXNOW_KEY, keyLocation: `${base}/${INDEXNOW_KEY}.txt`, urlList: urls.slice(i, i + BATCH) }),
        signal: AbortSignal.timeout(30_000),
      });
      if (res.status !== 200 && res.status !== 202) { ok = false; console.error(`[indexnow] HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`); }
    } catch (e) {
      ok = false;
      console.error("[indexnow] request failed", e);
    }
  }
  return ok;
}

/** 比對指紋，送出有變動（新增、修改、下架）的網址；回傳送出的網址數 */
export async function syncIndexNow(): Promise<number> {
  if (!/kindmarkz\.com/.test(baseUrl()) || process.env.INDEXNOW === "off") return 0;
  const now = await snapshot();
  const [row] = await db.select().from(schema.settings).where(eq(schema.settings.key, SNAP_KEY));
  const prev: Record<string, string> = row ? JSON.parse(row.value) : {};
  const changed = [...Object.keys(now).filter((k) => prev[k] !== now[k]), ...Object.keys(prev).filter((k) => !(k in now))];
  if (!changed.length) return 0;
  const urls = [...new Set(changed.flatMap(urlsFor))];
  if (!(await submitUrls(urls))) return 0; // 失敗就不更新指紋，下一輪再送
  const value = JSON.stringify(now);
  await db.insert(schema.settings).values({ key: SNAP_KEY, value }).onConflictDoUpdate({ target: schema.settings.key, set: { value } });
  return urls.length;
}

let pending: ReturnType<typeof setTimeout> | null = null;
/** 後台存檔後呼叫：等 1 分鐘（合併連續修改）再送，不阻塞存檔 */
export function queueIndexNow() {
  if (pending) return;
  pending = setTimeout(() => { pending = null; syncIndexNow().then((n) => n && console.log(`[indexnow] submitted ${n} URL(s)`)).catch((e) => console.error("[indexnow] failed", e)); }, 60_000);
}
