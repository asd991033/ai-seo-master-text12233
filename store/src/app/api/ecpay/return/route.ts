import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { ecpayConfig, orderNoOf, siteOrigin, verifyMac } from "@/lib/ecpay";
import { applyEcpayPaid } from "@/lib/ecpay-paid";

export const dynamic = "force-dynamic";

/**
 * 付款完成後，綠界把客戶的瀏覽器導回這裡（POST），帶著和付款通知相同的付款結果與檢查碼。
 * 檢查碼正確、交易成功、金額相符就直接標成已付款（不用等伺服器通知，客人回到訂單頁就看到已付款，
 * Google Ads／GA4 的購買轉換才會送出），再轉回訂單頁。
 */
export async function POST(req: Request) {
  let orderNo = "", key = "";
  try {
    const fd = await req.formData();
    const p: Record<string, string> = {};
    for (const [k, v] of fd.entries()) p[k] = String(v);
    orderNo = (p.CustomField1 ?? "").replace(/[^0-9A-Za-z-]/g, "").slice(0, 30);
    key = (p.CustomField2 ?? "").replace(/[^0-9A-Za-z_-]/g, "").slice(0, 40);
    const cfg = ecpayConfig();
    if (cfg && p.RtnCode === "1" && p.SimulatePaid !== "1" && verifyMac(p, cfg.hashKey, cfg.hashIv) && p.MerchantID === cfg.merchantId) {
      const no = p.CustomField1 || orderNoOf(p.MerchantTradeNo ?? "");
      const [order] = await db.select().from(schema.orders).where(eq(schema.orders.orderNo, no));
      if (order && !order.paid && Number(p.TradeAmt) === Math.round(order.total)) await applyEcpayPaid(order, p, "notify");
    }
  } catch (e) { console.error("[ecpay] return handling failed", (e as Error).message); }
  return Response.redirect(`${siteOrigin(req)}${orderNo ? `/orders/${orderNo}?paid=1${key ? `&key=${key}` : ""}` : "/account"}`, 303);
}
export const GET = POST;
