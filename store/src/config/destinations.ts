/**
 * 寄送國家與運費（任何國家站都能選寄到其他國家）。
 *   - 有國家站的國家：用那個站設定的運費與免運門檻，換算成目前站的幣別
 *   - 其他國家：依區域的美元運費換算
 * 純資料與純函式，瀏覽器與伺服器共用。
 */
import { digitsOf, markets, marketList, type Market, type MarketCode } from "./markets";

type Rule = { usd?: [fee: number, freeOver: number]; sameAs?: MarketCode; days: string };
const GROUPS: Record<string, Rule> = {
  /** 東亞、東南亞 */
  asia: { usd: [7.99, 69], days: "7–12" },
  /** 其他歐盟國家：和法國等歐元站同一套運費 */
  eu: { sameAs: "fr", days: "8–14" },
  /** 歐盟以外的歐洲 */
  europe: { usd: [12.99, 99], days: "8–15" },
  /** 加拿大、墨西哥 */
  na: { usd: [12.99, 99], days: "8–15" },
  latam: { usd: [14.99, 129], days: "12–25" },
  /** 中東：和阿聯站同一套 */
  me: { sameAs: "ae", days: "8–14" },
  /** 紐西蘭：和澳洲站同一套 */
  oc: { sameAs: "au", days: "8–14" },
  row: { usd: [14.99, 129], days: "10–20" },
};
const AREA: Record<string, string[]> = {
  asia: ["HK", "MO", "TH", "VN", "PH", "ID", "CN", "BN", "KH"],
  eu: ["AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "GR", "HU", "IE", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "SE"],
  europe: ["CH", "NO", "IS", "LI", "MC", "AD", "SM"],
  na: ["CA", "MX"],
  latam: ["AR", "CL", "CO", "PE", "UY", "CR", "PA", "EC"],
  me: ["SA", "QA", "KW", "BH", "OM", "IL", "TR", "JO"],
  oc: ["NZ"],
  row: ["IN", "ZA", "EG", "PK", "BD", "LK", "NP", "KE", "NG", "MA"],
};
const OWN = new Map(marketList.map((m) => [m.country, m]));
const GROUP_OF = new Map(Object.entries(AREA).flatMap(([g, cs]) => cs.map((c) => [c, g] as const)));

/** 可以選的寄送國家代碼 */
export const DESTINATIONS: string[] = [...new Set([...marketList.map((m) => m.country), ...Object.values(AREA).flat()])];
/** 這個國家有自己的站（例如日本 → 日本站）就回傳那個站 */
export const siteFor = (country: string): Market | undefined => OWN.get(country.toUpperCase());
export const isDestination = (c: string | null | undefined): c is string => !!c && DESTINATIONS.includes(c);

/** 國家名稱（依語系，例如 zh-TW「日本」、fr-FR「Japon」） */
export function countryName(code: string, lang: string): string {
  try { return new Intl.DisplayNames([lang], { type: "region" }).of(code) ?? code; } catch { return code; }
}
/** 依目前語系排序的寄送國家清單；目前站的國家排第一 */
export function destinationList(m: Market): { code: string; name: string }[] {
  const list = DESTINATIONS.map((code) => ({ code, name: countryName(code, m.lang) })).sort((a, b) => a.name.localeCompare(b.name, m.lang));
  const i = list.findIndex((x) => x.code === m.country);
  return i > 0 ? [list[i], ...list.slice(0, i), ...list.slice(i + 1)] : list;
}

/** 金額從某個幣別換到目前站的幣別（透過新台幣） */
const convert = (amount: number, from: Pick<Market, "rate">, to: Market) => {
  const v = (amount / from.rate) * to.rate;
  const f = 10 ** digitsOf(to.currency);
  return Math.round(v * f) / f;
};

/** 寄到某個國家的運費規則（目前站的幣別）；不在清單內回傳 null */
export function shippingTo(country: string, m: Market): { fee: number; freeOver: number; days: string } | null {
  const own = OWN.get(country);
  if (own) return own.code === m.code ? { ...m.shipping } : { fee: convert(own.shipping.fee, own, m), freeOver: convert(own.shipping.freeOver, own, m), days: own.shipping.days };
  const g = GROUP_OF.get(country);
  if (!g) return null;
  const r = GROUPS[g];
  if (r.sameAs) { const src = markets[r.sameAs]; return { fee: convert(src.shipping.fee, src, m), freeOver: convert(src.shipping.freeOver, src, m), days: r.days }; }
  const usd = markets.us;
  return { fee: convert(r.usd![0], usd, m), freeOver: convert(r.usd![1], usd, m), days: r.days };
}
