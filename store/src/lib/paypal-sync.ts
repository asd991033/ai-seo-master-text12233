import "server-only";
import { and, eq, gt, like } from "drizzle-orm";
import { db, schema } from "@/db";
import { sendOrderToSupplier } from "@/lib/supplier";
import { capturePaypalOrder, getPaypalOrder, paypalAmountMatches, paypalConfig, type PaypalOrder } from "@/lib/paypal";
import { trackPaid } from "@/lib/on-paid";

/**
 * PayPal 付款確認：客戶在 PayPal 按「付款」後回到本站（或定時補查），向 PayPal 收款（capture）。
 * 收款完成、金額與幣別都和訂單一致，才把訂單標成已付款並送單給供應商。
 * paymentRef：付款前存「pp_<PayPal 訂單編號>」，收款後改存「ppc_<收款編號>」（退款要用）。
 */
type Order = typeof schema.orders.$inferSelect;

async function markPaid(order: Order, pp: PaypalOrder): Promise<boolean> {
  const unit = pp.purchase_units?.[0];
  const cap = unit?.payments?.captures?.find((c) => c.status === "COMPLETED") ?? unit?.payments?.captures?.find((c) => c.status === "PENDING");
  if (pp.status !== "COMPLETED" || !cap) return false;
  if (cap.amount.currency_code !== order.currency || !paypalAmountMatches(cap.amount.value, order.total, order.currency)) {
    console.error("[paypal] amount mismatch", order.orderNo, cap.amount, order.total, order.currency);
    return false;
  }
  // PENDING：PayPal 還在審核（例如 eCheck），先不送單，等定時補查變成 COMPLETED
  if (cap.status !== "COMPLETED") return false;
  const done = await db.update(schema.orders)
    .set({ paid: true, paidAt: Math.floor(Date.now() / 1000), paymentMethod: "paypal", paymentRef: `ppc_${cap.id}`.slice(0, 80), status: order.status === "pending_payment" ? "reviewing" : order.status })
    .where(and(eq(schema.orders.id, order.id), eq(schema.orders.paid, false))).returning({ id: schema.orders.id });
  if (done.length) {
    void sendOrderToSupplier(order.id).catch((e) => console.error("[supplier] auto send failed", order.orderNo, e));
    trackPaid(order.id);
  }
  return true;
}

/** 查這張訂單的 PayPal 付款結果；客戶已核准但還沒收款的就收款。回傳訂單是否已付款 */
export async function checkPaypalPayment(order: Order): Promise<boolean> {
  if (order.paid) return true;
  if (!order.paymentRef?.startsWith("pp_") || !paypalConfig()) return false;
  const id = order.paymentRef.slice(3);
  try {
    let pp = await getPaypalOrder(id);
    if (pp.status === "APPROVED") {
      try { pp = await capturePaypalOrder(id); }
      catch (e) {
        // 同時有兩個請求在收款：另一個已經收完，重新查一次
        if ((e as { issue?: string }).issue === "ORDER_ALREADY_CAPTURED") pp = await getPaypalOrder(id); else throw e;
      }
    }
    return await markPaid(order, pp);
  } catch (e) {
    console.error("[paypal] check failed", order.orderNo, e);
    return false;
  }
}

/** 定時補查：最近三天開過 PayPal 付款頁、但還沒標成已付款的訂單（客戶付完沒回到本站時） */
export async function syncPaypalPayments(): Promise<number> {
  if (!paypalConfig()) return 0;
  const since = Math.floor(Date.now() / 1000) - 3 * 86400;
  const rows = await db.select().from(schema.orders)
    .where(and(eq(schema.orders.paid, false), eq(schema.orders.status, "pending_payment"), like(schema.orders.paymentRef, "pp_%"), gt(schema.orders.createdAt, since))).limit(100);
  let n = 0;
  for (const r of rows) if (r.paymentRef?.startsWith("pp_") && (await checkPaypalPayment(r))) n++;
  return n;
}
