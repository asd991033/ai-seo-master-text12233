import "server-only";
import { and, eq, isNotNull, isNull, lt } from "drizzle-orm";
import { db, schema } from "@/db";
import { site } from "@/config/site";
import { mailEnabled, sendMail } from "@/lib/mail";
import { setSetting } from "@/lib/settings";
import { ezwayAlertMail, ezwayMail } from "@/lib/ezway-mail";

const { orders } = schema;
const BASELINE_KEY = "ezway_baseline";
export const EZWAY_REMIND_AFTER = 24 * 3600;
export const EZWAY_ALERT_AFTER = 48 * 3600;
const testMail = (e: string) => /@example\.(com|org|net)$|\.local$|\.invalid$/i.test(e);

/**
 * 定時工作：寄台灣的跨境訂單出貨後
 *   1. 寄 EZ WAY 申報教學信給客人
 *   2. 24 小時客人還沒按「我已完成申報」→ 再寄一封提醒
 *   3. 48 小時仍沒確認 → 寄一封信通知店家（同一輪的訂單合成一封），請店家打電話聯絡
 * 第一次執行時，出貨超過 3 天的舊訂單直接略過（早就過了報關，不再寄）。
 */
export async function runEzway(now = Math.floor(Date.now() / 1000)): Promise<{ notices: number; reminders: number; alerts: number }> {
  const res = { notices: 0, reminders: 0, alerts: 0 };
  const [baseline] = await db.select().from(schema.settings).where(eq(schema.settings.key, BASELINE_KEY));
  if (!baseline) {
    await db.update(orders).set({ ezwayMailAt: now, ezwayRemindAt: now, ezwayAlertAt: now })
      .where(and(eq(orders.country, "TW"), isNotNull(orders.supplierOrderId), isNull(orders.ezwayMailAt), isNotNull(orders.shipMailAt), lt(orders.shipMailAt, now - 3 * 86400)));
    await setSetting(BASELINE_KEY, String(now));
  }
  const origin = (process.env.SITE_URL ?? "").replace(/\/$/, "");
  if (!mailEnabled() || !origin) return res;
  const rows = await db.select().from(orders)
    .where(and(eq(orders.status, "shipped"), eq(orders.paid, true), eq(orders.isTest, false), eq(orders.country, "TW"), isNotNull(orders.supplierOrderId), isNotNull(orders.trackingNo), isNull(orders.ezwayDoneAt)))
    .limit(200);
  const alert: typeof rows = [];
  for (const o of rows) {
    if (testMail(o.contactEmail)) continue;
    const kind = !o.ezwayMailAt ? "notice" : !o.ezwayRemindAt && now - o.ezwayMailAt >= EZWAY_REMIND_AFTER ? "remind" : null;
    if (kind) {
      // 先記錄再寄，確保不會重複寄；寄失敗就還原，下一輪再試
      const col = kind === "notice" ? orders.ezwayMailAt : orders.ezwayRemindAt;
      const claimed = await db.update(orders).set(kind === "notice" ? { ezwayMailAt: now } : { ezwayRemindAt: now })
        .where(and(eq(orders.id, o.id), isNull(col))).returning({ id: orders.id });
      if (!claimed.length) continue;
      try {
        const mail = ezwayMail(o, origin, site.brand, kind);
        await sendMail({ to: o.contactEmail, subject: mail.subject, html: mail.html, text: mail.text });
        if (kind === "notice") res.notices++; else res.reminders++;
      } catch (e) {
        console.error("[ezway] mail failed", o.orderNo, e);
        await db.update(orders).set(kind === "notice" ? { ezwayMailAt: null } : { ezwayRemindAt: null }).where(eq(orders.id, o.id));
      }
      continue;
    }
    if (o.ezwayMailAt && !o.ezwayAlertAt && now - o.ezwayMailAt >= EZWAY_ALERT_AFTER) alert.push(o);
  }
  if (alert.length) {
    const ids = alert.map((o) => o.id);
    for (const id of ids) await db.update(orders).set({ ezwayAlertAt: now }).where(and(eq(orders.id, id), isNull(orders.ezwayAlertAt)));
    try {
      const to = process.env.CHAT_NOTIFY_EMAIL?.trim() || site.contactEmail;
      const mail = ezwayAlertMail(alert, origin);
      await sendMail({ to, subject: mail.subject, html: mail.html, text: mail.text });
      res.alerts = alert.length;
    } catch (e) {
      console.error("[ezway] store alert failed", e);
      for (const id of ids) await db.update(orders).set({ ezwayAlertAt: null }).where(eq(orders.id, id));
    }
  }
  return res;
}
