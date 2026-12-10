import Link from "@/components/Link";
import { initMarket } from "@/market/server";
import type { Metadata } from "next";
import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { t } from "@/i18n";
import { fmtDate, fmtMoney } from "@/lib/format";
import { requireUser } from "@/lib/auth";
import { isPlaceholderEmail } from "@/lib/oauth";
import { findHint } from "@/lib/find-hint";
import { logoutAction } from "@/app/actions";
import { StatusBadge } from "@/components/OrderDetail";
import { guestOrderCount } from "@/lib/account-tokens";
import { SendLinkForm } from "@/components/AccountForms";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  await initMarket();
  return { title: t.nav.account, robots: { index: false, follow: true } };
}

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ reset?: string; linked?: string }> }) {
  const mk = await initMarket();
  const user = await requireUser();
  const sp = await searchParams, linked = Number(sp.linked) || 0;
  // 之前沒登入、用這個 Email 下的訂單（要確認 Email 後才加入帳號）
  const waiting = isPlaceholderEmail(user.email) ? 0 : await guestOrderCount(user.email);
  const h = findHint(mk.locale);
  const orders = await db.select().from(schema.orders).where(eq(schema.orders.userId, user.id)).orderBy(desc(schema.orders.id));
  return (
    <div className="container-x py-10">
      <div className="flex flex-wrap items-center gap-4">
        <h1 className="text-3xl font-bold">{t.auth.hello(user.name)}</h1>
        <form action={logoutAction} className="ml-auto"><button className="btn-ghost">{t.nav.logout}</button></form>
      </div>
      <p className="mt-2 text-sm text-mute">{isPlaceholderEmail(user.email) ? "" : user.email}{user.company && `・${user.company}`}</p>
      {sp.reset === "1" && <p className="mt-6 rounded-2xl bg-forest px-5 py-4 text-white" data-testid="reset-done">{t.auth.resetDone}</p>}
      {linked > 0 && <p className="mt-6 rounded-2xl bg-forest px-5 py-4 text-white" data-testid="linked-done">{t.auth.linked(linked)}</p>}
      {sp.linked === "bad" && <p className="mt-6 rounded-2xl bg-danger/10 px-5 py-4 text-sm text-danger">{t.auth.badToken}</p>}
      {waiting > 0 && <SendLinkForm count={waiting} />}
      <h2 className="mt-10 mb-4 text-xl font-bold">{t.order.myOrders}</h2>
      {orders.length ? (
        <div className="card divide-y divide-line">
          {orders.map((o) => (
            <Link key={o.id} href={`/orders/${o.orderNo}`} className="flex flex-wrap items-center gap-4 p-4 text-sm hover:bg-sand/60">
              <span className="font-medium">{o.orderNo}</span>
              <span className="text-mute">{fmtDate(o.createdAt)}</span>
              <StatusBadge status={o.status} />
              <span className="ml-auto font-bold tabular-nums">{fmtMoney(o.total, o.currency)}</span>
              <span className="text-forest">{t.order.view} →</span>
            </Link>
          ))}
        </div>
      ) : (
        <p className="text-mute">{t.order.none} <Link href="/products" className="text-forest hover:underline">{t.cart.goShop}</Link></p>
      )}
      <p className="mt-6 rounded-xl bg-sand px-4 py-3 text-sm" data-testid="find-hint">{h.q} {h.a}：<Link href="/orders/find" className="font-medium text-forest hover:underline">{h.link} →</Link></p>
    </div>
  );
}
