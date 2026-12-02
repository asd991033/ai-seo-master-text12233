/**
 * 廣告來源（第一方 Cookie）：客人落地時記下 utm、廣告點擊代碼、落地頁與來源網址，下單時寫進訂單。
 * 純函式，middleware（Edge）與伺服器共用，不能引用 node 模組。
 */

export const ATTR_COOKIE = "km_attr";
export const ATTR_MAX_AGE = 90 * 86400;
const UTM = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"] as const;
const CLICK = ["fbclid", "gclid", "gbraid", "wbraid"] as const;

export type Attribution = {
  utm_source?: string; utm_medium?: string; utm_campaign?: string; utm_content?: string; utm_term?: string;
  fbclid?: string; gclid?: string; gbraid?: string; wbraid?: string;
  /** 帶來這次來源的落地頁（路徑＋參數）、外部來源網址、這次來源的時間（秒） */
  landing?: string; referrer?: string; ts?: number;
  /** 第一次進站的時間（秒），之後不會被覆蓋 */
  first?: number;
};

const clip = (v: string | null | undefined, n: number) => (v ? v.trim().slice(0, n) : undefined);

/** 正式網站的網域（其他網域，例如 *.up.railway.app、localhost，不送追蹤事件） */
export function prodHosts(env = typeof process !== "undefined" ? process.env.PROD_HOSTS : undefined) {
  return (env?.trim() || "kindmarkz.com,www.kindmarkz.com").split(",").map((h) => h.trim().toLowerCase()).filter(Boolean);
}
export const isProdHost = (host: string | null | undefined, hosts = prodHosts()) => !!host && hosts.includes(host.split(":")[0].toLowerCase());

export function parseAttribution(raw: string | undefined | null): Attribution | null {
  if (!raw) return null;
  // 從 middleware 的 req.cookies 讀到的是已解碼的 JSON；從原始 Cookie 標頭讀到的是編碼過的
  for (const f of [(x: string) => x, decodeURIComponent, (x: string) => decodeURIComponent(decodeURIComponent(x))]) {
    try {
      const v = JSON.parse(f(raw));
      if (v && typeof v === "object" && !Array.isArray(v)) return v as Attribution;
    } catch { /* 換下一種讀法 */ }
  }
  return null;
}
/** Cookie 值（Next 的 cookies.set 會再做 URL 編碼） */
export const serializeAttribution = (a: Attribution) => JSON.stringify(a);

/**
 * 依這次進站的網址更新來源資料（last non-direct click：有新的 utm 或廣告點擊代碼才覆蓋）。
 * 沒有變化回傳 null（不必重寫 Cookie）。
 */
export function nextAttribution(url: URL, referer: string | null, prev: Attribution | null, now = Math.floor(Date.now() / 1000)): Attribution | null {
  const q = url.searchParams;
  const fresh: Attribution = {};
  for (const k of [...UTM, ...CLICK]) { const v = clip(q.get(k), k === "fbclid" || k === "gclid" ? 300 : 150); if (v) fresh[k] = v; }
  let ref: string | undefined;
  try { if (referer) { const r = new URL(referer); if (r.host !== url.host) ref = clip(`${r.origin}${r.pathname}`, 300); } } catch { /* 無效的來源網址 */ }
  const landing = clip(`${url.pathname}${url.search}`, 300);
  const compact = (a: Attribution) => Object.fromEntries(Object.entries(a).filter(([, v]) => v !== undefined)) as Attribution;
  if (Object.keys(fresh).length) return compact({ ...fresh, landing, referrer: ref, ts: now, first: prev?.first ?? now });
  if (prev) return null;
  // 第一次進站但沒有廣告參數（直接輸入、自然搜尋）：只記落地頁與來源
  return compact({ landing, referrer: ref, ts: now, first: now });
}

/** Meta 的 _fbc 格式：fb.1.<點擊時間毫秒>.<fbclid> */
export const fbcFromFbclid = (fbclid: string, ms = Date.now()) => `fb.1.${ms}.${fbclid}`;
/** 既有的 _fbc 是不是同一個 fbclid（是就沿用，不覆蓋點擊時間） */
export const fbcMatches = (fbc: string | undefined, fbclid: string) => !!fbc && fbc.endsWith(`.${fbclid}`);

/** 下單時要存進訂單的欄位 */
export function orderAttribution(a: Attribution | null) {
  if (!a) return { gclid: null as string | null };
  return {
    utmSource: a.utm_source ?? null, utmMedium: a.utm_medium ?? null, utmCampaign: a.utm_campaign ?? null, utmContent: a.utm_content ?? null, utmTerm: a.utm_term ?? null,
    gbraid: a.gbraid ?? null, wbraid: a.wbraid ?? null, landingPage: a.landing ?? null, referrer: a.referrer ?? null, firstSeenAt: a.first ?? null,
    gclid: a.gclid ?? null,
  };
}

/** 從請求取出來源資料與網站網域（下單 API 用） */
export function attributionFromRequest(headers: { get(name: string): string | null }) {
  const jar = new Map((headers.get("cookie") ?? "").split(";").map((x) => { const i = x.indexOf("="); return [x.slice(0, i).trim(), x.slice(i + 1).trim()] as [string, string]; }));
  const a = parseAttribution(jar.get(ATTR_COOKIE));
  const host = (headers.get("x-forwarded-host") ?? headers.get("host") ?? "").split(",")[0].trim().toLowerCase().slice(0, 120) || null;
  // gclid 以 Google 的 _gcl_aw 為主，沒有時（Cookie 被擋）才用落地網址記下的（由呼叫端合併）
  return { ...orderAttribution(a), sourceHost: host };
}

/** 這張訂單要不要送轉換：測試單、或在非正式網域（測試環境）下的單都不送 */
export const trackable = (o: { isTest?: boolean | null; sourceHost?: string | null }, hosts = prodHosts()) => !o.isTest && (!o.sourceHost || isProdHost(o.sourceHost, hosts));
