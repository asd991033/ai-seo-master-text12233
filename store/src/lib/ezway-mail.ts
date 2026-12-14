import { localize, marketOf } from "@/config/markets";

/**
 * EZ WAY（易利委）報關申報的信件內容。
 * 寄台灣的包裹由 HiCustom 從中國出貨（跨境），進台灣報關時收件人要在「EZ WAY 易利委」App 按「申報相符」，
 * 沒有申報的包裹會被海關退回。
 */

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

type Order = {
  orderNo: string; accessKey: string | null; market: string; country: string; contactName: string; contactPhone: string; contactEmail: string;
  supplierOrderId: string | null; trackingNo: string | null; trackingCarrier: string | null;
};

/** 需要 EZ WAY 申報的訂單：寄台灣、由供應商從海外出貨 */
export const needsEzway = (o: { country: string; supplierOrderId: string | null }) => o.country === "TW" && !!o.supplierOrderId;

/** 核對提醒：EZ WAY 通知的寄件人、提單號碼不一定是本店的名稱與物流單號，避免客人以為是詐騙不敢按 */
export const EZWAY_NOTE = "EZ WAY 通知是由報關的物流公司送出：寄件人可能顯示物流公司或海外工廠的名稱（不會是 Kindmark），提單號碼也可能和物流單號不同。只要品名、數量和你訂的商品相符，就可以放心按「申報相符」。";

/** 申報步驟（信件與訂單頁共用） */
export const EZWAY_STEPS = [
  "在 App Store 或 Google Play 搜尋並下載「EZ WAY 易利委」。",
  "用這張訂單的收件人手機號碼註冊，並完成實名認證（姓名需和收件人相同）。",
  "包裹到台灣報關時，App 會跳出通知，核對品名與數量後按「申報相符」。",
  "完成後回到訂單頁按「我已完成 EZ WAY 申報」，讓我們知道。",
];

export const orderLink = (o: Pick<Order, "orderNo" | "accessKey" | "market">, origin: string) =>
  `${origin}${localize(`/orders/${o.orderNo}`, marketOf(o.market))}${o.accessKey ? `?key=${o.accessKey}` : ""}`;

/** 給客人的教學信（notice：出貨時；remind：24 小時後還沒確認） */
export function ezwayMail(o: Order, origin: string, brand: string, kind: "notice" | "remind") {
  const url = `${orderLink(o, origin)}#ezway`;
  const name = o.contactName.trim().slice(0, 40);
  const subject = kind === "notice"
    ? `【請完成 EZ WAY 申報】你的訂單已出貨｜${brand} ${o.orderNo}`
    : `【提醒】請完成 EZ WAY 報關申報，以免包裹被退回｜${brand} ${o.orderNo}`;
  const lead = kind === "notice"
    ? "你的訂單已從工廠出貨，會以跨境包裹寄到台灣。依海關規定，包裹報關時需要收件人在「EZ WAY 易利委」App 完成申報，沒有申報的包裹會被海關退回。"
    : "我們還沒收到你完成 EZ WAY 申報的確認。包裹報關時若沒有在 App 按「申報相符」，會被海關退回，請盡快完成。";
  const phone = o.contactPhone.trim();
  const facts: [string, string][] = [["訂單編號", o.orderNo], ["收件人", name], ...(phone ? [["收件人手機", phone] as [string, string]] : []), ...(o.trackingNo ? [["物流單號", o.trackingNo] as [string, string]] : [])];
  const html = `<!doctype html><html lang="zh-Hant-TW"><body style="margin:0;background:#f6f4ef;font-family:-apple-system,BlinkMacSystemFont,'PingFang TC','Noto Sans TC','Microsoft JhengHei',sans-serif;color:#1f1e1b">
<div style="max-width:560px;margin:0 auto;padding:28px 16px">
<div style="font-size:22px;font-weight:800;letter-spacing:-.03em;text-transform:uppercase">${esc(brand)}</div>
<div style="background:#fff;border-radius:14px;padding:24px;margin-top:16px">
<p style="margin:0 0 12px;font-size:15px">${esc(name)} 你好，</p>
<p style="margin:0 0 16px;font-size:15px;line-height:1.8">${esc(lead)}</p>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="font-size:14px;border-top:1px solid #eee;margin-bottom:18px">
${facts.map(([k, v]) => `<tr><td style="padding:8px 12px 8px 0;color:#777;white-space:nowrap">${k}</td><td style="padding:8px 0;font-weight:600;word-break:break-all">${esc(v)}</td></tr>`).join("")}</table>
<p style="margin:0 0 8px;font-size:15px;font-weight:700">申報步驟</p>
<ol style="margin:0 0 18px;padding-left:20px;font-size:14px;line-height:1.8">${EZWAY_STEPS.map((s) => `<li style="margin-bottom:6px">${esc(s)}</li>`).join("")}</ol>
<p style="margin:0 0 10px;font-size:13px;color:#777;line-height:1.7">${esc(EZWAY_NOTE)}</p>
<p style="margin:0 0 18px;font-size:13px;color:#777;line-height:1.7">已經註冊過 EZ WAY 的話，只要在收到通知後按「申報相符」即可。註冊的手機號碼和姓名需和收件資料一致，才收得到通知。</p>
<p style="margin:0 0 8px;text-align:center"><a href="${esc(url)}" style="display:inline-block;background:#111111;color:#fff;text-decoration:none;font-weight:700;font-size:15px;padding:13px 30px;border-radius:999px">完成後按這裡回報</a></p>
<p style="margin:14px 0 0;font-size:13px;color:#777;line-height:1.6;text-align:center">有任何問題，直接回覆這封信就可以。</p>
</div></div></body></html>`;
  const text = [`${name} 你好，`, "", lead, "", ...facts.map(([k, v]) => `${k}：${v}`), "", "申報步驟：", ...EZWAY_STEPS.map((s, i) => `${i + 1}. ${s}`), "", EZWAY_NOTE, "", "已經註冊過 EZ WAY 的話，只要在收到通知後按「申報相符」即可。註冊的手機號碼和姓名需和收件資料一致，才收得到通知。", "", `完成後到訂單頁回報：${url}`, "", "有任何問題，直接回覆這封信就可以。"].join("\n");
  return { subject, html, text, url };
}

/** 通知店家：出貨 48 小時客人仍沒確認申報的訂單，請盡快聯絡 */
export function ezwayAlertMail(list: (Order & { id: number; ezwayMailAt: number | null })[], origin: string) {
  const rows = list.map((o) => ({ ...o, admin: `${origin}/admin/orders/${o.id}` }));
  const subject = `【EZ WAY 未申報】${rows.length} 張台灣訂單客人尚未確認申報，請盡快聯絡`;
  const line = (o: (typeof rows)[number]) => `${o.orderNo}｜${o.contactName}｜${o.contactPhone}｜${o.contactEmail}｜物流 ${o.trackingCarrier ?? ""} ${o.trackingNo ?? ""}`.trim();
  const text = ["以下訂單出貨已超過 48 小時，已寄教學信與提醒信，客人仍沒回報完成 EZ WAY 申報。包裹沒申報會被海關退回，請盡快聯絡客人。", "", ...rows.map((o) => `${line(o)}\n${o.admin}`), "", "聯絡完成後，可在後台訂單頁按「標記已完成申報」。"].join("\n");
  const html = `<p>以下訂單出貨已超過 48 小時，已寄教學信與提醒信，客人仍沒回報完成 EZ WAY 申報。<b>包裹沒申報會被海關退回，請盡快聯絡客人。</b></p>
<ul>${rows.map((o) => `<li style="margin-bottom:10px"><a href="${esc(o.admin)}"><b>${esc(o.orderNo)}</b></a>　${esc(o.contactName)}　${esc(o.contactPhone)}　${esc(o.contactEmail)}<br><span style="color:#777">物流：${esc(`${o.trackingCarrier ?? ""} ${o.trackingNo ?? ""}`.trim() || "—")}</span></li>`).join("")}</ul>
<p>聯絡完成後，可在後台訂單頁按「標記已完成申報」。</p>`;
  return { subject, html, text };
}
