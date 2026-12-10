import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { site } from "@/config/site";
import { sendMail } from "@/lib/mail";
import { refundChannel, refundPaypal, refundStripe } from "@/lib/refund";

/**
 * 一次性：美國站 12/10 的 25 個陶瓷馬克杯（G20261210490423）國際運費太高，不出貨。
 * 全額退款、訂單改為已取消，並寄英文信告知客人缺貨。同一位客人的滑鼠墊、購物袋訂單不受影響。
 */
const K = "oneoff_refund_mug_1210_v1";
const NO = "G20261210490423";
const HC_ERROR_ORDER = "O806631476326121070410";
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export async function oneoffRefundMug() {
  const [done] = await db.select().from(schema.settings).where(eq(schema.settings.key, K));
  if (done) return;
  await db.insert(schema.settings).values({ key: K, value: "run" }).onConflictDoNothing();
  const log = async (msg: string) => {
    console.log(`[oneoff-refund-mug] ${msg}`);
    await db.update(schema.settings).set({ value: msg.slice(0, 300) }).where(eq(schema.settings.key, K));
  };
  const [o] = await db.select().from(schema.orders).where(eq(schema.orders.orderNo, NO));
  if (!o) return log("order not found");
  const items = await db.select().from(schema.orderItems).where(eq(schema.orderItems.orderId, o.id));
  // 安全檢查：只處理已付款、還沒退過、內容是馬克杯的這一張
  if (!o.paid || (o.refundedAmount ?? 0) > 0 || o.status === "cancelled") return log(`skip: paid=${o.paid} refunded=${o.refundedAmount} status=${o.status}`);
  if (!items.length || !items.every((i) => i.sku === "HC-TH67PA")) return log(`skip: unexpected items ${items.map((i) => i.sku).join(",")}`);
  const channel = refundChannel(o);
  const r = channel === "stripe" ? await refundStripe({ paymentRef: o.paymentRef!, amount: o.total, currency: o.currency, orderNo: o.orderNo })
    : channel === "paypal" ? await refundPaypal({ paymentRef: o.paymentRef!, amount: o.total, currency: o.currency, orderNo: o.orderNo })
    : { ok: false as const, error: `channel ${channel} needs a manual refund` };
  if (!r.ok) return log(`REFUND FAILED: ${r.error}`);
  const at = Math.floor(Date.now() / 1000);
  const stamp = new Date((at + 8 * 3600) * 1000).toISOString().slice(0, 16).replace("T", " ");
  await db.update(schema.orders).set({
    refundedAmount: o.total, refundedAt: at, status: "cancelled",
    refundNote: [o.refundNote, `${stamp} 退款 ${o.total} ${o.currency}・${r.ref}（海外馬克杯運費過高，以缺貨取消）`].filter(Boolean).join("\n").slice(-2000),
    supplierNote: `已全額退款並取消（缺貨）。請到 HiCustom 刪除錯誤單 ${HC_ERROR_ORDER}，不要付款。`,
  }).where(eq(schema.orders.id, o.id));

  const name = o.contactName.trim().split(/\s+/)[0]?.slice(0, 40) || "there";
  const amount = `$${o.total.toFixed(2)} ${o.currency}`;
  const subject = `Your ${site.brand} order ${NO} has been refunded`;
  const paras = [
    `Hi ${name},`,
    `Thank you for your order. Unfortunately, the Custom Eco-Friendly Ceramic Mug in your order ${NO} (25 pcs) is out of stock, and we are not able to produce it.`,
    `We have cancelled this order and issued a full refund of ${amount} to your original payment method. It usually appears on your statement within 5–10 business days, depending on your bank.`,
    `Your other orders with us are not affected and will be processed as normal.`,
    `We are sorry for the inconvenience. If you have any questions, just reply to this email or write to ${site.contactEmail}.`,
    `Best regards,\n${site.brand}`,
  ];
  const html = `<!doctype html><html lang="en-US"><body style="margin:0;background:#f6f4ef;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#1f1e1b">
<div style="max-width:560px;margin:0 auto;padding:28px 16px">
<div style="font-size:22px;font-weight:800;letter-spacing:-.03em;text-transform:uppercase">${esc(site.brand)}</div>
<div style="background:#fff;border-radius:14px;padding:24px;margin-top:16px">
${paras.map((p) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.7">${esc(p).replace(/\n/g, "<br>")}</p>`).join("\n")}
</div></div></body></html>`;
  try {
    await sendMail({ to: o.contactEmail, subject, html, text: paras.join("\n\n") });
    await log(`OK: refunded ${amount} (${r.ref}); email sent`);
  } catch (e) {
    await log(`refunded ${amount} (${r.ref}) but EMAIL FAILED: ${(e as Error).message}`);
  }
}
