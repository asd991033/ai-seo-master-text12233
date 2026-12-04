import "server-only";
import type { Market } from "@/config/markets";
import { isTrLocale, trStats } from "./tr";
import { registerTrSources } from "./tr-sources";

/**
 * 新語系的國家站（法、西、義、德、巴西）要等商品內容翻譯達 90% 才開放搜尋引擎收錄、列入 hreflang 與 sitemap，
 * 避免一開始被收錄成英文內容。環境變數 I18N_INDEX_ALL=1 可強制全部開放。
 */
let memo: { at: number; ok: Record<string, boolean> } | null = null;
export function marketReady(m: Pick<Market, "locale">): boolean {
  const locale = m.locale === "de-CH" ? "de" : m.locale;
  if (!isTrLocale(locale) || process.env.I18N_INDEX_ALL === "1") return true;
  if (!memo || Date.now() - memo.at > 10 * 60 * 1000) {
    registerTrSources();
    const s = trStats();
    memo = { at: Date.now(), ok: Object.fromEntries(Object.entries(s).map(([l, v]) => [l, v.total > 0 && v.done / v.total >= 0.9])) };
  }
  return !!memo.ok[locale];
}
