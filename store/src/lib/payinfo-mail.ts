import { localize, marketOf, moneyFmtOf } from "@/config/markets";
import type { PayInfo } from "@/db/schema";
import { mailCopy } from "@/i18n/mail";

/** ATM 轉帳／超商代碼繳費資訊的文案（訂單頁與通知信共用） */
export const PAYINFO_COPY = {
  zh: {
    title: { atm: "ATM 轉帳繳費資訊", cvs: "超商代碼繳費資訊", barcode: "超商條碼繳費資訊" },
    bank: "銀行代碼", account: "轉帳帳號", code: "繳費代碼", barcode: "條碼", amount: "應繳金額", expire: "繳費期限",
    note: { atm: "請在期限內用 ATM 或網路銀行轉帳到上面的帳號，金額需完全相同。繳費完成後訂單會自動更新為已付款。", cvs: "請在期限內到 7-11、全家、萊爾富或 OK 超商的機台輸入繳費代碼，列印繳費單後到櫃台付款。繳費完成後訂單會自動更新為已付款。", barcode: "請在期限內持條碼到超商櫃台繳費。繳費完成後訂單會自動更新為已付款。" },
    subject: (b: string) => `繳費資訊：你在 ${b} 的訂單`, hi: (n: string) => `${n} 你好，`, lead: "你選擇了以下的付款方式，請依照繳費資訊在期限內完成付款：", order: "訂單編號", view: "查看訂單",
  },
  en: {
    title: { atm: "Bank transfer details", cvs: "Convenience store payment code", barcode: "Convenience store barcode" },
    bank: "Bank code", account: "Account number", code: "Payment code", barcode: "Barcode", amount: "Amount due", expire: "Pay before",
    note: { atm: "Transfer the exact amount to the account above before the deadline. The order updates to paid automatically once the payment arrives.", cvs: "Enter the payment code at a convenience store kiosk before the deadline and pay at the counter. The order updates to paid automatically.", barcode: "Pay with the barcode at a convenience store counter before the deadline. The order updates to paid automatically." },
    subject: (b: string) => `Payment details for your ${b} order`, hi: (n: string) => `Hi ${n},`, lead: "Here are the details to complete your payment before the deadline:", order: "Order number", view: "View order",
  },
};
export const payInfoCopy = (locale: string) => mailCopy(locale, "payinfo", PAYINFO_COPY);

/** 繳費資訊的欄位列（標籤、值） */
export function payInfoRows(info: PayInfo, total: number, currency: string, locale: string): [string, string][] {
  const c = payInfoCopy(locale), money = moneyFmtOf(currency);
  const rows: [string, string][] = [];
  if (info.kind === "atm") rows.push([c.bank, info.bankCode ?? ""], [c.account, info.account ?? ""]);
  if (info.kind === "cvs") rows.push([c.code, info.code ?? ""]);
  if (info.kind === "barcode") (info.barcodes ?? []).forEach((b, i) => rows.push([`${c.barcode} ${i + 1}`, b]));
  rows.push([c.amount, money(info.amount ?? total)]);
  if (info.expire) rows.push([c.expire, info.expire]);
  return rows;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]!);

type Order = { orderNo: string; accessKey: string | null; market: string; currency: string; contactName: string; total: number; payInfo: PayInfo | null };

/** 繳費資訊通知信 */
export function payInfoMail(o: Order, origin: string, brand: string) {
  const m = marketOf(o.market), c = payInfoCopy(m.locale), info = o.payInfo!;
  const url = `${origin}${localize(`/orders/${o.orderNo}`, m)}${o.accessKey ? `?key=${o.accessKey}` : ""}`;
  const rows = payInfoRows(info, o.total, o.currency, m.locale), name = o.contactName.trim().slice(0, 40);
  const html = `<!doctype html><html lang="${m.lang}"><body style="margin:0;background:#f6f4ef;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,'Noto Sans TC',sans-serif;color:#1f1e1b">
<div style="max-width:560px;margin:0 auto;padding:28px 16px">
<div style="font-size:22px;font-weight:800;letter-spacing:-.03em;text-transform:uppercase">${esc(brand)}</div>
<div style="background:#fff;border-radius:14px;padding:24px;margin-top:16px">
<p style="margin:0 0 12px;font-size:15px">${esc(c.hi(name))}</p>
<p style="margin:0 0 16px;font-size:15px;line-height:1.7">${c.lead}</p>
<p style="margin:0 0 8px;font-weight:700">${c.title[info.kind]}</p>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-top:1px solid #eee;font-size:14px">${rows.map(([k, v]) => `<tr><td style="padding:8px 0;color:#777">${esc(k)}</td><td style="padding:8px 0;text-align:right;font-weight:700;letter-spacing:.04em">${esc(v)}</td></tr>`).join("")}</table>
<p style="margin:14px 0 0;font-size:13px;color:#777;line-height:1.6">${c.note[info.kind]}</p>
<p style="margin:6px 0 0;font-size:12px;color:#777">${c.order} ${esc(o.orderNo)}</p>
<p style="margin:22px 0 0;text-align:center"><a href="${esc(url)}" style="display:inline-block;background:#1f1e1b;color:#fff;text-decoration:none;font-weight:600;font-size:15px;padding:13px 34px;border-radius:999px">${c.view}</a></p>
</div></div></body></html>`;
  const text = [c.hi(name), "", c.lead, "", c.title[info.kind], ...rows.map(([k, v]) => `${k}: ${v}`), "", c.note[info.kind], `${c.order} ${o.orderNo}`, "", `${c.view}: ${url}`].join("\n");
  return { subject: c.subject(brand), html, text, url };
}
