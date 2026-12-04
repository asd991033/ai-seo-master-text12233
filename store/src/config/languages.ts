import type { Locale, Market } from "./markets";

/** 客戶自選的顯示語言（Cookie）。幣別、運費、付款方式仍照所在國家站，只換介面與商品文字的語言 */
export const LANG_COOKIE = "lang";
export const LANGS: { locale: Locale; label: string; tag: string }[] = [
  { locale: "zh-TW", label: "繁體中文", tag: "zh-TW" },
  { locale: "en", label: "English", tag: "en" },
  { locale: "ja", label: "日本語", tag: "ja" },
  { locale: "ko", label: "한국어", tag: "ko" },
  { locale: "fr", label: "Français", tag: "fr" },
  { locale: "de", label: "Deutsch", tag: "de" },
  { locale: "es", label: "Español (España)", tag: "es" },
  { locale: "es-419", label: "Español (Latinoamérica)", tag: "es-419" },
  { locale: "it", label: "Italiano", tag: "it" },
  { locale: "pt-BR", label: "Português (Brasil)", tag: "pt-BR" },
  { locale: "pt-PT", label: "Português (Portugal)", tag: "pt-PT" },
  { locale: "nl", label: "Nederlands", tag: "nl" },
  { locale: "sv", label: "Svenska", tag: "sv" },
  { locale: "da", label: "Dansk", tag: "da" },
  { locale: "nb", label: "Norsk", tag: "nb" },
  { locale: "pl", label: "Polski", tag: "pl" },
  { locale: "th", label: "ไทย", tag: "th" },
  { locale: "id", label: "Bahasa Indonesia", tag: "id" },
  { locale: "vi", label: "Tiếng Việt", tag: "vi" },
];
const BY = new Map(LANGS.map((l) => [l.locale as string, l]));
export const isLang = (v: unknown): v is Locale => typeof v === "string" && BY.has(v);

/** 套用客戶選的語言；沒選或選的就是該國預設語言時，原樣回傳 */
export function withLang(m: Market, lang: string | null | undefined): Market {
  if (!lang || !isLang(lang) || lang === m.locale || (m.locale === "de-CH" && lang === "de")) return m;
  // 國名原本寫中文的國家站，換成其他語言時改用英文國名（運送說明會用到）
  const countryName = lang !== "zh-TW" ? ({ tw: "Taiwan", hk: "Hong Kong" } as Record<string, string>)[m.code] ?? m.countryName : m.countryName;
  return { ...m, locale: lang, lang: BY.get(lang)!.tag, countryName };
}
/** 從 Cookie 標頭字串取出語言 */
export const langFromCookie = (cookie: string | null | undefined) => {
  const v = /(?:^|;\s*)lang=([^;]+)/.exec(cookie ?? "")?.[1];
  return v && isLang(decodeURIComponent(v)) ? decodeURIComponent(v) : null;
};
