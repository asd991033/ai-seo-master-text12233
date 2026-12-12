import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getOrder } from "@/lib/hicustom";
import { syncOrderFromSupplier } from "@/lib/supplier";

/**
 * 一次性：日本單 G20261211949072。店長已在 HiCustom 改好舊單 O750531476326121146219 的地址並付款（排單中），
 * 但先前的重送又建了一張 O363931476326121215517（物流不可用、無法付款）且網站連到了這張。
 * 改連回舊單並同步狀態。只有舊單確實是這張訂單、且已付貨款才改。
 */
const K = "oneoff_jp_relink_1212_v1";
const NO = "G20261211949072", KEEP = "O750531476326121146219", DUP = "O363931476326121215517";

export async function oneoffJpRelink() {
  const [done] = await db.select().from(schema.settings).where(eq(schema.settings.key, K));
  if (done) return;
  await db.insert(schema.settings).values({ key: K, value: "run" }).onConflictDoNothing();
  const log = async (msg: string) => {
    console.log(`[oneoff-jp-relink] ${msg}`);
    await db.update(schema.settings).set({ value: msg.slice(0, 300) }).where(eq(schema.settings.key, K));
  };
  const [o] = await db.select().from(schema.orders).where(eq(schema.orders.orderNo, NO));
  if (!o) return log("order not found");
  if (o.supplierOrderId !== DUP) return log(`skip: linked to ${o.supplierOrderId}`);
  const hc = await getOrder(KEEP);
  if (hc.out_order_id !== NO || !(hc.status >= 3 && hc.status !== 7)) return log(`skip: ${KEEP} out=${hc.out_order_id} status=${hc.status}`);
  await db.update(schema.orders).set({ supplierOrderId: KEEP, supplierNote: null }).where(eq(schema.orders.id, o.id));
  await syncOrderFromSupplier(o.id);
  const [after] = await db.select().from(schema.orders).where(eq(schema.orders.id, o.id));
  await log(`relinked ${DUP} -> ${KEEP}; status=${after?.status} supplierStatus=${after?.supplierStatus} note=${after?.supplierNote ?? "-"}`);
}
