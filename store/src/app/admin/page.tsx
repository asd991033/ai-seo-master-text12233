import Link from "@/components/Link";
import { and, desc, eq, isNull, ne, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { fmtDate, fmtMoney } from "@/lib/format";
import { OrderTable } from "@/components/admin/OrderTable";
import { revenueSeries, toTwd, type Period } from "@/lib/revenue";

const { orders } = schema;
/** 已付款：收到款而且沒取消的訂單。未付款：還在等付款的訂單（不算進營收） */
const PAID = and(eq(orders.paid, true), ne(orders.status, "cancelled"));
const UNPAID = and(eq(orders.paid, false), eq(orders.status, "pending_payment"));
/** 已付款、還沒送到 HiCustom 的訂單（不含測試單） */
const UNSENT = and(eq(orders.paid, true), eq(orders.isTest, false), ne(orders.status, "cancelled"), isNull(orders.supplierOrderId));
const PERIODS: [Period, string, number][] = [["day", "每日", 30], ["week", "每週", 12], ["month", "每月", 12]];
const twd = (n: number) => fmtMoney(Math.round(n), "TWD");

export default async function AdminHome({ searchParams }: { searchParams: Promise<{ rev?: string }> }) {
  const sp = await searchParams;
  const [period, periodName, periodCount] = PERIODS.find(([p]) => p === sp.rev) ?? PERIODS[0];
  const [byCurrency, [stats], [prod], paid, unpaid, revRows, unsentList] = await Promise.all([
    // 各幣別分開統計，不同幣別的金額不能直接相加
    db.select({
      currency: orders.currency,
      paidTotal: sql<number>`coalesce(sum(case when paid = 1 and status != 'cancelled' then total end), 0)`,
      paidCount: sql<number>`coalesce(sum(case when paid = 1 and status != 'cancelled' then 1 end), 0)`,
      unpaidTotal: sql<number>`coalesce(sum(case when paid = 0 and status = 'pending_payment' then total end), 0)`,
      unpaidCount: sql<number>`coalesce(sum(case when paid = 0 and status = 'pending_payment' then 1 end), 0)`,
    }).from(orders).groupBy(orders.currency),
    db.select({
      reviewing: sql<number>`coalesce(sum(case when status = 'reviewing' then 1 end), 0)`,
      producing: sql<number>`coalesce(sum(case when status = 'in_production' then 1 end), 0)`,
      shipped: sql<number>`coalesce(sum(case when status = 'shipped' then 1 end), 0)`,
    }).from(orders),
    db.select({ n: sql<number>`count(*)` }).from(schema.products).where(eq(schema.products.active, true)),
    db.select().from(orders).where(PAID).orderBy(desc(orders.id)).limit(8),
    db.select().from(orders).where(UNPAID).orderBy(desc(orders.id)).limit(8),
    // 營業額：已付款、沒取消、不是測試單，扣掉已退款的金額
    db.select({ total: orders.total, refundedAmount: orders.refundedAmount, currency: orders.currency, paidAt: orders.paidAt, createdAt: orders.createdAt })
      .from(orders).where(and(PAID, eq(orders.isTest, false))),
    db.select({ id: orders.id, orderNo: orders.orderNo, total: orders.total, currency: orders.currency, paidAt: orders.paidAt, createdAt: orders.createdAt, supplierNote: orders.supplierNote })
      .from(orders).where(UNSENT).orderBy(desc(orders.id)).limit(20),
  ]);
  const nowSec = Math.floor(Date.now() / 1000);
  const series = revenueSeries(revRows, period, nowSec, periodCount);
  const [today] = revenueSeries(revRows, "day", nowSec, 1), [week] = revenueSeries(revRows, "week", nowSec, 1), [month] = revenueSeries(revRows, "month", nowSec, 1);
  const maxTwd = Math.max(1, ...series.map((b) => b.twd));
  const periodTotal = series.reduce((a, b) => a + b.twd, 0), periodOrders = series.reduce((a, b) => a + b.orders, 0);
  const paidTwd = byCurrency.reduce((a, r) => a + (toTwd(r.paidTotal, r.currency) ?? 0), 0);
  const rows = [...byCurrency].sort((a, b) => (a.currency === "TWD" ? -1 : b.currency === "TWD" ? 1 : a.currency.localeCompare(b.currency)));
  const paidCount = rows.reduce((a, r) => a + r.paidCount, 0), unpaidCount = rows.reduce((a, r) => a + r.unpaidCount, 0);
  const todo: [string, number, string][] = [
    ["待審稿", stats.reviewing, "/admin/orders?status=reviewing"], ["已付款未送供應商", unsentList.length, "/admin/orders?unsent=1"],
    ["生產中", stats.producing, "/admin/orders?status=in_production"], ["已出貨", stats.shipped, "/admin/orders?status=shipped"],
  ];
  return (
    <>
      {unsentList.length > 0 && (
        <section className="card mb-4 border-danger/50 bg-danger/5 p-4 text-sm" data-testid="unsent-box">
          <div className="flex items-baseline justify-between">
            <h2 className="font-bold text-danger">已付款、還沒送到 HiCustom：{unsentList.length} 張</h2>
            <Link href="/admin/orders?unsent=1" className="text-xs text-danger hover:underline">看全部 →</Link>
          </div>
          <ul className="mt-2 space-y-1.5">
            {unsentList.map((o) => (
              <li key={o.id} className="flex flex-wrap gap-x-3">
                <Link href={`/admin/orders/${o.id}`} className="font-medium underline underline-offset-4">{o.orderNo}</Link>
                <span className="text-mute">{fmtDate(o.paidAt ?? o.createdAt)}・{fmtMoney(o.total, o.currency)}</span>
                <span className={o.supplierNote ? "text-danger" : "text-mute"}>{o.supplierNote || "等待自動送單（每 30 分鐘一輪）"}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card mb-4 p-5" data-testid="revenue-box">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-bold">營業額<span className="ml-1 text-xs font-normal text-mute">（換算台幣，依付款時間・台灣時間）</span></h2>
          <div className="flex gap-1" role="tablist">
            {PERIODS.map(([p, name]) => (
              <Link key={p} href={`/admin?rev=${p}`} role="tab" aria-selected={p === period} className={p === period ? "chip-on" : "chip"}>{name}</Link>
            ))}
          </div>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2 sm:gap-3">
          {([["今天", today], ["本週", week], ["本月", month]] as const).map(([name, b]) => (
            <div key={name} className="min-w-0 rounded-xl bg-sand/60 p-2 sm:p-3">
              <div className="text-xs text-mute">{name}</div>
              <div className="serif mt-1 text-sm font-bold tracking-tight sm:text-xl">{twd(b.twd)}</div>
              <div className="text-xs text-mute">{b.orders} 張</div>
            </div>
          ))}
        </div>
        {/* 長條圖：每根是一個區間的營業額；滑過可看金額與張數，下方表格是同樣的數字 */}
        <div className="mt-5 flex h-40 items-end gap-[2px] border-b border-line" aria-hidden="true">
          {series.map((b) => (
            <div key={b.key} className="group relative flex h-full flex-1 items-end" title={`${b.label}：${twd(b.twd)}・${b.orders} 張`}>
              <div className="w-full rounded-t-[4px] bg-ink/80 group-hover:bg-ink" style={{ height: `${b.twd > 0 ? Math.max(2, (b.twd / maxTwd) * 100) : 0}%` }} />
            </div>
          ))}
        </div>
        <div className="mt-1 flex justify-between text-[11px] text-mute" aria-hidden="true">
          <span>{series[0]?.label}</span><span>{series[series.length - 1]?.label}</span>
        </div>
        <p className="mt-3 text-sm">最近 {periodCount} {period === "day" ? "天" : period === "week" ? "週" : "個月"}合計 <b>{twd(periodTotal)}</b>・{periodOrders} 張</p>
        <details className="mt-2 text-sm">
          <summary className="cursor-pointer text-xs text-mute">{periodName}明細表</summary>
          <table className="mt-2 w-full text-left text-xs" data-testid="revenue-table">
            <thead><tr className="text-mute"><th className="py-1 font-normal">{period === "day" ? "日期" : period === "week" ? "週（週一～週日）" : "月份"}</th><th className="py-1 text-right font-normal">營業額（台幣）</th><th className="py-1 text-right font-normal">訂單</th></tr></thead>
            <tbody>
              {[...series].reverse().map((b) => (
                <tr key={b.key} className="border-t border-line"><td className="py-1">{b.label}</td><td className="py-1 text-right tabular-nums">{twd(b.twd)}</td><td className="py-1 text-right tabular-nums">{b.orders}</td></tr>
              ))}
            </tbody>
          </table>
        </details>
        <p className="mt-3 text-xs text-mute">外幣訂單用網站各國站設定的匯率換算成台幣（約略值），已扣除退款；不含取消與測試單。</p>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card border-forest/40 p-5" data-testid="paid-box">
          <div className="flex items-baseline justify-between">
            <h2 className="font-bold">已付款營收</h2>
            <Link href="/admin/orders?pay=paid" className="text-xs text-forest hover:underline">{paidCount} 張訂單 →</Link>
          </div>
          <div className="mt-3 space-y-1.5">
            {rows.filter((r) => r.paidCount > 0).map((r) => (
              <div key={r.currency} className="flex items-baseline justify-between">
                <span className="serif text-2xl font-bold text-forest">{fmtMoney(r.paidTotal, r.currency)}</span>
                <span className="text-xs text-mute">{r.currency}・{r.paidCount} 張</span>
              </div>
            ))}
            {paidCount === 0 && <div className="serif text-2xl font-bold text-forest">{fmtMoney(0, "TWD")}</div>}
          </div>
          {rows.filter((r) => r.paidCount > 0).length > 1 && <div className="mt-2 border-t border-line pt-2 text-sm">合計約 <b>{twd(paidTwd)}</b><span className="text-xs text-mute">（換算台幣）</span></div>}
          <p className="mt-3 text-xs text-mute">只計算已收到款項、且沒有取消的訂單。</p>
        </section>
        <section className="card border-gold/50 bg-gold/5 p-5" data-testid="unpaid-box">
          <div className="flex items-baseline justify-between">
            <h2 className="font-bold">未付款（不計入營收）</h2>
            <Link href="/admin/orders?pay=unpaid" className="text-xs text-gold hover:underline">{unpaidCount} 張訂單 →</Link>
          </div>
          <div className="mt-3 space-y-1.5">
            {rows.filter((r) => r.unpaidCount > 0).map((r) => (
              <div key={r.currency} className="flex items-baseline justify-between">
                <span className="serif text-2xl font-bold text-gold">{fmtMoney(r.unpaidTotal, r.currency)}</span>
                <span className="text-xs text-mute">{r.currency}・{r.unpaidCount} 張</span>
              </div>
            ))}
            {unpaidCount === 0 && <div className="text-sm text-mute">目前沒有等待付款的訂單。</div>}
          </div>
          <p className="mt-3 text-xs text-mute">客戶已下單但還沒付款，可能不會完成。</p>
        </section>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-4 md:grid-cols-5">
        {todo.map(([k, v, href]) => (
          <Link key={k} href={href} className="card p-4 hover:border-ink"><div className="text-xs text-mute">{k}</div><div className={`serif mt-1 text-2xl font-bold ${k === "已付款未送供應商" && v > 0 ? "text-danger" : "text-ink"}`}>{v}</div></Link>
        ))}
        <Link href="/admin/products" className="card p-4 hover:border-ink"><div className="text-xs text-mute">上架產品</div><div className="serif mt-1 text-2xl font-bold">{prod.n}</div></Link>
      </div>

      <div className="mt-10 mb-4 flex items-baseline justify-between">
        <h2 className="text-lg font-bold">最新已付款訂單</h2>
        <Link href="/admin/orders?pay=paid" className="text-xs font-medium underline underline-offset-4">看全部</Link>
      </div>
      <OrderTable orders={paid} empty="還沒有已付款的訂單。" />

      <div className="mt-10 mb-4 flex items-baseline justify-between">
        <h2 className="text-lg font-bold text-mute">未付款訂單</h2>
        <Link href="/admin/orders?pay=unpaid" className="text-xs font-medium underline underline-offset-4">看全部</Link>
      </div>
      <OrderTable orders={unpaid} empty="目前沒有等待付款的訂單。" />
    </>
  );
}
