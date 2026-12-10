"use client";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { metaTrack, restoreMetaUser, track } from "@/lib/track";

/** 站內換頁不會重新載入像素，所以路徑改變時補送一次 PageView（第一次載入由基礎程式碼送） */
export function MetaPageView() {
  const path = usePathname();
  const first = useRef(true);
  useEffect(() => {
    // 第一次載入：帶入這台裝置上次記下的 email／電話（Meta 進階比對）
    if (first.current) { first.current = false; restoreMetaUser(); return; }
    metaTrack("PageView");
  }, [path]);
  return null;
}

/** 進入某個頁面時送一次指定事件（商品頁的 ViewContent、排版頁的 CustomizeProduct） */
export function MetaEvent({ event, params }: { event: string; params: Record<string, unknown> }) {
  const key = JSON.stringify([event, params]);
  useEffect(() => {
    const prm = JSON.parse(key)[1] as Record<string, unknown>;
    metaTrack(event, prm);
    // 商品頁同時送 GA4／Google Ads 的 view_item（gtag 是延後載入的，還沒就緒時等一下再送）
    if (event !== "ViewContent") return;
    let tries = 0, timer: ReturnType<typeof setTimeout> | undefined;
    const send = () => {
      if (typeof (window as unknown as { gtag?: unknown }).gtag !== "function") { if (++tries < 20) timer = setTimeout(send, 300); return; }
      const id = (prm.content_ids as string[] | undefined)?.[0];
      track("view_item", { currency: prm.currency, ...(prm.value != null ? { value: prm.value } : {}), items: [{ item_id: id, item_name: prm.content_name, ...(prm.value != null ? { price: prm.value } : {}) }] });
    };
    send();
    return () => clearTimeout(timer);
  }, [event, key]);
  return null;
}
