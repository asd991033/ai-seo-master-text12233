import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { ecpayConfig, orderNoOf, payInfoOf, verifyMac } from "@/lib/ecpay";
import { sendPayInfoMail } from "@/lib/payinfo-notify";

export const dynamic = "force-dynamic";
const text = (s: string, status = 200) => new Response(s, { status, headers: { "Content-Type": "text/plain" } });

/**
 * 綠界的取號結果通知（客人選 ATM 轉帳或超商代碼時）。檢查碼正確才記下繳費資訊，並寄信給客人。
 * 綠界要求回「1|OK」。
 */
export async function POST(req: Request) {
  const cfg = ecpayConfig();
  if (!cfg) return text("0|not configured", 503);
  const p: Record<string, string> = {};
  for (const [k, v] of (await req.formData()).entries()) p[k] = String(v);
  if (!verifyMac(p, cfg.hashKey, cfg.hashIv) || p.MerchantID !== cfg.merchantId) return text("0|CheckMacValue Error", 400);
  const orderNo = p.CustomField1 || orderNoOf(p.MerchantTradeNo ?? "");
  const [order] = await db.select().from(schema.orders).where(eq(schema.orders.orderNo, orderNo));
  if (!order) return text("0|order not found", 404);
  const info = payInfoOf(p);
  if (info && !order.paid) {
    const changed = JSON.stringify(order.payInfo) !== JSON.stringify(info);
    await db.update(schema.orders).set({ payInfo: info }).where(eq(schema.orders.id, order.id));
    // 同一組繳費資訊只寄一次（綠界可能重送通知）
    if (changed) void sendPayInfoMail(order.id).catch((e) => console.error("[payinfo] mail failed", order.orderNo, e));
  }
  return text("1|OK");
}
