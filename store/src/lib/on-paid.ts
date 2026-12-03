import "server-only";

/**
 * 訂單確認收到款項之後（金流付款通知、Stripe 查證、後台手動標為已收款）由伺服器送出購買轉換：
 * Meta 轉換 API 的 Purchase、GA4 的 purchase，並寄出付款確認信。失敗會由定時工作補送。不阻擋呼叫端。
 */
export function trackPaid(orderId: number) {
  void import("@/lib/meta-server").then((m) => m.sendMetaPurchase(orderId)).catch((e) => console.error("[meta] purchase failed", orderId, e));
  void import("@/lib/ga-server").then((m) => m.sendGaPurchase(orderId)).catch((e) => console.error("[ga] purchase failed", orderId, e));
  // 付款確認信（附訂單連結，訪客之後才找得到訂單）
  void import("@/lib/order-notify").then((m) => m.sendPaidMail(orderId)).catch((e) => console.error("[order-mail] failed", orderId, e));
}
