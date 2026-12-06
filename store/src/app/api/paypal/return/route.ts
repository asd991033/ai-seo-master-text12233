import { keyQs, orderFor } from "@/lib/order-access";
import { siteOrigin } from "@/lib/ecpay";
import { checkPaypalPayment } from "@/lib/paypal-sync";
import { localize, marketOf } from "@/config/markets";

export const dynamic = "force-dynamic";

/** 客戶在 PayPal 按下付款後回到這裡：向 PayPal 收款，再帶回訂單頁顯示結果 */
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams, orderNo = sp.get("orderNo") ?? "";
  const origin = siteOrigin(req);
  const order = await orderFor(orderNo, sp.get("key"));
  if (!order) return Response.redirect(`${origin}/login?next=${encodeURIComponent(`/orders/${orderNo}`)}`, 302);
  // PayPal 帶回來的 token 就是 PayPal 訂單編號，要和這張訂單記錄的一致
  const token = sp.get("token");
  if (token && order.paymentRef !== `pp_${token}` && !order.paid) return Response.redirect(`${origin}${localize(`/orders/${encodeURIComponent(orderNo)}`, marketOf(order.market))}${keyQs(order)}`, 302);
  await checkPaypalPayment(order);
  return Response.redirect(`${origin}${localize(`/orders/${encodeURIComponent(orderNo)}`, marketOf(order.market))}?paid=1${keyQs(order, "&")}`, 302);
}
