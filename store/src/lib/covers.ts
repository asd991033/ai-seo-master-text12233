import "server-only";
import { readdirSync } from "node:fs";
import path from "node:path";
import ALTS from "@/data/cover-alt.json";

/**
 * 新版情境封面：public/lifestyle/v2/<SKU>.webp。有新封面就用新的（網站上顯示），
 * 資料庫裡原本的封面不動——Google 購物的商品資料仍用原本沒有文字的封面，審核比較保險。
 */
let v2: Set<string> | null = null;
function list(): Set<string> {
  if (v2) return v2;
  try {
    v2 = new Set(readdirSync(path.join(process.cwd(), "public", "lifestyle", "v2")).filter((f) => f.endsWith(".webp")).map((f) => f.slice(0, -5)));
  } catch {
    v2 = new Set();
  }
  return v2;
}

export function coverFor(sku: string, sample: string | null): string | null {
  return list().has(sku) ? `/lifestyle/v2/${sku}.webp` : sample;
}

/** 新封面的描述性 alt（印了什麼、什麼情境），沒有新封面時回傳 null，沿用原本的說明 */
export function coverAlt(sku: string, locale: string): string | null {
  if (!list().has(sku)) return null;
  const a = (ALTS as Record<string, { zh: string; en: string }>)[sku];
  return a ? (locale === "en" ? a.en : a.zh) : null;
}
