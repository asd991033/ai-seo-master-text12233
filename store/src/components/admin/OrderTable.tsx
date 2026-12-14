import Link from "@/components/Link";
import type { schema } from "@/db";
import { fmtDate, fmtMoney } from "@/lib/format";
import { StatusBadge } from "@/components/OrderDetail";
import { needsEzway } from "@/lib/ezway-mail";

export function OrderTable({ orders, empty = "目前沒有訂單。" }: { orders: (typeof schema.orders.$inferSelect)[]; empty?: string }) {
  if (!orders.length) return <p className="text-sm text-mute">{empty}</p>;
  return (
    <div className="card divide-y divide-line">
      {orders.map((o) => (
        <Link key={o.id} href={`/admin/orders/${o.id}`} className={`flex flex-wrap items-center gap-x-4 gap-y-1 p-4 text-sm hover:bg-sand/60 ${o.paid ? "" : "text-mute"}`}>
          <span className={`w-[52px] shrink-0 rounded-full px-2 py-0.5 text-center text-[11px] font-medium ${o.paid ? "bg-forest/10 text-forest" : "bg-gold/15 text-gold"}`}>{o.paid ? "已付款" : "未付款"}</span>
          <span className="font-medium text-ink">{o.orderNo}</span>
          <span className="text-mute">{fmtDate(o.createdAt)}</span>
          <span>{o.contactName}{o.company && `（${o.company}）`}</span>
          <StatusBadge status={o.status} />
          <span className="text-xs text-mute">{o.zoneName}</span>
          {o.isTest && <span className="rounded-full bg-ink/10 px-2 py-0.5 text-[11px]">測試單</span>}
          {o.paid && o.status === "shipped" && needsEzway(o) && !o.ezwayDoneAt && o.ezwayMailAt && (
            <span className={`rounded-full px-2 py-0.5 text-[11px] ${o.ezwayAlertAt ? "bg-danger/10 text-danger" : "bg-gold/15 text-gold"}`} data-testid="ezway-badge">{o.ezwayAlertAt ? "EZ WAY 未申報，請聯絡" : "EZ WAY 待申報"}</span>
          )}
          {!o.paid && o.overdueAt && <span className="rounded-full bg-danger/10 px-2 py-0.5 text-[11px] text-danger">逾期未付</span>}
          {!o.paid && <span className="text-[11px] text-mute" data-testid="remind-count">已寄提醒 {o.remindCount} 次{o.remindStopped ? "（客戶已停止）" : ""}</span>}
          {(o.utmSource || o.metaFbc || o.gclid) && <span className="text-[11px] text-mute">來源：{o.utmSource ? [o.utmSource, o.utmMedium].filter(Boolean).join(" / ") : o.metaFbc ? "Meta 廣告點擊" : "Google 廣告點擊"}</span>}
          <span className={`ml-auto tabular-nums ${o.paid ? "font-bold text-ink" : ""}`}>{fmtMoney(o.total, o.currency)}</span>
        </Link>
      ))}
    </div>
  );
}
