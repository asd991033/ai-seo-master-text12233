import { notFound } from "next/navigation";
import { fmtDate } from "@/lib/format";
import { trackable } from "@/lib/attribution";
import { and, eq, inArray, isNull, ne, or } from "drizzle-orm";
import { db, schema } from "@/db";
import { t } from "@/i18n";
import { OrderDetail, StatusBadge } from "@/components/OrderDetail";
import { attachDesign, deleteOrder, markEzway, refundOrder, updateOrder } from "../../actions";
import { needsEzway } from "@/lib/ezway-mail";
import { refundChannel } from "@/lib/refund";
import { mergeToSupplier, sendToSupplier, syncSupplier } from "../../supplier-actions";
import { HC_STATUS, hicustomEnabled } from "@/lib/hicustom";

export default async function AdminOrder({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ refund?: string; merge?: string }> }) {
  const { refund: refundMsg, merge: mergeMsg } = await searchParams;
  const id = Number((await params).id);
  const [order] = Number.isInteger(id) ? await db.select().from(schema.orders).where(eq(schema.orders.id, id)) : [];
  if (!order) notFound();
  const items = await db.select().from(schema.orderItems).where(eq(schema.orderItems.orderId, order.id));
  // 同一位客人（同 Email）其他已付款、還沒送 HiCustom 的訂單：同地址可以合併成一張供應商訂單，只付一次運費
  // 還沒送出，或在 HiCustom 是錯誤單（未付款、不會生產）的都可以合併
  const mergeable = order.paid && order.status !== "cancelled" && (!order.supplierOrderId || order.supplierStatus === -1);
  const siblings = mergeable
    ? await db.select({ orderNo: schema.orders.orderNo, address: schema.orders.address, postcode: schema.orders.postcode }).from(schema.orders)
      .where(and(eq(schema.orders.contactEmail, order.contactEmail), eq(schema.orders.paid, true), or(isNull(schema.orders.supplierOrderId), eq(schema.orders.supplierStatus, -1)), ne(schema.orders.status, "cancelled"), ne(schema.orders.id, order.id)))
    : [];
  const designIds = items.map((i) => i.designId).filter((x): x is string => !!x);
  const designs = designIds.length ? await db.select().from(schema.designs).where(inArray(schema.designs.id, designIds)) : [];
  const link = "rounded-full border border-line bg-white px-3 py-1 hover:border-ink";
  return (
    <>
      <div className="mb-6 flex flex-wrap items-center gap-4">
        <h1 className="text-2xl font-bold">訂單 {order.orderNo}</h1>
        <StatusBadge status={order.status} />
      </div>
      <form action={updateOrder} className="card mb-8 flex flex-wrap items-end gap-4 p-4 text-sm">
        <input type="hidden" name="id" value={order.id} />
        <label><span className="label">狀態</span>
          <select name="status" defaultValue={order.status} className="input w-auto">
            {Object.entries(t.order.statuses).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label><span className="label">物流單號</span><input name="trackingNo" defaultValue={order.trackingNo ?? ""} className="input" /></label>
        <label className="flex items-center gap-2 pb-2"><input type="checkbox" name="paid" defaultChecked={order.paid} className="accent-[var(--color-forest)]" />已收款</label>
        <label className="flex items-center gap-2 pb-2" title="測試單不送 Meta／GA 轉換、不寄提醒信"><input type="checkbox" name="isTest" defaultChecked={order.isTest} />測試單</label>
        <button className="btn-primary">更新訂單</button>
      </form>
      {!order.paid && (
        <p className="mb-6 rounded-lg bg-sand px-3 py-2 text-xs text-mute" data-testid="remind-info">未付款提醒信：已寄 {order.remindCount} 封{order.remindAt ? `（上一封 ${fmtDate(order.remindAt)}）` : ""}{order.remindStopped && "・客戶已要求停止提醒"}{order.overdueAt && <span className="text-danger">・{fmtDate(order.overdueAt)} 起逾期未付，不再寄提醒</span>}</p>
      )}
      {order.paid && needsEzway(order) && (
        <div className={`mb-6 flex flex-wrap items-center gap-3 rounded-lg px-3 py-2 text-xs ${order.ezwayDoneAt ? "bg-forest/10" : order.ezwayAlertAt ? "bg-danger/10 text-danger" : "bg-sand text-mute"}`} data-testid="ezway-info">
          <span>
            <b>EZ WAY 申報：</b>
            {order.ezwayDoneAt ? `已完成（${fmtDate(order.ezwayDoneAt)}）`
              : order.ezwayMailAt ? <>未確認・教學信 {fmtDate(order.ezwayMailAt)}{order.ezwayRemindAt ? `・提醒信 ${fmtDate(order.ezwayRemindAt)}` : ""}{order.ezwayAlertAt ? `・${fmtDate(order.ezwayAlertAt)} 已通知店家，請聯絡客人 ${order.contactPhone}` : ""}</>
              : order.status === "shipped" ? "出貨後下一輪定時工作會寄教學信" : "出貨後會自動寄教學信給客人"}
          </span>
          <form action={markEzway} className="ml-auto">
            <input type="hidden" name="id" value={order.id} />
            <input type="hidden" name="done" value={order.ezwayDoneAt ? "0" : "1"} />
            <button className="rounded-full border border-line bg-white px-3 py-1 text-ink hover:border-ink">{order.ezwayDoneAt ? "取消標記" : "標記已完成申報"}</button>
          </form>
        </div>
      )}
      <div className="card mb-8 grid gap-x-6 gap-y-1.5 p-4 text-xs sm:grid-cols-2" data-testid="order-source">
        <div className="font-bold text-sm sm:col-span-2">來源</div>
        <div><span className="text-mute">utm_source / medium / campaign：</span>{[order.utmSource, order.utmMedium, order.utmCampaign].some(Boolean) ? [order.utmSource ?? "—", order.utmMedium ?? "—", order.utmCampaign ?? "—"].join(" / ") : "（無）"}</div>
        <div><span className="text-mute">utm_content / term：</span>{[order.utmContent ?? "—", order.utmTerm ?? "—"].join(" / ")}</div>
        <div className="break-all"><span className="text-mute">fbc：</span>{order.metaFbc ?? "（無）"}</div>
        <div className="break-all"><span className="text-mute">fbp：</span>{order.metaFbp ?? "（無）"}</div>
        <div className="break-all"><span className="text-mute">gclid / gbraid / wbraid：</span>{[order.gclid, order.gbraid, order.wbraid].some(Boolean) ? [order.gclid ?? "—", order.gbraid ?? "—", order.wbraid ?? "—"].join(" / ") : "（無）"}</div>
        <div className="break-all"><span className="text-mute">落地頁：</span>{order.landingPage ?? "（無）"}</div>
        <div className="break-all"><span className="text-mute">外部來源網址：</span>{order.referrer ?? "（無）"}</div>
        <div><span className="text-mute">第一次進站：</span>{order.firstSeenAt ? fmtDate(order.firstSeenAt) : "（無）"}<span className="text-mute">　下單網域：</span>{order.sourceHost ?? "（無）"}</div>
        <div><span className="text-mute">轉換送出：</span>{trackable(order) ? <>Meta {order.metaSentAt ? fmtDate(order.metaSentAt) : "未送"}・GA4 {order.trackedAt ? fmtDate(order.trackedAt) : "未送"}</> : "不送（測試單或測試網域的訂單）"}</div>
      </div>
      {hicustomEnabled() && (
        <div className="card mb-8 space-y-3 p-4 text-sm" data-testid="supplier-box">
          <div className="flex flex-wrap items-center gap-3">
            <div className="font-bold">供應商（HiCustom）</div>
            {order.supplierOrderId ? <span className="rounded-full bg-forest/10 px-3 py-1 text-xs">{HC_STATUS[order.supplierStatus ?? 0] ?? "已送出"}</span> : <span className="rounded-full bg-gold/15 px-3 py-1 text-xs text-gold">尚未送單</span>}
          </div>
          {order.supplierOrderId && <div className="text-xs text-mute">HiCustom 訂單編號：<span className="font-medium text-ink">{order.supplierOrderId}</span>{order.supplierCost && `　成本：${order.supplierCost}`}</div>}
          {order.supplierNote && <p className="rounded-lg bg-sand px-3 py-2 text-xs leading-relaxed">{order.supplierNote}</p>}
          {order.supplierNote?.includes("特货") && (
            <p className="rounded-lg bg-gold/10 px-3 py-2 text-xs leading-relaxed text-gold" data-testid="special-goods-hint">
              這張單的商品被 HiCustom 歸為「特貨」，目前的物流渠道不收。請到 HiCustom 後台的這張訂單把物流方式改成可寄特貨的渠道（通常名稱含「特貨／特惠」），存檔、付款後按「同步狀態與物流單號」。
              之後同一個國家的訂單要自動用這個渠道，可在 Railway 設定 HICUSTOM_LOGISTICS_{order.country}＝渠道名稱。
            </p>
          )}
          {siblings.length > 0 && (
              <form action={mergeToSupplier} className="rounded-lg border border-gold bg-gold/5 p-3 text-xs" data-testid="merge-supplier">
                <input type="hidden" name="id" value={order.id} />
                <input type="hidden" name="orderNos" value={[order.orderNo, ...siblings.map((x) => x.orderNo)].join(",")} />
                <p className="mb-2 leading-relaxed">這位客人還有 {siblings.length} 張已付款、還沒送出（或在 HiCustom 是錯誤單）的訂單：{siblings.map((x) => `${x.orderNo}（${x.postcode ?? ""} ${x.address}）`).join("、")}。地址相同的話可以合併成一張 HiCustom 訂單，只付一次運費（地址不同會被擋下）。之前的錯誤單合併後要到 HiCustom 後台刪除。</p>
                <div className="flex flex-wrap items-end gap-3">
                  <label><span className="label">物流方式名稱（特貨請填可寄特貨的渠道）</span><input name="logistics" className="input w-64" placeholder="留空用 HiCustom 預設" /></label>
                  <button className="btn-primary">合併這 {siblings.length + 1} 張送到 HiCustom</button>
                </div>
              </form>
            )}
          {order.supplierOrderId ? (
            <form action={syncSupplier} className="flex flex-wrap items-center gap-3">
              <input type="hidden" name="id" value={order.id} />
              <button className="btn-primary">同步狀態與物流單號</button>
              <a href="https://jit.hicustom.com/merchant" target="_blank" rel="noopener noreferrer" className="text-xs underline underline-offset-4">前往 HiCustom 後台付款</a>
            </form>
          ) : (
            <form action={sendToSupplier} className="flex flex-wrap items-end gap-3">
              <input type="hidden" name="id" value={order.id} />
              <label><span className="label">郵遞區號</span><input name="postcode" defaultValue={order.postcode ?? ""} inputMode="numeric" className="input w-28" placeholder="例 110" /></label>
              {order.country === "TW" && <label><span className="label">身分證字號／公司統編</span><input name="idNo" defaultValue={order.recipientIdNo ?? ""} maxLength={10} className="input w-36 uppercase" placeholder="例 A123456789" /></label>}
              <label><span className="label">物流方式名稱（選填）</span><input name="logistics" className="input w-44" placeholder={process.env.HICUSTOM_LOGISTICS ? `留空依序用：${process.env.HICUSTOM_LOGISTICS}` : "留空用 HiCustom 預設"} /></label>
              <button className="btn-primary">送到 HiCustom</button>
              <span className="text-xs text-mute">會上傳印刷檔、合成商品並建立訂單；建立後需到 HiCustom 後台付款才會生產。{!order.paid && "（這張訂單客戶尚未付款）"}</span>
            </form>
          )}
          {mergeMsg && <p className="rounded-lg bg-sand px-3 py-2 text-xs leading-relaxed" data-testid="merge-result">{mergeMsg}</p>}
        </div>
      )}
      <OrderDetail
        order={order}
        fullId
        items={items}
        extra={(it) => {
          const design = designs.find((d) => d.id === it.designId);
          if (!design && !it.artworkUrl) return (it.breakdown as { labels?: string[] } | null)?.labels?.length ? <p className="mt-3 text-xs text-gold">客戶尚未提供稿件</p> : null;
          return (
            <div className="mt-4 space-y-2 border-t border-line pt-3 text-xs">
              {it.artworkUrl && <a href={it.artworkUrl} download className={link}>下載客戶上傳稿件</a>}
              {/* 客戶沒有用線上排版：我們代為排版後，把設計編號貼在這裡，就能自動送單 */}
              {!order.supplierOrderId && (
                <form action={attachDesign} className="flex flex-wrap items-center gap-2" data-testid="attach-design">
                  <input type="hidden" name="itemId" value={it.id} />
                  <input name="designId" placeholder="貼上排版後的設計編號" className="input w-64 py-1.5 text-xs" required />
                  <button className="chip">{design ? "換成這個設計" : "套用這個設計"}</button>
                  <a href={`/products/${it.sku.toLowerCase()}`} target="_blank" className="text-mute underline underline-offset-4">開啟商品頁排版</a>
                </form>
              )}
              {design && Object.entries(design.data).map(([code, d]) => (
                <div key={code} className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{code}／{d.areaCode}</span>
                  {d.printUrl && <a href={d.printUrl} download className={link}>印刷檔 PNG</a>}
                  {d.svgUrl && <a href={d.svgUrl} download className={link}>向量 SVG</a>}
                  {d.mockupUrl && <a href={d.mockupUrl} target="_blank" className={link}>示意圖</a>}
                </div>
              ))}
            </div>
          );
        }}
      />
      {(order.paid || order.refundedAmount) && (() => {
        const ch = refundChannel(order), left = Math.round((order.total - (order.refundedAmount ?? 0)) * 100) / 100;
        return (
          <div className="card mt-10 space-y-3 p-4 text-sm" data-testid="refund-box">
            <div className="flex flex-wrap items-center gap-3">
              <div className="font-bold">退款</div>
              <span className="text-xs text-mute">付款方式：{order.paymentMethod}{order.paymentRef && `・交易編號 ${order.paymentRef}`}</span>
              {!!order.refundedAmount && <span className="rounded-full bg-danger/10 px-3 py-1 text-xs text-danger">已退 {order.refundedAmount} {order.currency}</span>}
            </div>
            {refundMsg === "ok" && <p className="rounded-lg bg-forest/10 px-3 py-2 text-xs text-forest">退款完成</p>}
            {refundMsg && refundMsg !== "ok" && <p className="rounded-lg bg-danger/10 px-3 py-2 text-xs text-danger">{refundMsg}</p>}
            {order.refundNote && <pre className="whitespace-pre-wrap rounded-lg bg-sand px-3 py-2 text-xs">{order.refundNote}</pre>}
            {left > 0 && (
              <form action={refundOrder} className="flex flex-wrap items-end gap-3">
                <input type="hidden" name="id" value={order.id} />
                <label><span className="label">退款金額（{order.currency}，最多 {left}）</span><input name="amount" type="number" step="0.01" min="0" max={left} defaultValue={left} className="input w-36" /></label>
                {ch === "ecpay" && !order.merchantTradeNo && <label><span className="label">綠界特店交易編號（綠界後台交易明細可查）</span><input name="merchantTradeNo" className="input w-56" placeholder={`${order.orderNo.replace(/[^0-9A-Za-z]/g, "").slice(0, 15)}…`} /></label>}
                <label><span className="label">輸入訂單編號 {order.orderNo} 確認</span><input name="confirm" className="input w-56" autoComplete="off" /></label>
                <label className="flex items-center gap-2 pb-2"><input type="checkbox" name="cancel" defaultChecked />同時取消訂單</label>
                {ch !== "manual" && <label className="flex items-center gap-2 pb-2" title="已在金流後台或用匯款退過，只記錄不再呼叫金流"><input type="checkbox" name="manual" />只記錄（已手動退）</label>}
                <button className="rounded-[12px] border border-danger px-4 py-2 text-danger hover:bg-danger hover:text-white">{ch === "manual" ? "記錄已退款" : ch === "stripe" ? "用 Stripe 退款" : ch === "paypal" ? "用 PayPal 退款" : "用綠界退刷"}</button>
              </form>
            )}
            <p className="text-xs text-mute">
              {ch === "stripe" && "會直接退回客人的信用卡，通常 5–10 個工作天入帳。"}
              {ch === "paypal" && "會直接退回客人的 PayPal 帳戶（或原付款卡），PayPal 會通知客人。"}
              {ch === "ecpay" && "綠界信用卡：已關帳的交易可退全額或部分；當天尚未關帳的交易只能全額退（會改為放棄授權）。"}
              {ch === "manual" && "這筆不是信用卡／Stripe 付款（例如 ATM、超商代碼），金流不能原路退回：請跟客人要帳戶自行匯款，再按「記錄已退款」。"}
              退款不會自動取消 HiCustom 的訂單，已送單的話請到 HiCustom 後台處理。
            </p>
          </div>
        );
      })()}
      <details className="mt-10 text-xs text-mute">
        <summary className="cursor-pointer">刪除這張訂單</summary>
        <form action={deleteOrder} className="mt-3 flex flex-wrap items-end gap-3">
          <input type="hidden" name="id" value={order.id} />
          <label><span className="label">輸入訂單編號 {order.orderNo} 以確認（刪除後無法復原）</span><input name="confirm" className="input w-56" autoComplete="off" /></label>
          <button className="rounded-[12px] border border-danger px-4 py-2 text-danger hover:bg-danger hover:text-white">永久刪除</button>
        </form>
      </details>
    </>
  );
}
