import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { site } from "@/config/site";
import { mailEnabled, sendMail } from "@/lib/mail";
import { payInfoMail } from "@/lib/payinfo-mail";

/** 寄出 ATM／超商代碼的繳費資訊（綠界取號成功時呼叫） */
export async function sendPayInfoMail(orderId: number): Promise<boolean> {
  const origin = (process.env.SITE_URL ?? "").replace(/\/$/, "");
  if (!mailEnabled() || !origin) return false;
  const [o] = await db.select().from(schema.orders).where(eq(schema.orders.id, orderId));
  if (!o?.payInfo || o.paid || /@example\.(com|org|net)$|\.local$|\.invalid$/i.test(o.contactEmail)) return false;
  const mail = payInfoMail(o, origin, site.brand);
  await sendMail({ to: o.contactEmail, subject: mail.subject, html: mail.html, text: mail.text });
  return true;
}
