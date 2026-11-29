"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** 每隔幾秒重新整理伺服器資料（後台看即時對話用）；正在輸入時不打斷 */
export function AutoRefresh({ seconds = 8 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => {
      const a = document.activeElement;
      if (document.hidden || (a instanceof HTMLTextAreaElement && a.value.trim())) return;
      router.refresh();
    }, seconds * 1000);
    return () => clearInterval(t);
  }, [router, seconds]);
  return null;
}
