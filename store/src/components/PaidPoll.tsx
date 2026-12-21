"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** 客人付款完回到訂單頁、但付款通知還沒到：每 5 秒重新讀一次訂單，最多 1 分鐘（變成已付款後購買轉換才會送出） */
export function PaidPoll() {
  const router = useRouter();
  useEffect(() => {
    let n = 0;
    const t = setInterval(() => { if (++n > 12) clearInterval(t); else router.refresh(); }, 5000);
    return () => clearInterval(t);
  }, [router]);
  return null;
}
