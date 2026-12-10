import "server-only";
import { and, eq, gt, lt } from "drizzle-orm";
import { db, schema } from "@/db";
import { site } from "@/config/site";
import { sendMail } from "@/lib/mail";

/**
 * 一次性：台灣 12/10 晚上 7:09 的未付款抱枕訂單（NT$1,041，3 款各 1 個），客人備註「無法更改數量，3 款抱枕都要 2 個」。
 * 原因是購物車數量欄在手機上會被改回 1（已修好）。取消這張未付款單（停掉催款信），
 * 寄中文信請客人到訂單頁按「放回購物車改數量」，改成各 2 個後重新結帳（設計不用重做）。
 * 用時間、金額與備註鎖定這一張，程式碼裡不放客人個資；找到的不是剛好一張就不動作。
 */
const K = "oneoff_qty_mail_1210_v1";
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export async function oneoffQtyMail() {
  const [done] = await db.select().from(schema.settings).where(eq(schema.settings.key, K));
  if (done) return;
  await db.insert(schema.settings).values({ key: K, value: "run" }).onConflictDoNothing();
  const log = async (msg: string) => {
    console.log(`[oneoff-qty-mail] ${msg}`);
    await db.update(schema.settings).set({ value: msg.slice(0, 300) }).where(eq(schema.settings.key, K));
  };
  const from = Date.UTC(2026, 11, 10, 10, 30) / 1000, to = Date.UTC(2026, 11, 10, 12, 0) / 1000;
  const hits = (await db.select().from(schema.orders).where(and(eq(schema.orders.market, "tw"), eq(schema.orders.paid, false), eq(schema.orders.status, "pending_payment"), gt(schema.orders.createdAt, from), lt(schema.orders.createdAt, to))))
    .filter((o) => Math.round(o.total) === 1041 && (o.note ?? "").includes("數量"));
  if (hits.length !== 1) return log(`skip: ${hits.length} matching orders`);
  const o = hits[0];
  const items = await db.select().from(schema.orderItems).where(eq(schema.orderItems.orderId, o.id));
  if (items.length !== 3) return log(`skip: ${o.orderNo} has ${items.length} items`);

  const origin = (process.env.SITE_URL || "https://www.kindmarkz.com").replace(/\/$/, "");
  const url = `${origin}/orders/${o.orderNo}${o.accessKey ? `?key=${o.accessKey}` : ""}`;
  await db.update(schema.orders).set({ status: "cancelled", remindStopped: true }).where(eq(schema.orders.id, o.id));

  const name = o.contactName.trim().slice(0, 20) || "您好";
  const subject = `${site.brand} 訂單 ${o.orderNo}：抱枕數量現在可以修改了`;
  const paras = [
    `${name} 您好：`,
    `謝謝您的訂購。我們看到您在訂單備註寫「無法更改數量，3 款抱枕都要 2 個」，很抱歉造成不便。原因是購物車的數量欄在手機上有問題，現在已經修好了。`,
    `因為這張訂單還沒付款，麻煩您依下面步驟重新下單（您做好的 3 款設計都還在，不用重新排版）：`,
    `1. 打開下方的訂單頁連結，按「放回購物車改數量」，3 款抱枕和設計會直接放回購物車。\n2. 在購物車按「＋」把每一款改成 2 個，再重新結帳付款即可。`,
    `原本這張訂單我們已先取消，不會出貨，也不需要付款。`,
    `如果有任何問題，直接回覆這封信，或寫信到 ${site.contactEmail}。`,
    `${site.brand} 敬上`,
  ];
  const html = `<!doctype html><html lang="zh-Hant-TW"><body style="margin:0;background:#f6f4ef;font-family:-apple-system,BlinkMacSystemFont,'PingFang TC','Noto Sans TC','Microsoft JhengHei',sans-serif;color:#1f1e1b">
<div style="max-width:560px;margin:0 auto;padding:28px 16px">
<div style="font-size:22px;font-weight:800;letter-spacing:-.03em;text-transform:uppercase">${esc(site.brand)}</div>
<div style="background:#fff;border-radius:14px;padding:24px;margin-top:16px">
${paras.slice(0, 4).map((p) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.8">${esc(p).replace(/\n/g, "<br>")}</p>`).join("\n")}
<p style="margin:6px 0 20px"><a href="${esc(url)}" style="display:inline-block;background:#111111;color:#fff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:12px">打開訂單頁</a></p>
${paras.slice(4).map((p) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.8">${esc(p)}</p>`).join("\n")}
</div></div></body></html>`;
  const text = [...paras.slice(0, 4), `訂單頁：${url}`, ...paras.slice(4)].join("\n\n");
  try {
    await sendMail({ to: o.contactEmail, subject, html, text });
    await log(`OK: ${o.orderNo} cancelled, email sent`);
  } catch (e) {
    await log(`${o.orderNo} cancelled but EMAIL FAILED: ${(e as Error).message}`);
  }
}
