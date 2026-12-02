import "server-only";
import { and, eq, gt, isNotNull, isNull, lt } from "drizzle-orm";
import { db, schema } from "@/db";
import { purchasePayload, trackingFromCookies } from "./ga-track";
import { trackable } from "./attribution";

export { purchasePayload, trackingFromCookies };

const gaCfg = () => {
  const id = process.env.GA_ID?.trim(), secret = process.env.GA_API_SECRET?.trim();
  return id && secret ? { id, secret } : null;
};

/**
 * 付款確認當下由伺服器送出 GA4 的 purchase（Measurement Protocol）。帶著下單時記下的 client_id 與 session_id，
 * GA4 才會把這筆購買接回原本的廣告來源，不會因為客人從金流頁跳回來而被算成 (direct)。每張訂單只送一次。
 * 需要 GA_ID 與 GA_API_SECRET（GA4 後台 → 管理 → 資料串流 → Measurement Protocol API 密鑰）。
 */
export async function sendGaPurchase(orderId: number, now = Math.floor(Date.now() / 1000)): Promise<boolean> {
  const c = gaCfg();
  if (!c) return false;
  const { orders } = schema;
  // 先搶下這張訂單再送，避免和瀏覽器或定時工作重複
  const [o] = await db.update(orders).set({ trackedAt: now }).where(and(eq(orders.id, orderId), eq(orders.paid, true), isNull(orders.trackedAt))).returning();
  if (!o) return false;
  if (!trackable(o)) return false;
  // GA4 只接受 72 小時內的事件
  if ((o.paidAt ?? now) < now - 70 * 3600) return false;
  try {
    const items = await db.select().from(schema.orderItems).where(eq(schema.orderItems.orderId, o.id));
    const res = await fetch(`https://www.google-analytics.com/mp/collect?measurement_id=${encodeURIComponent(c.id)}&api_secret=${encodeURIComponent(c.secret)}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...purchasePayload(o, items), timestamp_micros: (o.paidAt ?? now) * 1_000_000 }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return true;
  } catch (e) {
    console.error("[ga] server purchase failed", o.orderNo, e);
    await db.update(orders).set({ trackedAt: null }).where(eq(orders.id, o.id));
    return false;
  }
}

/** 定時補送：已付款但還沒送出 purchase 的訂單（付款當下送失敗、或服務剛好重啟） */
export async function sendMissedPurchases(now = Math.floor(Date.now() / 1000)): Promise<number> {
  if (!gaCfg()) return 0;
  const { orders } = schema;
  const rows = await db.select({ id: orders.id }).from(orders)
    .where(and(eq(orders.paid, true), isNull(orders.trackedAt), isNotNull(orders.paidAt), lt(orders.paidAt, now - 5 * 60), gt(orders.paidAt, now - 70 * 3600))).limit(50);
  let n = 0;
  for (const r of rows) if (await sendGaPurchase(r.id, now)) n++;
  return n;
}
