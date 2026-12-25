import { ecpayEnabled } from "./ecpay";
import { paypalEnabled } from "./paypal";
import { stripeEnabled } from "./stripe";

/**
 * 這個市場、這個幣別現在有哪些付款方式。
 *  - main：預設的金流（台灣是綠界，其他是 Stripe）
 *  - card：台灣另外提供 Stripe 刷卡，綠界收款額度用完或刷不過時客人還有別條路
 */
export type PayOptions = { main: "ecpay" | "stripe" | null; card: boolean; paypal: boolean };
export function payOptions(payment: "ecpay" | "stripe", currency: string): PayOptions {
  const stripe = stripeEnabled();
  return payment === "ecpay"
    ? { main: ecpayEnabled() ? "ecpay" : null, card: stripe, paypal: paypalEnabled(currency) }
    : { main: stripe ? "stripe" : null, card: false, paypal: paypalEnabled(currency) };
}
