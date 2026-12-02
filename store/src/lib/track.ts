"use client";
/** 送出 GA4／Google Ads 事件。沒有安裝追蹤碼時什麼都不做 */
export function track(event: string, params: Record<string, unknown> = {}) {
  const w = window as unknown as { gtag?: (...a: unknown[]) => void };
  try { w.gtag?.("event", event, params); } catch { /* 追蹤失敗不影響購物 */ }
}

type Fbq = (...a: unknown[]) => void;
const newEventId = () => { try { return crypto.randomUUID(); } catch { return `${Date.now()}-${Math.random().toString(36).slice(2)}`; } };

/**
 * 送出 Meta 像素事件。像素是延後載入的，還沒就緒時等一下再送；沒有安裝像素就什麼都不做。
 * 每個事件都帶 eventID（沒指定就自動產生），伺服器端若送同一筆事件要用同一個 ID 才會去重。
 */
export function metaTrack(event: string, params: Record<string, unknown> = {}, eventID: string = newEventId(), custom = false) {
  let tries = 0;
  const send = () => {
    const fbq = (window as unknown as { fbq?: Fbq }).fbq;
    if (typeof fbq !== "function") { if (++tries < 20) setTimeout(send, 300); return; }
    try { fbq(custom ? "trackCustom" : "track", event, params, { eventID }); } catch { /* 追蹤失敗不影響購物 */ }
  };
  send();
}

/**
 * Meta 進階比對：知道客人的 email／電話時（已登入會員、結帳頁填好），重新 init 像素帶上這些資料，
 * 之後的 AddToCart、InitiateCheckout 等事件都會附上（像素會在瀏覽器先雜湊再送出）。也記在這台裝置上，下次進站沿用。
 */
export function metaUser(u: { email?: string; phone?: string }) {
  const em = u.email?.trim().toLowerCase(), ph = u.phone?.replace(/\D/g, "").replace(/^0+/, "");
  if (!em && !ph) return;
  try { localStorage.setItem("km-mu", JSON.stringify({ em, ph })); } catch { /* 無法記錄就只用這一次 */ }
  initMetaUser({ em, ph });
}
function initMetaUser(d: { em?: string; ph?: string }) {
  let tries = 0;
  const go = () => {
    const w = window as unknown as { fbq?: Fbq; __kmPixel?: string };
    if (typeof w.fbq !== "function" || !w.__kmPixel) { if (++tries < 20) setTimeout(go, 300); return; }
    try { w.fbq("init", w.__kmPixel, { ...(d.em ? { em: d.em } : {}), ...(d.ph ? { ph: d.ph } : {}) }); } catch { /* 不影響購物 */ }
  };
  go();
}
/** 進站時帶入這台裝置上次記下的 email／電話（MetaPageView 呼叫） */
export function restoreMetaUser() {
  try { const v = JSON.parse(localStorage.getItem("km-mu") ?? "null"); if (v && (v.em || v.ph)) initMetaUser(v); } catch { /* 沒有記錄 */ }
}
