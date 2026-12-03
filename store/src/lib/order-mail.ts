import { localize, marketOf, moneyFmtOf } from "@/config/markets";

/**
 * 訂單相關通知信（純函式，可單獨測試）：
 *   paidMail：付款成功確認信，附上訂單專屬連結（訪客不用登入就能看進度）
 *   linksMail：客人用 Email 取回「這個信箱下過的所有訂單連結」
 * T：把英文文案翻成當地語言（法、西…站），中文與英文站傳原樣即可。
 */
const COPY = {
  zh: {
    paidSubject: (b: string, no: string) => `付款成功：${b} 訂單 ${no}`,
    hi: (n: string) => `${n} 你好，`,
    paidLead: "我們已收到你的款項，訂單進入審稿與製作。之後的進度、物流單號都可以從下方的連結查看，不需要登入。",
    order: "訂單編號", total: "金額", view: "查看訂單", keep: "請保留這封信，之後用這個連結就能查看訂單。",
    linksSubject: (b: string) => `你在 ${b} 的訂單連結`,
    linksLead: "以下是用這個 Email 下的訂單，點連結即可查看進度與物流，不需要登入：",
    linksNone: "我們沒有找到用這個 Email 下的訂單。若你下單時用的是其他信箱，請改用那個信箱再查一次，或直接回覆這封信，我們會幫你查。",
    status: "狀態", paid: "已付款", unpaid: "未付款", why: "你會收到這封信，是因為有人在本站用這個 Email 查詢訂單。如果不是你本人，可以忽略這封信。",
  },
  en: {
    paidSubject: (b: string, no: string) => `Payment received: ${b} order ${no}`,
    hi: (n: string) => `Hi ${n},`,
    paidLead: "We have received your payment and your order is now in artwork review and production. You can follow its progress and tracking number from the link below, no sign-in needed.",
    order: "Order number", total: "Total", view: "View order", keep: "Keep this email: the link lets you check your order any time.",
    linksSubject: (b: string) => `Your ${b} order links`,
    linksLead: "Here are the orders placed with this email address. Open a link to see progress and tracking, no sign-in needed:",
    linksNone: "We could not find any order placed with this email address. If you used a different email when ordering, please try that one, or simply reply to this email and we will look it up for you.",
    status: "Status", paid: "Paid", unpaid: "Not paid", why: "You received this email because someone looked up orders for this address on our site. If that was not you, you can ignore it.",
  },
};
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const id = (s: string) => s;
function copyFor(locale: string, T: (s: string) => string) {
  if (locale === "zh-TW") return COPY.zh;
  const e = COPY.en;
  return { ...e, paidLead: T(e.paidLead), order: T(e.order), total: T(e.total), view: T(e.view), keep: T(e.keep), linksLead: T(e.linksLead), linksNone: T(e.linksNone), status: T(e.status), paid: T(e.paid), unpaid: T(e.unpaid), why: T(e.why),
    hi: (n: string) => T(e.hi("{name}")).replace("{name}", n), paidSubject: (b: string, no: string) => T(e.paidSubject("{brand}", "{no}")).replace("{brand}", b).replace("{no}", no), linksSubject: (b: string) => T(e.linksSubject("{brand}")).replace("{brand}", b) };
}
const shell = (lang: string, brand: string, inner: string, foot = "") => `<!doctype html><html lang="${lang}"><body style="margin:0;background:#f6f4ef;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,'Noto Sans TC',sans-serif;color:#1f1e1b">
<div style="max-width:560px;margin:0 auto;padding:28px 16px">
<div style="font-size:22px;font-weight:800;letter-spacing:-.03em;text-transform:uppercase">${esc(brand)}</div>
<div style="background:#fff;border-radius:14px;padding:24px;margin-top:16px">${inner}</div>${foot}</div></body></html>`;
const btn = (url: string, label: string) => `<p style="margin:22px 0 8px;text-align:center"><a href="${esc(url)}" style="display:inline-block;background:#1f1e1b;color:#fff;text-decoration:none;font-weight:600;font-size:15px;padding:13px 34px;border-radius:999px">${esc(label)}</a></p>`;

type Order = { orderNo: string; accessKey: string | null; market: string; currency: string; contactName: string; total: number; paid: boolean; createdAt: number };
export const orderUrl = (o: Pick<Order, "orderNo" | "accessKey" | "market">, origin: string) => `${origin}${localize(`/orders/${o.orderNo}`, marketOf(o.market))}${o.accessKey ? `?key=${o.accessKey}` : ""}`;

export function paidMail(o: Order, origin: string, brand: string, T: (s: string) => string = id) {
  const m = marketOf(o.market), c = copyFor(m.locale, T), url = orderUrl(o, origin), money = moneyFmtOf(o.currency), name = o.contactName.trim().slice(0, 40);
  const html = shell(m.lang, brand, `<p style="margin:0 0 12px;font-size:15px">${esc(c.hi(name))}</p>
<p style="margin:0 0 16px;font-size:15px;line-height:1.7">${esc(c.paidLead)}</p>
<p style="margin:0;font-size:14px">${esc(c.order)}：<strong>${esc(o.orderNo)}</strong></p>
<p style="margin:4px 0 0;font-size:14px">${esc(c.total)}：<strong>${esc(money(o.total))}</strong></p>
${btn(url, c.view)}<p style="margin:12px 0 0;font-size:12px;color:#777;text-align:center">${esc(c.keep)}</p>`);
  const text = [c.hi(name), "", c.paidLead, "", `${c.order}: ${o.orderNo}`, `${c.total}: ${money(o.total)}`, "", `${c.view}: ${url}`, "", c.keep].join("\n");
  return { subject: c.paidSubject(brand, o.orderNo), html, text, url };
}

export function linksMail(orders: Order[], locale: string, lang: string, origin: string, brand: string, T: (s: string) => string = id) {
  const c = copyFor(locale, T), d = (ts: number) => new Date(ts * 1000).toISOString().slice(0, 10);
  const rows = orders.map((o) => `<tr><td style="padding:10px 0;border-top:1px solid #eee;font-size:14px"><a href="${esc(orderUrl(o, origin))}" style="color:#1f1e1b;font-weight:700">${esc(o.orderNo)}</a><br><span style="color:#777;font-size:12px">${d(o.createdAt)}・${o.paid ? esc(c.paid) : esc(c.unpaid)}</span></td><td style="padding:10px 0;border-top:1px solid #eee;text-align:right;font-size:14px">${esc(moneyFmtOf(o.currency)(o.total))}</td></tr>`).join("");
  const inner = orders.length
    ? `<p style="margin:0 0 14px;font-size:15px;line-height:1.7">${esc(c.linksLead)}</p><table role="presentation" width="100%" cellspacing="0" cellpadding="0">${rows}</table>`
    : `<p style="margin:0;font-size:15px;line-height:1.7">${esc(c.linksNone)}</p>`;
  const html = shell(lang, brand, inner, `<p style="margin:16px 4px 0;font-size:11px;color:#999;line-height:1.7">${esc(c.why)}</p>`);
  const text = [orders.length ? c.linksLead : c.linksNone, "", ...orders.map((o) => `${o.orderNo}  ${d(o.createdAt)}  ${moneyFmtOf(o.currency)(o.total)}\n${orderUrl(o, origin)}`), "", c.why].join("\n");
  return { subject: c.linksSubject(brand), html, text };
}
