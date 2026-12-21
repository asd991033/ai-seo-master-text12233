import "server-only";
import { and, eq, gt, isNotNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { ecpayConfig, parseQueryReply, queryFields, queryUrl, verifyMac } from "@/lib/ecpay";
import { applyEcpayPaid, flagAmountMismatch } from "@/lib/ecpay-paid";

/**
 * 定時補查綠界付款：客人拿到超商代碼／ATM 帳號後去付款，但綠界的付款通知沒送到（或送到時出錯），
 * 訂單會一直停在待付款，客人以為被騙。最近 10 天取過號、還沒付款的訂單，逐筆向綠界查詢交易狀態。
 */
export async function syncEcpayPayments(): Promise<number> {
  const cfg = ecpayConfig();
  if (!cfg) return 0;
  const since = Math.floor(Date.now() / 1000) - 10 * 86400;
  const rows = await db.select().from(schema.orders)
    .where(and(eq(schema.orders.paid, false), isNotNull(schema.orders.payInfo), gt(schema.orders.createdAt, since))).limit(200);
  let n = 0;
  for (const o of rows) {
    const tn = o.payInfo?.tradeNo;
    if (!tn) continue;
    try {
      const res = await fetch(queryUrl(cfg), {
        method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams(Object.entries(queryFields(cfg, tn)).map(([k, v]) => [k, String(v)])).toString(),
        signal: AbortSignal.timeout(20_000),
      });
      const p = parseQueryReply(await res.text());
      if (!res.ok || !p.CheckMacValue || !verifyMac(p, cfg.hashKey, cfg.hashIv)) { console.error("[ecpay] query failed", o.orderNo, res.status); continue; }
      if (p.TradeStatus !== "1") continue;
      const amount = Number(p.TradeAmt);
      if (amount !== Math.round(o.total)) { await flagAmountMismatch(o, amount); continue; }
      if (await applyEcpayPaid(o, p, "query")) n++;
    } catch (e) {
      console.error("[ecpay] query error", o.orderNo, (e as Error).message);
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  return n;
}
