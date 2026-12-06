import "server-only";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import ALTS from "./cover-alt.json";

/**
 * 新版情境封面：public/lifestyle/v2/<SKU>.webp。有新封面就用新的（網站上顯示），
 * 資料庫裡原本的封面不動——Google 購物的商品資料仍用原本沒有文字的封面，審核比較保險。
 */
let v2: Map<string, string> | null = null;
/** SKU → 檔案內容的短雜湊。網址帶上 ?v=雜湊，換圖後瀏覽器與圖片快取才會抓新的（檔名不變） */
function list(): Map<string, string> {
  if (v2) return v2;
  v2 = new Map();
  try {
    const dir = path.join(process.cwd(), "public", "lifestyle", "v2");
    for (const f of readdirSync(dir)) {
      if (!f.endsWith(".webp")) continue;
      v2.set(f.slice(0, -5), createHash("md5").update(readFileSync(path.join(dir, f))).digest("hex").slice(0, 8));
    }
  } catch { /* 沒有新封面 */ }
  return v2;
}

export function coverFor(sku: string, sample: string | null): string | null {
  const v = list().get(sku);
  return v ? `/lifestyle/v2/${sku}.webp?v=${v}` : sample;
}

/**
 * 分享與商品資料檔（Meta 目錄、Google Merchant）用的主圖：同一張新封面的 1080×1080 JPG 版
 * （由 app/lifestyle/v2/[file] 從 webp 轉出）。商品頁 og:image 和 feed 的 g:image_link 都用這個函式，換圖時兩邊一起變。
 * ?v= 用 webp 的內容雜湊：換圖＝網址改變，Meta／Google 才會重新抓圖。沒有新封面時回傳原本的封面。
 */
export function shareImageFor(sku: string, sample: string | null): string | null {
  const v = list().get(sku);
  return v ? `/lifestyle/v2/${sku}.jpg?v=${v}` : sample;
}
export const hasCover = (sku: string) => list().has(sku);

/** 新封面的描述性 alt（印了什麼、什麼情境），沒有新封面時回傳 null，沿用原本的說明 */
export function coverAlt(sku: string, locale: string): string | null {
  if (!list().has(sku)) return null;
  const a = (ALTS as Record<string, { zh: string; en: string }>)[sku];
  return a ? (locale === "en" ? a.en : a.zh) : null;
}
