import "server-only";
import { eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { sendMergedToSupplier } from "@/lib/supplier";

/** 一次性：同一位美國客人 12/10 下的三張單（同地址），在 HiCustom 合併成一張送出 */
const K = "oneoff_merge_us_1210_v1";
const NOS = ["G20261210490423", "G20261210381699", "G20261210797883"];

export async function oneoffMerge() {
  const [done] = await db.select().from(schema.settings).where(eq(schema.settings.key, K));
  if (done) return;
  await db.insert(schema.settings).values({ key: K, value: "run" }).onConflictDoNothing();
  const rows = await db.select().from(schema.orders).where(inArray(schema.orders.orderNo, NOS));
  for (const o of rows) {
    const items = await db.select().from(schema.orderItems).where(eq(schema.orderItems.orderId, o.id));
    console.log(`[oneoff-merge] ${o.orderNo} paid=${o.paid} status=${o.status} hc=${o.supplierOrderId ?? "-"} note=${o.supplierNote ?? "-"} items=${items.map((i) => `${i.sku}×${i.qty}${i.designId ? "" : i.artworkUrl ? "(upload)" : "(no design)"}`).join(",")}`);
  }
  const r = await sendMergedToSupplier(NOS);
  await db.update(schema.settings).set({ value: `${r.ok ? "ok" : "fail"}:${r.message.slice(0, 200)}` }).where(eq(schema.settings.key, K));
  console.log(`[oneoff-merge] ${r.ok ? "OK" : "FAILED"}: ${r.message}`);
}
