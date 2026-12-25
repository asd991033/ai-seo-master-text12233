import Link from "@/components/Link";
import { notFound } from "next/navigation";
import { eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { t } from "@/i18n";
import { payOptions } from "@/lib/pay-options";
import { marketOf } from "@/config/markets";
import { initMarket } from "@/market/server";
import { getUser, requireUser } from "@/lib/auth";
import { keyQs, orderFor } from "@/lib/order-access";
import { checkOrderPayment } from "@/lib/stripe-sync";
import { checkPaypalPayment } from "@/lib/paypal-sync";
import { PurchaseEvent } from "@/components/PurchaseEvent";
import { PaidPoll } from "@/components/PaidPoll";
import { OrderDetail, StatusBadge } from "@/components/OrderDetail";
import { ReorderButton } from "@/components/ReorderButton";
import { EzwayCard } from "@/components/EzwayCard";
import { needsEzway } from "@/lib/ezway-mail";
import type { LineQuote } from "@/lib/pricing";
import { OrderReviews } from "@/components/Reviews";
import { orderReviewState } from "@/lib/reviews";
import { payInfoCopy, payInfoRows } from "@/lib/payinfo-mail";

export const dynamic = "force-dynamic";

/** 未付款訂單放回購物車用的品項（印刷位置取自下單時的報價快照） */
async function reorderItems(items: (typeof schema.orderItems.$inferSelect)[]) {
  const ids = [...new Set(items.map((i) => i.productId))];
  const prods = ids.length ? await db.select({ id: schema.products.id, slug: schema.products.slug, active: schema.products.active }).from(schema.products).where(inArray(schema.products.id, ids)) : [];
  const out = [];
  for (const it of items) {
    const p = prods.find((x) => x.id === it.productId);
    const q = (it.breakdown as { quote?: LineQuote } | null)?.quote;
    if (!p?.active || !q) return null;
    out.push({
      productId: p.id, slug: p.slug, sku: it.sku, name: it.name, image: it.previewUrl, colorName: it.colorName, sizeName: it.sizeName, qty: it.qty,
      prints: (q.prints ?? []).map(({ positionCode, areaCode, methodCode, colors }) => ({ positionCode, areaCode, methodCode, colors })),
      ...(it.designId ? { designId: it.designId, previewUrl: it.previewUrl ?? undefined } : {}),
      ...(it.artworkUrl ? { artworkUrl: it.artworkUrl } : {}),
    });
  }
  return out;
}

export default async function OrderPage({ params, searchParams }: { params: Promise<{ orderNo: string }>; searchParams: Promise<{ new?: string; paid?: string; key?: string; review?: string; payerr?: string }> }) {
  await initMarket();
  const { orderNo } = await params;
  const sp = await searchParams;
  // 訂單本人（已登入）或帶著訂單專屬連結的訪客才能看
  const found = await orderFor(orderNo, sp.key);
  if (!found) { await requireUser(`/orders/${orderNo}`); notFound(); }
  // 客戶剛從 Stripe 付款頁回來：直接向 Stripe 查證，不必等通知送到
  const order = sp.paid === "1" && !found.paid && (await (found.paymentRef?.startsWith("pp_") ? checkPaypalPayment(found) : checkOrderPayment(found))) ? (await orderFor(orderNo, sp.key)) ?? found : found;
  const guest = !(await getUser()), k = keyQs(order, "&");
  const items = await db.select().from(schema.orderItems).where(eq(schema.orderItems.orderId, order.id));
  const reviewItems = await orderReviewState(order, items);
  const market = await initMarket();
  const again = !order.paid && order.market === market.code && !(order.refundedAmount ?? 0) ? await reorderItems(items) : null;
  const isNew = sp.new === "1", paidBack = sp.paid === "1";
  const { main, card, paypal } = payOptions(marketOf(order.market).payment, order.currency), canPay = !!main || card || paypal;
  return (
    <div className="container-x py-10">
      {isNew && <p className="mb-6 rounded-2xl bg-forest px-5 py-4 text-white">{t.order.thanks}</p>}
      <div className="mb-8 flex flex-wrap items-center gap-4">
        <h1 className="text-2xl font-bold">{t.order.no} {order.orderNo}</h1>
        <StatusBadge status={order.status} />
        {!guest && <Link href="/account" className="ml-auto text-sm text-forest hover:underline">{t.order.myOrders} →</Link>}
      </div>
      {guest && <p className="mb-6 rounded-2xl border border-line bg-sand px-5 py-4 text-sm" data-testid="guest-note">{t.order.guestNote}</p>}
      {paidBack && <p className="mb-6 rounded-2xl bg-forest px-5 py-4 text-white" data-testid="pay-result">{order.paid ? t.order.paidOk : t.order.paidPending}</p>}
      {paidBack && !order.paid && !order.payInfo && order.status === "pending_payment" && <PaidPoll />}
      {sp.payerr === "1" && !order.paid && <p className="mb-6 rounded-2xl border border-gold bg-gold/10 px-5 py-4 text-sm" role="alert" data-testid="pay-error">{t.checkout.onlineOff}</p>}
      {!order.paid && order.payInfo && (() => {
        // 客人選了 ATM 轉帳／超商代碼：顯示綠界給的繳費資訊
        const loc = marketOf(order.market).locale, c = payInfoCopy(loc);
        return (
          <div className="card mb-8 border-gold bg-gold/5 p-5" data-testid="pay-info">
            <div className="mb-3 font-bold">{c.title[order.payInfo.kind]}</div>
            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
              {payInfoRows(order.payInfo, order.total, order.currency, loc).map(([k, v]) => <div key={k} className="contents"><dt className="text-mute">{k}</dt><dd className="font-bold tracking-wide">{v}</dd></div>)}
            </dl>
            <p className="mt-3 text-xs leading-relaxed text-mute">{c.note[order.payInfo.kind]}</p>
          </div>
        );
      })()}
      {!order.paid && order.status === "pending_payment" && canPay && (
        <div className="card mb-8 flex flex-wrap items-center justify-between gap-4 border-gold bg-gold/5 p-5" data-testid="pay-now">
          <div><div className="font-bold">{t.order.payOnline}</div><p className="mt-1 text-xs text-mute">{main ? t.checkout.onlineHint : card ? "前往 Stripe 安全付款頁刷卡；付款完成後進入審稿與生產。" : t.checkout.paypalHint}{card && main && <span className="mt-1 block">付款頁如果顯示錯誤，請回到這裡改用其他付款方式。</span>}</p></div>
          <div className="flex flex-wrap gap-3">
            {main && <a href={`/api/${main}/pay?orderNo=${order.orderNo}${k}`} className="btn-primary px-6 py-3" data-testid="pay-main">{paypal || card ? t.checkout.online : t.order.payNow}</a>}
            {card && <a href={`/api/stripe/pay?orderNo=${order.orderNo}${k}`} className="btn-outline px-6 py-3" data-testid="pay-card">信用卡付款（Stripe）</a>}
            {paypal && <a href={`/api/paypal/pay?orderNo=${order.orderNo}${k}`} className="rounded-full bg-[#ffc439] px-6 py-3 font-bold text-[#003087] hover:brightness-95" data-testid="pay-paypal">{t.checkout.paypal}</a>}
          </div>
        </div>
      )}
      {!order.paid && order.status === "pending_payment" && !canPay && (
        <p className="card mb-8 border-gold bg-gold/5 p-5 text-sm">{t.checkout.onlineOff}</p>
      )}
      {order.paid && (
        <PurchaseEvent orderNo={order.orderNo} accessKey={order.accessKey} tracked={!!order.trackedAt}
          userData={{
            email: order.contactEmail.trim().toLowerCase(), phone_number: /^\+\d/.test(order.contactPhone) ? order.contactPhone.replace(/[^+\d]/g, "") : undefined,
            address: { first_name: order.contactName, street: order.address, city: order.city ?? undefined, region: order.region ?? undefined, postal_code: order.postcode ?? undefined, country: order.country },
          }}
          value={order.total} shipping={order.shippingFee} currency={order.currency}
          adsSendTo={process.env.GADS_ID && process.env.GADS_PURCHASE_LABEL ? `${process.env.GADS_ID}/${process.env.GADS_PURCHASE_LABEL}` : null}
          items={items.map((i) => ({ item_id: i.sku, item_name: i.name, quantity: i.qty, price: i.unitPrice }))} />
      )}
      {order.paid && needsEzway(order) && ["in_production", "shipped"].includes(order.status) && (
        <EzwayCard orderNo={order.orderNo} accessKey={sp.key && order.accessKey ? order.accessKey : null} shipped={order.status === "shipped"} done={!!order.ezwayDoneAt} />
      )}
      {again && <ReorderButton items={again} label={t.order.reorder} note={t.order.reorderNote} />}
      <OrderDetail order={order} items={items} />
      <OrderReviews orderNo={order.orderNo} accessKey={sp.key && order.accessKey ? order.accessKey : null} defaultName={order.contactName} flag={sp.review} items={reviewItems} />
    </div>
  );
}
