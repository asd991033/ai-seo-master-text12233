import { mailCopy } from "@/i18n/mail";

/** 會員帳號的通知信：重設密碼、確認 Email 後把之前的訂單加入帳號（純函式，可單獨測試） */
export type AccountCopy = {
  resetSubject: (b: string) => string; hi: (n: string) => string; resetLead: string; resetCta: string; resetNote: string;
  linkSubject: (b: string) => string; linkLead: (n: number) => string; linkCta: string; linkNote: string;
};
const COPY: { zh: AccountCopy; en: AccountCopy } = {
  zh: {
    resetSubject: (b) => `重設你的 ${b} 密碼`, hi: (n) => `${n} 你好，`,
    resetLead: "我們收到重設密碼的申請。請按下面的按鈕設定新密碼。", resetCta: "設定新密碼",
    resetNote: "連結 1 小時內有效，只能使用一次。如果不是你本人申請，可以直接忽略這封信，密碼不會改變。",
    linkSubject: (b) => `確認 Email，把之前的訂單加入你的 ${b} 帳號`,
    linkLead: (n) => `我們找到 ${n} 筆你之前沒登入時用這個 Email 下的訂單。按下面的按鈕確認是你本人，這些訂單就會加入你的帳號，之後登入就能查看。`,
    linkCta: "確認並加入訂單", linkNote: "連結 7 天內有效。如果你沒有在本站註冊帳號，可以忽略這封信。",
  },
  en: {
    resetSubject: (b) => `Reset your ${b} password`, hi: (n) => `Hi ${n},`,
    resetLead: "We received a request to reset your password. Use the button below to choose a new one.", resetCta: "Set a new password",
    resetNote: "The link is valid for 1 hour and can be used once. If you did not ask for this, you can ignore this email and your password will stay the same.",
    linkSubject: (b) => `Confirm your email to add your earlier orders to your ${b} account`,
    linkLead: (n) => `We found ${n === 1 ? "1 order" : `${n} orders`} placed with this email address before you had an account. Confirm it is you and ${n === 1 ? "it will be" : "they will be"} added to your account, so you can see ${n === 1 ? "it" : "them"} whenever you sign in.`,
    linkCta: "Confirm and add orders", linkNote: "The link is valid for 7 days. If you did not create an account on our site, you can ignore this email.",
  },
};
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export function accountMail(kind: "reset" | "link", o: { locale: string; lang: string; name: string; url: string; brand: string; count?: number }) {
  const c = mailCopy(o.locale, "account", COPY), name = o.name.trim().slice(0, 40);
  const [subject, lead, cta, note] = kind === "reset" ? [c.resetSubject(o.brand), c.resetLead, c.resetCta, c.resetNote] : [c.linkSubject(o.brand), c.linkLead(o.count ?? 1), c.linkCta, c.linkNote];
  const html = `<!doctype html><html lang="${o.lang}"><body style="margin:0;background:#f6f4ef;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,'Noto Sans TC',sans-serif;color:#1f1e1b">
<div style="max-width:560px;margin:0 auto;padding:28px 16px">
<div style="font-size:22px;font-weight:800;letter-spacing:-.03em;text-transform:uppercase">${esc(o.brand)}</div>
<div style="background:#fff;border-radius:14px;padding:24px;margin-top:16px">
<p style="margin:0 0 12px;font-size:15px">${esc(c.hi(name))}</p>
<p style="margin:0 0 16px;font-size:15px;line-height:1.7">${esc(lead)}</p>
<p style="margin:22px 0 8px;text-align:center"><a href="${esc(o.url)}" style="display:inline-block;background:#1f1e1b;color:#fff;text-decoration:none;font-weight:600;font-size:15px;padding:13px 34px;border-radius:999px">${esc(cta)}</a></p>
<p style="margin:12px 0 0;font-size:12px;color:#777;line-height:1.6;text-align:center">${esc(note)}</p>
</div></div></body></html>`;
  const text = [c.hi(name), "", lead, "", `${cta}: ${o.url}`, "", note].join("\n");
  return { subject, html, text };
}
