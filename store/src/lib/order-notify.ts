import "server-only";
import { and, desc, eq, gt, isNull, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { site } from "@/config/site";
import { marketOf, type Market } from "@/config/markets";
import { mailEnabled, sendMail } from "@/lib/mail";
import { linksMail, paidMail } from "@/lib/order-mail";
import { tr } from "@/lib/tr";

const { orders } = schema;
const origin = () => (process.env.SITE_URL ?? "").replace(/\/$/, "");
const testMail = (e: string) => /@example\.(com|org|net)$|\.local$|\.invalid$/i.test(e);

/** 付款成功確認信（含訂單專屬連結）；每張訂單只寄一次 */
export async function sendPaidMail(orderId: number, now = Math.floor(Date.now() / 1000)): Promise<boolean> {
  if (!mailEnabled() || !origin()) return false;
  const [o] = await db.update(orders).set({ paidMailAt: now }).where(and(eq(orders.id, orderId), eq(orders.paid, true), isNull(orders.paidMailAt))).returning();
  if (!o || testMail(o.contactEmail) || o.isTest) return false;
  try {
    const L = marketOf(o.market).locale, mail = paidMail(o, origin(), site.brand, (s) => tr(s, L));
    await sendMail({ to: o.contactEmail, subject: mail.subject, html: mail.html, text: mail.text });
    return true;
  } catch (e) {
    console.error("[order-mail] paid mail failed", o.orderNo, e);
    await db.update(orders).set({ paidMailAt: null }).where(eq(orders.id, o.id));
    return false;
  }
}

/** 定時補寄：付款通知當下寄失敗的（只補最近 3 天付款的） */
export async function sendPendingPaidMails(now = Math.floor(Date.now() / 1000)): Promise<number> {
  if (!mailEnabled() || !origin()) return 0;
  const rows = await db.select({ id: orders.id }).from(orders).where(and(eq(orders.paid, true), isNull(orders.paidMailAt), gt(orders.paidAt, now - 3 * 86400))).limit(30);
  let n = 0;
  for (const r of rows) if (await sendPaidMail(r.id, now)) n++;
  return n;
}

// 同一個 Email 10 分鐘內只寄一次，避免被拿來灌信
const lastSent = new Map<string, number>();
/**
 * 把「用這個 Email 下過的訂單連結」寄到該信箱（只寄給信箱本人，所以不會洩漏給查詢者）。
 * 回傳 false 代表太頻繁或寄信未啟用。查無訂單也會寄一封說明信。
 */
export async function sendOrderLinks(emailRaw: string, m: Market): Promise<boolean> {
  const email = emailRaw.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120 || testMail(email) || !mailEnabled() || !origin()) return false;
  const now = Date.now();
  if ((lastSent.get(email) ?? 0) > now - 10 * 60 * 1000) return false;
  lastSent.set(email, now);
  const rows = await db.select().from(orders).where(eq(sql`lower(trim(${orders.contactEmail}))`, email)).orderBy(desc(orders.createdAt)).limit(20);
  // 信件語言：該信箱最近一張訂單的市場，沒有訂單就用目前的站
  const mk = rows[0] ? marketOf(rows[0].market) : m;
  const mail = linksMail(rows, mk.locale, mk.lang, origin(), site.brand, (s) => tr(s, mk.locale));
  try { await sendMail({ to: email, subject: mail.subject, html: mail.html, text: mail.text }); return true; }
  catch (e) { console.error("[order-mail] links failed", e); lastSent.delete(email); return false; }
}
