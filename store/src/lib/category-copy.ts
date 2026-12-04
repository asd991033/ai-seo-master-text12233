import "server-only";
import { readFileSync } from "fs";
import path from "path";
import { variantOf } from "@/config/seo-local";
import type { Market } from "@/config/markets";
import { listPosts } from "@/lib/blog";

/**
 * 分類頁的在地內容：說明文字、常見問答、相關文章。
 * 文案放在 catalog/category-copy/<variant>.json（en-US、en-GB、de、fr、ja），鍵是分類代稱。
 */
export type CategoryCopy = { heading: string; intro: string[]; faq: { q: string; a: string }[] };
const cache = new Map<string, Record<string, CategoryCopy>>();
function pack(v: string): Record<string, CategoryCopy> {
  let p = cache.get(v);
  if (!p) {
    try { p = JSON.parse(readFileSync(path.join(process.cwd(), "catalog", "category-copy", `${v}.json`), "utf8")); } catch { p = {}; }
    cache.set(v, p!);
  }
  return p!;
}
const swiss = (m: Market, s: string) => (m.locale === "de-CH" ? s.replace(/ß/g, "ss") : s);

export function categoryCopy(m: Market, slug: string): CategoryCopy | null {
  const v = variantOf(m);
  const c = v ? pack(v)[slug] : undefined;
  if (!c) return null;
  return { heading: swiss(m, c.heading), intro: c.intro.map((x) => swiss(m, x)), faq: c.faq.map((x) => ({ q: swiss(m, x.q), a: swiss(m, x.a) })) };
}

/** 找文章用的關鍵字（比對文章代稱與標題） */
const TOPIC: Record<string, string[]> = {
  "s-33a6781b": ["mug", "tumbler", "bottle", "cup", "photo-gift"],
  "c-092751bd": ["pet", "dog", "cat"],
  "c-810df25a": ["blanket", "cushion", "pillow", "photo-gift", "photo gift"],
  "s-fb8f5835": ["t-shirt", "tee", "merch", "apparel", "printing"],
  "s-96a2b17e": ["hoodie", "merch", "apparel", "printing"],
  "s-6a33056a": ["tote", "bag", "giveaway"],
  "c-c8f61035": ["wall", "canvas", "photo-gift", "photo gift"],
  "s-f017d2ed": ["hat", "cap", "merch"],
};
export async function relatedPosts(m: Market, slug: string, limit = 3) {
  const words = TOPIC[slug];
  if (!words) return [];
  const posts = await listPosts(50, m.code);
  return posts.filter((p) => { const s = `${p.slug} ${p.title}`.toLowerCase(); return words.some((w) => s.includes(w)); }).slice(0, limit);
}

/** 區塊標題 */
export function copyLabels(m: Market) {
  const v = variantOf(m);
  if (v === "de") return { faq: "Häufige Fragen", posts: "Passende Ratgeber", guide: "So funktioniert die Bestellung" };
  if (v === "fr") return { faq: "Questions fréquentes", posts: "Articles utiles", guide: "Comment commander" };
  if (v === "ja") return { faq: "よくある質問", posts: "関連記事", guide: "ご注文の流れ" };
  return { faq: "FAQ", posts: "Helpful guides", guide: "How ordering works" };
}
