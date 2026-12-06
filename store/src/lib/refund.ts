import "server-only";
import { checkMac, ecpayConfig } from "./ecpay";
import { stripeConfig, toMinor } from "./stripe";
import { paypalApi, paypalValue } from "./paypal";

/**
 * 線上退款：
 *  - 綠界信用卡：先試「退刷」（已關帳的交易，可部分退）；還沒關帳的交易改用「放棄」授權（只能全額）。
 *  - Stripe：建立 Refund（可部分退）。
 * ATM、超商代碼等非信用卡付款，金流沒有退款 API，要手動匯款退給客人。
 */
export type RefundResult = { ok: true; ref: string } | { ok: false; error: string };

const ECPAY_ACTIONS = { R: "退刷", N: "放棄授權", E: "取消關帳" } as const;

async function ecpayAction(action: keyof typeof ECPAY_ACTIONS, merchantTradeNo: string, tradeNo: string, amount: number) {
  const cfg = ecpayConfig()!;
  const params: Record<string, string | number> = { MerchantID: cfg.merchantId, MerchantTradeNo: merchantTradeNo, TradeNo: tradeNo, Action: action, TotalAmount: Math.round(amount) };
  params.CheckMacValue = checkMac(params, cfg.hashKey, cfg.hashIv);
  const res = await fetch(`https://payment${cfg.stage ? "-stage" : ""}.ecpay.com.tw/CreditDetail/DoAction`, {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)])),
  });
  const q = new URLSearchParams((await res.text()).trim());
  return { ok: q.get("RtnCode") === "1", msg: q.get("RtnMsg") ?? `HTTP ${res.status}` };
}

export async function refundEcpay(o: { merchantTradeNo: string; tradeNo: string; amount: number; full: boolean }): Promise<RefundResult> {
  if (!ecpayConfig()) return { ok: false, error: "綠界尚未設定" };
  const r = await ecpayAction("R", o.merchantTradeNo, o.tradeNo, o.amount);
  if (r.ok) return { ok: true, ref: `綠界退刷 ${Math.round(o.amount)}` };
  // 尚未關帳的交易不能退刷，只能整筆放棄授權（必要時先取消關帳）
  if (!o.full) return { ok: false, error: `綠界退刷失敗：${r.msg}（若交易尚未關帳，只能全額退款）` };
  let n = await ecpayAction("N", o.merchantTradeNo, o.tradeNo, o.amount);
  if (!n.ok) {
    const e = await ecpayAction("E", o.merchantTradeNo, o.tradeNo, o.amount);
    if (e.ok) n = await ecpayAction("N", o.merchantTradeNo, o.tradeNo, o.amount);
  }
  return n.ok ? { ok: true, ref: "綠界放棄授權（全額）" } : { ok: false, error: `綠界退款失敗：退刷「${r.msg}」、放棄授權「${n.msg}」` };
}

async function stripeApi<T>(method: "GET" | "POST", path: string, body?: URLSearchParams): Promise<T> {
  const cfg = stripeConfig();
  if (!cfg) throw new Error("Stripe 尚未設定");
  const res = await fetch(`https://api.stripe.com/v1${path}`, { method, headers: { Authorization: `Bearer ${cfg.secret}`, ...(body ? { "Content-Type": "application/x-www-form-urlencoded" } : {}) }, body });
  const json = (await res.json()) as T & { error?: { message?: string } };
  if (!res.ok) throw new Error(json.error?.message ?? `Stripe HTTP ${res.status}`);
  return json;
}

export async function refundStripe(o: { paymentRef: string; amount: number; currency: string; orderNo: string }): Promise<RefundResult> {
  try {
    let pi = o.paymentRef;
    if (pi.startsWith("cs_")) pi = (await stripeApi<{ payment_intent?: string }>("GET", `/checkout/sessions/${encodeURIComponent(pi)}`)).payment_intent ?? "";
    if (!pi.startsWith("pi_")) return { ok: false, error: "找不到 Stripe 付款編號" };
    const r = await stripeApi<{ id: string; status: string }>("POST", "/refunds", new URLSearchParams({ payment_intent: pi, amount: String(toMinor(o.amount, o.currency)), "metadata[orderNo]": o.orderNo }));
    return r.status === "failed" || r.status === "canceled" ? { ok: false, error: `Stripe 退款 ${r.status}` } : { ok: true, ref: `Stripe ${r.id}（${r.status}）` };
  } catch (e) {
    return { ok: false, error: `Stripe 退款失敗：${(e as Error).message}` };
  }
}

/** 這張訂單能不能線上退款，以及用哪個管道 */
export function refundChannel(o: { paymentMethod: string; paymentRef: string | null }): "ecpay" | "stripe" | "paypal" | "manual" {
  if (o.paymentMethod === "stripe" && o.paymentRef) return "stripe";
  if (o.paymentMethod === "paypal" && o.paymentRef?.startsWith("ppc_")) return "paypal";
  if (/^ecpay:Credit/i.test(o.paymentMethod) && o.paymentRef) return "ecpay";
  return "manual";
}

/** PayPal：對收款編號（paymentRef 的 ppc_…）建立退款，可部分退 */
export async function refundPaypal(o: { paymentRef: string; amount: number; currency: string; orderNo: string }): Promise<RefundResult> {
  try {
    const capture = o.paymentRef.replace(/^ppc_/, "");
    const r = await paypalApi<{ id: string; status: string }>("POST", `/v2/payments/captures/${encodeURIComponent(capture)}/refund`,
      { amount: { value: paypalValue(o.amount, o.currency), currency_code: o.currency.toUpperCase() }, note_to_payer: `Refund for order ${o.orderNo}`.slice(0, 255) },
      `refund-${o.orderNo}-${paypalValue(o.amount, o.currency)}-${Math.floor(Date.now() / 60000)}`);
    return r.status === "FAILED" || r.status === "CANCELLED" ? { ok: false, error: `PayPal 退款 ${r.status}` } : { ok: true, ref: `PayPal ${r.id}（${r.status}）` };
  } catch (e) {
    return { ok: false, error: `PayPal 退款失敗：${(e as Error).message}` };
  }
}
