"use client";
import { useEffect } from "react";
import { metaTrack, metaUser, track } from "@/lib/track";
import { purchaseEventId } from "@/lib/meta-ids";

export type UserData = { email?: string; phone_number?: string; address?: { first_name?: string; street?: string; city?: string; region?: string; postal_code?: string; country?: string } };
type Props = {
  orderNo: string; accessKey: string | null; value: number; shipping: number; currency: string; adsSendTo: string | null;
  /** 伺服器已經送過這張訂單的 GA4 purchase，瀏覽器就不再送 */
  tracked: boolean;
  /** 加強型轉換用的客戶資料（gtag 會先雜湊再送給 Google） */
  userData: UserData;
  items: { item_id: string; item_name: string; quantity: number; price: number }[];
};

/** 訂單付款成功後送出一次「購買」轉換（GA4 purchase ＋ Google Ads 轉換）。同一張訂單只送一次 */
export function PurchaseEvent({ orderNo, accessKey, value, shipping, currency, adsSendTo, tracked, userData, items }: Props) {
  // Meta 像素的 Purchase：和 Google 的分開記錄，同一張訂單只送一次；eventID 與伺服器端相同讓 Meta 去重
  useEffect(() => {
    const key = `meta-purchase-sent:${orderNo}`;
    try { if (localStorage.getItem(key)) return; localStorage.setItem(key, "1"); } catch { /* 無法記錄就照送，Meta 會用 eventID 去重 */ }
    metaTrack("Purchase", {
      value, currency, order_id: orderNo, content_type: "product",
      content_ids: [...new Set(items.map((i) => i.item_id))], contents: items.map((i) => ({ id: i.item_id, quantity: i.quantity })),
      num_items: items.reduce((a, i) => a + i.quantity, 0),
    }, purchaseEventId(orderNo));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderNo]);
  useEffect(() => {
    // GA4 的 purchase 由伺服器在確認付款時送出（tracked）；Google Ads 的轉換仍由瀏覽器送（交易編號去重）
    const gaKey = `purchase-sent:${orderNo}`, adsKey = `ads-conv-sent:${orderNo}`;
    let sendGa = !tracked, sendAds = !!adsSendTo;
    try {
      if (localStorage.getItem(gaKey)) sendGa = false;
      if (localStorage.getItem(adsKey)) sendAds = false;
      if (sendGa) localStorage.setItem(gaKey, "1");
      if (sendAds) localStorage.setItem(adsKey, "1");
    } catch { /* 無法記錄就照送 */ }
    if (!sendGa && !sendAds) return;
    // 追蹤碼是延後載入的，等它就緒再送
    let tries = 0;
    const timer = setInterval(() => {
      const w = window as unknown as { gtag?: (...a: unknown[]) => void };
      const ready = typeof w.gtag === "function";
      if (!ready && ++tries < 20) return;
      clearInterval(timer);
      if (!ready) return; // 追蹤碼被擋掉：交給伺服器補送
      try { w.gtag!("set", "user_data", userData); } catch { /* 不影響購物 */ }
      if (sendGa) {
        track("purchase", { transaction_id: orderNo, value, currency, shipping, items });
        void fetch("/api/track/purchase", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ orderNo, key: accessKey }), keepalive: true }).catch(() => {});
      }
      if (sendAds) track("conversion", { send_to: adsSendTo, value, currency, transaction_id: orderNo });
    }, 300);
    return () => clearInterval(timer);
  }, [orderNo, accessKey, value, shipping, currency, adsSendTo, tracked, userData, items]);
  // 記下這位客人的 email／電話，之後在這台裝置的 Meta 事件都能比對
  useEffect(() => { metaUser({ email: userData.email, phone: userData.phone_number }); }, [userData.email, userData.phone_number]);
  return null;
}
