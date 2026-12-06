import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { keyQs, orderFor } from "@/lib/order-access";
import { siteOrigin } from "@/lib/ecpay";
import { createPaypalOrder, paypalEnabled } from "@/lib/paypal";
import { localize, marketOf } from "@/config/markets";

export const dynamic = "force-dynamic";

/** 建立 PayPal 付款並把客戶帶到 PayPal。只有訂單本人、且訂單尚未付款時才會建立 */
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams, orderNo = sp.get("orderNo") ?? "";
  const origin = siteOrigin(req);
  const order = await orderFor(orderNo, sp.get("key"));
  if (!order) return Response.redirect(`${origin}/login?next=${encodeURIComponent(`/orders/${orderNo}`)}`, 302);
  const m = marketOf(order.market);
  const orderUrl = `${origin}${localize(`/orders/${encodeURIComponent(orderNo)}`, m)}`, k = keyQs(order, "&");
  if (!paypalEnabled(order.currency) || order.paid || order.status !== "pending_payment") return Response.redirect(`${orderUrl}${keyQs(order)}`, 302);
  const items = await db.select({ name: schema.orderItems.name, qty: schema.orderItems.qty }).from(schema.orderItems).where(eq(schema.orderItems.orderId, order.id));
  try {
    const pp = await createPaypalOrder({
      orderNo: order.orderNo, total: order.total, currency: order.currency,
      returnUrl: `${origin}/api/paypal/return?orderNo=${encodeURIComponent(order.orderNo)}${k}`, cancelUrl: `${orderUrl}${keyQs(order)}`,
      description: items.map((i) => `${i.name} × ${i.qty}`).join(", "),
    });
    await db.update(schema.orders).set({ paymentRef: `pp_${pp.id}`.slice(0, 80) }).where(eq(schema.orders.id, order.id));
    return Response.redirect(pp.url, 303);
  } catch (e) {
    console.error("[paypal] create order failed", order.orderNo, e);
    return Response.redirect(`${orderUrl}?payerr=1${k}`, 302);
  }
}
