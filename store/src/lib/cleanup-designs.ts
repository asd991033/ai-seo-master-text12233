import "server-only";
import { stat, unlink } from "node:fs/promises";
import path from "node:path";
import { and, eq, isNull, lt, notInArray, sql } from "drizzle-orm";
import { db, schema } from "@/db";

const STORAGE = path.resolve(process.env.STORAGE_DIR ?? "./data/files");
/** 沒下單的設計稿保留天數（店主決定：10 天） */
export const DESIGN_KEEP_DAYS = Math.max(1, Number(process.env.DESIGN_CLEANUP_DAYS ?? "10") || 10);

const fileOf = (url: string | null | undefined) => {
  const m = /^\/files\/(designs|uploads)\/([A-Za-z0-9._-]+)$/.exec(url ?? "");
  return m ? path.join(STORAGE, m[1], m[2]) : null;
};

/**
 * 刪除超過保留天數、沒有下單的設計稿與它的印刷檔、示意圖。
 * 一律保留：任何訂單明細用到的、設計款用到的、從 Shopify 嵌入的排版器存的（訂單在 Shopify，本站看不到）。
 */
export async function cleanupOldDesigns(opts: { dryRun?: boolean; now?: number } = {}): Promise<{ deleted: number; freedMb: number }> {
  const cutoff = Math.floor((opts.now ?? Date.now()) / 1000) - DESIGN_KEEP_DAYS * 86400;
  const used = db.select({ id: schema.orderItems.designId }).from(schema.orderItems).where(sql`${schema.orderItems.designId} is not null`);
  const listed = db.select({ id: schema.designProducts.designId }).from(schema.designProducts);
  const rows = await db.select().from(schema.designs).where(and(
    lt(schema.designs.createdAt, cutoff),
    isNull(schema.designs.source),
    notInArray(schema.designs.id, used),
    notInArray(schema.designs.id, listed),
  )).limit(500);
  let deleted = 0, freed = 0;
  for (const d of rows) {
    const files = [d.previewUrl, ...Object.values(d.data ?? {}).flatMap((x) => [x.printUrl, x.svgUrl, x.mockupUrl])].map(fileOf).filter((x): x is string => !!x);
    for (const f of files) {
      try { const s = await stat(f); freed += s.size; if (!opts.dryRun) await unlink(f); } catch { /* 已不存在 */ }
    }
    if (!opts.dryRun) await db.delete(schema.designs).where(eq(schema.designs.id, d.id));
    deleted++;
  }
  return { deleted, freedMb: Math.round((freed / 1048576) * 10) / 10 };
}
