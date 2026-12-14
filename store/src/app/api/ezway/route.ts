import { eq, and, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { keyQs, orderFor } from "@/lib/order-access";
import { siteOrigin } from "@/lib/ecpay";
import { localize, marketOf } from "@/config/markets";

export const dynamic = "force-dynamic";

/**
 * 客人在訂單頁按「我已完成 EZ WAY 申報」（POST 表單，信件掃描器預先開連結不會誤觸）。
 * 訂單本人（已登入）或帶正確 key 才能回報；記下時間後回到訂單頁。
 */
export async function POST(req: Request) {
  const fd = await req.formData();
  const orderNo = String(fd.get("orderNo") ?? "").slice(0, 40), key = String(fd.get("key") ?? "").slice(0, 80) || null;
  const origin = siteOrigin(req);
  const order = await orderFor(orderNo, key);
  if (!order) return Response.redirect(`${origin}/login?next=${encodeURIComponent(`/orders/${orderNo}`)}`, 303);
  if (!order.ezwayDoneAt) await db.update(schema.orders).set({ ezwayDoneAt: Math.floor(Date.now() / 1000) }).where(and(eq(schema.orders.id, order.id), isNull(schema.orders.ezwayDoneAt)));
  return Response.redirect(`${origin}${localize(`/orders/${encodeURIComponent(orderNo)}`, marketOf(order.market))}${keyQs(order)}#ezway`, 303);
}
