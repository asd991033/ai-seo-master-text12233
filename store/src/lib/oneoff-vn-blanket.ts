import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { recentOrders } from "@/lib/hicustom";
import { sendOrderToSupplier, syncOrderFromSupplier } from "@/lib/supplier";

/**
 * 一次性：越南毛毯單 G20261213058791。印刷檔 96.5MB→PNG 22.7MB，上傳 HiCustom 被斷線；
 * 已改成透明大圖自動縮到 15MB 內，但定時重送一直跳過這張。記下目前狀態（找出跳過的原因），
 * 再確認 HiCustom 沒有這張單後手動送出。
 */
const K = "oneoff_vn_blanket_1213_v1";
const NO = "G20261213058791";

export async function oneoffVnBlanket() {
  const [done] = await db.select().from(schema.settings).where(eq(schema.settings.key, K));
  if (done) return;
  await db.insert(schema.settings).values({ key: K, value: "run" }).onConflictDoNothing();
  const log = async (msg: string) => {
    console.log(`[oneoff-vn-blanket] ${msg}`);
    await db.update(schema.settings).set({ value: msg.slice(0, 300) }).where(eq(schema.settings.key, K));
  };
  const [o] = await db.select().from(schema.orders).where(eq(schema.orders.orderNo, NO));
  if (!o) return log("order not found");
  console.log(`[oneoff-vn-blanket] before: paid=${o.paid} status=${o.status} supplier=${o.supplierOrderId ?? "-"} attempts=${o.supplierAttempts ?? 0} syncedAt=${o.supplierSyncedAt ?? "-"} note=${(o.supplierNote ?? "-").slice(0, 120)}`);
  if (!o.paid || o.status === "cancelled" || o.supplierOrderId) return log(`skip: paid=${o.paid} status=${o.status} supplier=${o.supplierOrderId ?? "-"}`);
  const hit = (await recentOrders().catch(() => [])).find((x) => x.status !== 7 && (x.out_order_id === NO || x.out_order_id?.startsWith(`${NO}-`)));
  if (hit) {
    await db.update(schema.orders).set({ supplierOrderId: hit.order_id, supplierStatus: hit.status, supplierNote: null }).where(eq(schema.orders.id, o.id));
    await syncOrderFromSupplier(o.id);
    return log(`linked existing ${hit.order_id}`);
  }
  await db.update(schema.orders).set({ supplierNote: null }).where(eq(schema.orders.id, o.id));
  await sendOrderToSupplier(o.id, { manual: true });
  const [after] = await db.select().from(schema.orders).where(eq(schema.orders.id, o.id));
  await log(`sent: supplier=${after?.supplierOrderId ?? "-"} status=${after?.supplierStatus ?? "-"} note=${(after?.supplierNote ?? "-").slice(0, 150)}`);
}
