import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { sendOrderToSupplier } from "@/lib/supplier";

/**
 * 一次性：日本訂單 G20261211949072 的地址有「−」(U+2212)，HiCustom 擋「詳細地址包含中文的中劃線」，
 * 單停在異常（O750531476326121146219）。HiCustom 沒有修改地址的接口，所以用清理過的地址重新送一張
 * （外部單號會自動加 -2，不會和舊單衝突）。舊的異常單無法付款，請到 HiCustom 刪除。
 */
const K = "oneoff_jp_addr_1212_v1";
const NO = "G20261211949072", OLD = "O750531476326121146219";

export async function oneoffJpAddr() {
  const [done] = await db.select().from(schema.settings).where(eq(schema.settings.key, K));
  if (done) return;
  await db.insert(schema.settings).values({ key: K, value: "run" }).onConflictDoNothing();
  const log = async (msg: string) => {
    console.log(`[oneoff-jp-addr] ${msg}`);
    await db.update(schema.settings).set({ value: msg.slice(0, 300) }).where(eq(schema.settings.key, K));
  };
  const [o] = await db.select().from(schema.orders).where(eq(schema.orders.orderNo, NO));
  if (!o) return log("order not found");
  // 只處理：已付款、沒取消、目前掛的就是那張異常單、HiCustom 還沒付貨款
  if (!o.paid || o.status === "cancelled" || o.supplierOrderId !== OLD || (o.supplierStatus != null && o.supplierStatus >= 3 && o.supplierStatus !== 7)) {
    return log(`skip: paid=${o.paid} status=${o.status} supplier=${o.supplierOrderId} supplierStatus=${o.supplierStatus}`);
  }
  await db.update(schema.orders).set({ supplierOrderId: null, supplierStatus: null, supplierNote: null, supplierCost: null }).where(eq(schema.orders.id, o.id));
  await sendOrderToSupplier(o.id, { manual: true });
  const [after] = await db.select().from(schema.orders).where(eq(schema.orders.id, o.id));
  await log(`resent: old ${OLD} -> new ${after?.supplierOrderId ?? "-"} status=${after?.supplierStatus ?? "-"} note=${after?.supplierNote ?? "-"}`);
}
