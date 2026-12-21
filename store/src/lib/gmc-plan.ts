/**
 * Merchant Center 自動建立商品 feed：決定哪些國家站還沒有資料來源、要建立什麼（純函式，可單獨測試）。
 */
import type { Market } from "@/config/markets";

/** Merchant API 回傳的資料來源（只取用得到的欄位） */
export type DataSource = {
  name: string;
  displayName?: string;
  primaryProductDataSource?: { feedLabel?: string; contentLanguage?: string; countries?: string[] };
  fileInput?: { fetchSettings?: { fetchUri?: string } };
};

/** 網址比對時忽略 http/https、www、結尾斜線與查詢參數 */
export const normUrl = (u: string) => u.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/[?#].*$/, "").replace(/\/+$/, "");

/** 與商品 feed 裡 <g:content_language> 相同：語系的前兩碼 */
export const feedLanguage = (m: Pick<Market, "lang">) => m.lang.slice(0, 2).toLowerCase();
export const feedUrl = (origin: string, m: Pick<Market, "prefix">) => `${origin.replace(/\/$/, "")}${m.prefix}/feed/google.xml`;

/** 這個國家站已經有資料來源了嗎：同一個 feed 網址，或同國家＋同語言的主要資料來源（包含手動建立的） */
export function hasSource(sources: DataSource[], m: Pick<Market, "country" | "lang" | "prefix">, origin: string): DataSource | undefined {
  const url = normUrl(feedUrl(origin, m)), lang = feedLanguage(m);
  return sources.find((s) => {
    const uri = s.fileInput?.fetchSettings?.fetchUri;
    if (uri && normUrl(uri) === url) return true;
    const p = s.primaryProductDataSource;
    if (!p || (p.contentLanguage ?? "").toLowerCase() !== lang) return false;
    return (p.feedLabel ?? "").toUpperCase() === m.country || (p.countries ?? []).map((c) => c.toUpperCase()).includes(m.country);
  });
}

/** 建立資料來源的內容：每天台灣時間 04:00 抓取該國家站的 feed */
export function sourceBody(origin: string, m: Pick<Market, "country" | "countryName" | "lang" | "prefix">) {
  return {
    displayName: `Kindmark ${m.country} (${m.countryName})`,
    primaryProductDataSource: { feedLabel: m.country, contentLanguage: feedLanguage(m), countries: [m.country] },
    fileInput: { fetchSettings: { enabled: true, fetchUri: feedUrl(origin, m), frequency: "FREQUENCY_DAILY", timeOfDay: { hours: 4 }, timeZone: "Asia/Taipei" } },
  };
}

/** 回傳還沒有資料來源、需要建立的國家站 */
export function planFeeds<M extends Pick<Market, "code" | "country" | "countryName" | "lang" | "prefix">>(markets: M[], sources: DataSource[], origin: string): M[] {
  return markets.filter((m) => !hasSource(sources, m, origin));
}
