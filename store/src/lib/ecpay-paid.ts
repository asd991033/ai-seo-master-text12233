import "server-only";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { sendOrderToSupplier } from "@/lib/supplier";
import { trackPaid } from "@/lib/on-paid";
import { sendMail } from "@/lib/mail";
import { site } from "@/config/site";

type Order = typeof schema.orders.$inferSelect;
const now = () => Math.floor(Date.now() / 1000);

/**
 * 綠界確認收款（付款通知或定時補查）：標成已付款、送供應商、送轉換。
 * 已取消的訂單只記下已收款、不送生產（留給後台決定退款或恢復）。回傳這次有沒有把訂單改成已付款。
 */
export async function applyEcpayPaid(order: Order, p: { PaymentType?: string; TradeNo?: string; MerchantTradeNo?: string }, via: "notify" | "query"): Promise<boolean> {
  if (order.paid) return false;
  const base = { paid: true, paidAt: now(), paymentMethod: `ecpay:${p.PaymentType ?? ""}`.slice(0, 60), paymentRef: (p.TradeNo ?? "").slice(0, 40), merchantTradeNo: (p.MerchantTradeNo ?? "").slice(0, 40) || null };
  if (order.status === "cancelled") {
    // 已取消的訂單（例如請客人重新下單、舊單作廢）又被客人用先前取得的超商代碼／ATM 帳號付款：
    // 記下已收款，但不送供應商生產、不改狀態，留給後台人工決定退款或恢復，避免和新訂單重複生產
    const hit = await db.update(schema.orders).set({ ...base, supplierNote: "⚠ 這張訂單已取消，但客人仍完成付款（綠界）。未送供應商，請確認是否與新訂單重複，再退款或恢復訂單。" }).where(and(eq(schema.orders.id, order.id), eq(schema.orders.paid, false))).returning({ id: schema.orders.id });
    if (hit.length) console.error("[ecpay] payment received for cancelled order", order.orderNo);
    return hit.length > 0;
  }
  // 只有「還沒付款 → 已付款」的那一次會成功（付款通知和客人導回可能同時到），避免重複送供應商
  const hit = await db.update(schema.orders).set({ ...base, status: order.status === "pending_payment" ? "reviewing" : order.status }).where(and(eq(schema.orders.id, order.id), eq(schema.orders.paid, false))).returning({ id: schema.orders.id });
  if (!hit.length) return false;
  if (via === "query") console.log(`[ecpay] payment confirmed by query (notify missed): ${order.orderNo}`);
  // 付款成功就自動把訂單送給供應商；不等它做完（失敗原因會記在訂單上）
  void sendOrderToSupplier(order.id).catch((e) => console.error("[supplier] auto send failed", order.orderNo, e));
  // 伺服器送出購買轉換（Meta 轉換 API、GA4；失敗會由定時工作補送）
  trackPaid(order.id);
  return true;
}

/** 綠界說已收款，但金額和訂單不符：不自動標已付款，記在訂單上並寄信通知店家，避免客人付了錢卻一直顯示待付款、沒人知道 */
export async function flagAmountMismatch(order: Order, amount: number) {
  const note = `⚠ 綠界通知已收款 NT$${amount}，但訂單金額是 NT$${Math.round(order.total)}，系統沒有自動標成已付款。請到綠界後台核對後手動處理。`;
  if (order.supplierNote === note) return;
  await db.update(schema.orders).set({ supplierNote: note }).where(eq(schema.orders.id, order.id));
  console.error("[ecpay] paid amount mismatch", order.orderNo, amount, order.total);
  await sendMail({ to: process.env.CHAT_NOTIFY_EMAIL?.trim() || site.contactEmail, subject: `【付款異常】${order.orderNo} 綠界收款金額不符`, text: note, html: `<p>${note}</p>` })
    .catch((e) => console.error("[ecpay] mismatch mail failed", (e as Error).message));
}
