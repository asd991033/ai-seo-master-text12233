import "server-only";
import sharp from "sharp";
import { randomBytes } from "node:crypto";
import { and, asc, desc, eq, inArray, like } from "drizzle-orm";
import { db, schema } from "@/db";
import { saveRandom } from "@/lib/storage";
import { readSiteFile } from "@/lib/hicustom";
import { sendOrderToSupplier } from "@/lib/supplier";

/**
 * 一次性處理：毛毯訂單 G20261208314573 下單時沒有排版（稍後提供稿件），客戶之後在線上客服傳了圖，說「原圖直接用」。
 * 從那段對話找出客戶傳的最後一張圖，做成整面印刷檔（比例和印刷區幾乎相同，用填滿；比例差太多就完整放入、空白處補圖片邊緣的底色），
 * 掛到訂單上並送給 HiCustom。
 */
const K = "oneoff_blanket_art_v1";
const ORDER = "G20261208314573";
const PHOTO = /\[photo: (\/files\/uploads\/[\w-]+\.(?:png|jpe?g|webp))\]/g;
const log = (s: string) => console.log(`[oneoff-blanket] ${s}`);

export async function oneoffBlanket() {
  const [done] = await db.select().from(schema.settings).where(eq(schema.settings.key, K));
  if (done) return;
  await db.insert(schema.settings).values({ key: K, value: "run" }).onConflictDoNothing();
  const [o] = await db.select().from(schema.orders).where(eq(schema.orders.orderNo, ORDER));
  if (!o || !o.paid || o.status === "cancelled" || o.supplierOrderId) return log(`skipped: order=${!!o} paid=${o?.paid} status=${o?.status} supplierOrderId=${o?.supplierOrderId ?? "-"}`);
  const items = await db.select().from(schema.orderItems).where(eq(schema.orderItems.orderId, o.id));
  const it = items.find((x) => x.sku.startsWith("HC-") && !x.designId);
  if (!it) return log(`skipped: no item without design (${items.map((x) => `${x.sku}:${x.designId ?? "-"}`).join(", ")})`);

  // 提到這張訂單的對話 → 客戶在那些對話裡傳的圖片（取最後一張）
  const sessions = [...new Set((await db.select({ s: schema.chatLogs.sessionId }).from(schema.chatLogs).where(like(schema.chatLogs.text, `%${ORDER}%`))).map((r) => r.s))];
  const logs = sessions.length ? await db.select().from(schema.chatLogs).where(and(inArray(schema.chatLogs.sessionId, sessions), eq(schema.chatLogs.role, "user"))).orderBy(desc(schema.chatLogs.id)) : [];
  const photos = logs.flatMap((l) => [...l.text.matchAll(PHOTO)].map((m) => ({ url: m[1], at: l.createdAt, text: l.text.replace(PHOTO, "").trim().slice(0, 60) })).reverse());
  log(`sessions=${sessions.join(",") || "-"} photos=${photos.map((p) => `${p.url}@${p.at}「${p.text}」`).join(" | ") || "-"}`);
  const photo = photos[0];
  if (!photo) return log("skipped: no customer image found in chat");
  const src = await readSiteFile(photo.url);
  if (!src) return log(`skipped: cannot read ${photo.url}`);

  const [pos] = await db.select().from(schema.printPositions).where(eq(schema.printPositions.productId, it.productId)).orderBy(asc(schema.printPositions.sort), asc(schema.printPositions.id));
  const [area] = pos ? await db.select().from(schema.printAreas).where(eq(schema.printAreas.positionId, pos.id)).orderBy(asc(schema.printAreas.sort)) : [];
  if (!pos?.pxW || !pos.pxH || !area) return log("skipped: product has no print area size");
  const W = Math.round(pos.pxW), H = Math.round(pos.pxH);
  const img = sharp(src, { limitInputPixels: false }).rotate();
  const meta = await img.metadata();
  const iw = meta.width ?? 0, ih = meta.height ?? 0;
  if (!iw || !ih) return log("skipped: image has no size");
  // 底色：圖片四角的平均色（透明圖也鋪上這個顏色，避免印成黑色毛毯底）
  const { data: px, info } = await sharp(src).rotate().flatten({ background: "#ffffff" }).resize(16, 16, { fit: "fill" }).raw().toBuffer({ resolveWithObject: true });
  const corner = [0, 15, 240, 255].map((i) => [px[i * info.channels], px[i * info.channels + 1], px[i * info.channels + 2]]);
  const bg = { r: Math.round(corner.reduce((a, c) => a + c[0], 0) / 4), g: Math.round(corner.reduce((a, c) => a + c[1], 0) / 4), b: Math.round(corner.reduce((a, c) => a + c[2], 0) / 4) };
  const diff = Math.abs(iw / ih / (W / H) - 1);
  const print = await sharp(src, { limitInputPixels: false }).rotate().flatten({ background: bg })
    .resize(W, H, { fit: diff < 0.03 ? "cover" : "contain", background: bg, kernel: "lanczos3" }).png({ compressionLevel: 6 }).toBuffer();
  const preview = await sharp(print).resize(1200).jpeg({ quality: 86 }).toBuffer();
  const printUrl = await saveRandom("designs", ".png", print), previewUrl = await saveRandom("designs", ".jpg", preview);
  log(`image ${iw}x${ih} -> print ${W}x${H} (${diff < 0.03 ? "cover" : "contain"}, ratio diff ${(diff * 100).toFixed(1)}%, bg rgb(${bg.r},${bg.g},${bg.b})) print=${printUrl} preview=${previewUrl}`);

  const id = randomBytes(12).toString("hex");
  await db.insert(schema.designs).values({ id, productId: it.productId, userId: o.userId, data: { [pos.code]: { areaCode: area.code, json: null, printUrl, svgUrl: null, mockupUrl: previewUrl } }, previewUrl });
  const bd = (it.breakdown ?? {}) as { quote?: Record<string, unknown>; labels?: string[] };
  await db.update(schema.orderItems).set({ designId: id, previewUrl, supplierProductCode: null, supplierStockId: null, breakdown: { ...bd, labels: [`${pos.name}｜${area.name}（客戶於線上客服提供圖檔）`] } }).where(eq(schema.orderItems.id, it.id));
  log(`item ${it.id} -> design ${id} (/d/${id})`);
  await db.update(schema.orders).set({ supplierNote: null }).where(eq(schema.orders.id, o.id));
  await sendOrderToSupplier(o.id, { manual: true });
  const [after] = await db.select().from(schema.orders).where(eq(schema.orders.id, o.id));
  await db.update(schema.settings).set({ value: `sent:${after?.supplierOrderId ?? "-"}` }).where(eq(schema.settings.key, K));
  log(`sent to supplier: ${after?.supplierOrderId ?? "-"} note=${after?.supplierNote ?? "-"} cost=${after?.supplierCost ?? "-"}`);
}
