import "server-only";
import { and, eq, gt, like } from "drizzle-orm";
import { db, schema } from "@/db";
import { checkPaypalPayment } from "@/lib/paypal-sync";

/**
 * 一次性：PayPal 金額比對原本用字串比（無小數幣別 PayPal 回「349.00」、訂單是「349」），
 * 新台幣／日圓等付款成功的訂單被當成「金額不符」沒入帳。修正後把最近 60 天還沒入帳的 PayPal 訂單重查一次
 * （定時補查只看最近 3 天）。只有 PayPal 確認已收款且金額一致才會標成已付款。
 */
const K = "oneoff_paypal_recheck_1211_v1";

export async function oneoffPaypalRecheck() {
  const [done] = await db.select().from(schema.settings).where(eq(schema.settings.key, K));
  if (done) return;
  await db.insert(schema.settings).values({ key: K, value: "run" }).onConflictDoNothing();
  const since = Math.floor(Date.now() / 1000) - 60 * 86400;
  const rows = await db.select().from(schema.orders)
    .where(and(eq(schema.orders.paid, false), eq(schema.orders.status, "pending_payment"), like(schema.orders.paymentRef, "pp_%"), gt(schema.orders.createdAt, since)));
  const paid: string[] = [];
  for (const r of rows) if (await checkPaypalPayment(r)) paid.push(`${r.orderNo} ${r.total} ${r.currency}`);
  const msg = `checked ${rows.length}, now paid ${paid.length}${paid.length ? `: ${paid.join(", ")}` : ""}`;
  console.log(`[oneoff-paypal-recheck] ${msg}`);
  await db.update(schema.settings).set({ value: msg.slice(0, 300) }).where(eq(schema.settings.key, K));
}
