import "server-only";
import sharp from "sharp";
import { randomBytes } from "node:crypto";
import { eq, like } from "drizzle-orm";
import { db, schema } from "@/db";
import { saveRandom } from "@/lib/storage";
import { readSiteFile } from "@/lib/hicustom";
import { sendOrderToSupplier } from "@/lib/supplier";

/**
 * 一次性修正：李小姐的聊天訂單把「綠色換成香檳金」寫進備註，但排版圖本身還是綠色。
 * 把設計稿裡的綠色換成香檳金，另存成新的設計掛到訂單上，再重新送給供應商（HiCustom 還沒付貨款才會重送；
 * 舊的 HiCustom 訂單要到 HiCustom 後台取消）。印刷檔裡找不到綠色就不送，留給人工處理。
 */
const KEY = "oneoff_recolor_champagne_v1";
const NOTE_MATCH = "%優雅金香檳色%";
const TARGET = { h: 38, s: 0.45, v: 0.8 }; // 香檳金 ≈ #CCAB70

function hsv(r: number, g: number, b: number) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s: mx ? d / mx : 0, v: mx / 255 };
}
function rgb(h: number, s: number, v: number) {
  const c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = v - c;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}
const isGreen = (p: { h: number; s: number; v: number }) => p.h >= 70 && p.h <= 175 && p.s >= 0.12 && p.v >= 0.08;

/** 把圖裡的綠色換成香檳金（保留明暗層次與透明度）；ref 是主要綠色，用來對齊到目標色 */
async function recolor(buf: Buffer, ref?: { h: number; s: number; v: number }) {
  const img = sharp(buf).ensureAlpha();
  const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
  const px: { h: number; s: number; v: number }[] = [];
  if (!ref) {
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 128) continue;
      const p = hsv(data[i], data[i + 1], data[i + 2]);
      if (isGreen(p) && p.s > 0.25) px.push(p);
    }
    if (!px.length) return { out: null, changed: 0, ref: undefined };
    const mid = (k: "h" | "s" | "v") => px.map((p) => p[k]).sort((a, b) => a - b)[Math.floor(px.length / 2)];
    ref = { h: mid("h"), s: mid("s"), v: mid("v") };
  }
  let changed = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue;
    const p = hsv(data[i], data[i + 1], data[i + 2]);
    if (!isGreen(p)) continue;
    const s = Math.min(0.85, TARGET.s * (p.s / ref.s)), v = Math.min(1, TARGET.v * (p.v / ref.v));
    const [r, g, b] = rgb(TARGET.h, s, v);
    data[i] = r; data[i + 1] = g; data[i + 2] = b;
    changed++;
  }
  const out = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
  return { out, changed: changed / (info.width * info.height), ref };
}

let printChanged = 0;
async function recolorUrl(url: string | null | undefined, ref?: { h: number; s: number; v: number }, isPrint = false) {
  if (!url) return { url, ref };
  const buf = await readSiteFile(url);
  if (!buf) return { url, ref };
  const r = await recolor(buf, ref);
  if (!r.out) return { url, ref: r.ref ?? ref };
  const dir = /^\/files\/(.+)\/[^/]+$/.exec(url)?.[1]?.split("/").map(decodeURIComponent).join("/") ?? "designs";
  const next = await saveRandom(dir, ".png", r.out);
  if (isPrint) printChanged = Math.max(printChanged, r.changed);
  console.log(`[oneoff-recolor] ${url} -> ${next} (${(r.changed * 100).toFixed(1)}% pixels)`);
  return { url: next, ref: r.ref ?? ref };
}

export async function oneoffRecolor() {
  const [done] = await db.select().from(schema.settings).where(eq(schema.settings.key, KEY));
  if (done) return;
  const mark = (v: string) => db.insert(schema.settings).values({ key: KEY, value: v }).onConflictDoNothing();
  const orders = await db.select().from(schema.orders).where(like(schema.orders.note, NOTE_MATCH));
  if (orders.length !== 1) { console.log(`[oneoff-recolor] expected 1 order, found ${orders.length}; skipped`); await mark(`skip:${orders.length}`); return; }
  const o = orders[0];
  console.log(`[oneoff-recolor] order ${o.orderNo} paid=${o.paid} status=${o.status} supplierOrderId=${o.supplierOrderId ?? "-"} supplierStatus=${o.supplierStatus ?? "-"}`);
  if (o.supplierStatus != null && o.supplierStatus >= 3 && o.supplierStatus !== 7) { console.log("[oneoff-recolor] supplier already paid / in production; not changed"); await mark("in-production"); return; }
  const items = await db.select().from(schema.orderItems).where(eq(schema.orderItems.orderId, o.id));
  for (const it of items) {
    if (!it.designId) continue;
    const [d] = await db.select().from(schema.designs).where(eq(schema.designs.id, it.designId));
    if (!d) continue;
    let ref: { h: number; s: number; v: number } | undefined;
    const data: typeof d.data = {};
    // 先處理印刷檔（決定主要綠色），其他圖用同一個基準，顏色才會一致
    for (const [code, f] of Object.entries(d.data ?? {})) {
      const print = await recolorUrl(f.printUrl, ref, true); ref = print.ref;
      const mock = await recolorUrl(f.mockupUrl, ref);
      // 排版器裡的原始圖片也換掉，之後再打開調整還是香檳金
      let json = JSON.stringify(f.json ?? null);
      for (const m of new Set([...json.matchAll(/"src":"((?:https?:\/\/[^"/]+)?)(\/files\/[^"]+)"/g)].map((x) => `${x[1]}\n${x[2]}`))) {
        const [origin, src] = m.split("\n");
        const r = await recolorUrl(src, ref);
        if (r.url && r.url !== src) json = json.split(`"src":"${origin}${src}"`).join(`"src":"${origin}${r.url}"`);
      }
      data[code] = { ...f, json: JSON.parse(json), printUrl: print.url ?? f.printUrl, mockupUrl: mock.url ?? f.mockupUrl, svgUrl: null };
    }
    const preview = await recolorUrl(d.previewUrl, ref);
    const id = randomBytes(12).toString("hex");
    await db.insert(schema.designs).values({ id, productId: d.productId, userId: d.userId, data, previewUrl: preview.url ?? d.previewUrl, source: d.source, parentId: d.id });
    await db.update(schema.orderItems).set({ designId: id, previewUrl: preview.url ?? it.previewUrl, supplierProductCode: null, supplierStockId: null }).where(eq(schema.orderItems.id, it.id));
    console.log(`[oneoff-recolor] item ${it.id}: design ${d.id} -> ${id} (/d/${id})`);
  }
  // 備註只留系統標記
  await db.update(schema.orders).set({ note: "（線上客服下單，客戶已確認排版；圖案綠色已改為香檳金）" }).where(eq(schema.orders.id, o.id));
  if (printChanged < 0.005) {
    await db.update(schema.orders).set({ supplierNote: "改圖：印刷檔裡找不到綠色，請人工確認後再送單" }).where(eq(schema.orders.id, o.id));
    console.log("[oneoff-recolor] no green found in print file; not sent");
  } else if (o.paid && o.status !== "cancelled") {
    // 重新送單（外部訂單編號會自動加上 -2…）；舊的 HiCustom 訂單請到 HiCustom 後台取消
    await db.update(schema.orders).set({ supplierOrderId: null, supplierStatus: null, supplierNote: null, supplierCost: null }).where(eq(schema.orders.id, o.id));
    await sendOrderToSupplier(o.id, { manual: true });
    const [after] = await db.select().from(schema.orders).where(eq(schema.orders.id, o.id));
    console.log(`[oneoff-recolor] resent to supplier: old=${o.supplierOrderId ?? "-"} new=${after?.supplierOrderId ?? "-"} note=${after?.supplierNote ?? "-"}`);
  } else {
    console.log("[oneoff-recolor] order not paid yet; it will be sent with the new design after payment");
  }
  await mark(`prepared:${o.orderNo}`);
}

/** 第二步：上一步改好圖（綠色面積小，被安全門檻擋下沒送），人工確認新圖正確後重新送單 */
export async function oneoffResend() {
  const K = "oneoff_recolor_champagne_send_v2";
  const [done] = await db.select().from(schema.settings).where(eq(schema.settings.key, K));
  if (done) return;
  const [o] = await db.select().from(schema.orders).where(eq(schema.orders.orderNo, "G20261206111235"));
  if (!o || !o.paid || o.status === "cancelled" || o.supplierOrderId || !/^改圖|無法從收件地址/.test(o.supplierNote ?? "")) {
    console.log(`[oneoff-recolor] resend skipped: ${o ? `paid=${o.paid} status=${o.status} supplierOrderId=${o.supplierOrderId ?? "-"} note=${o.supplierNote ?? "-"}` : "order not found"}`);
    await db.insert(schema.settings).values({ key: K, value: "skip" }).onConflictDoNothing();
    return;
  }
  await db.insert(schema.settings).values({ key: K, value: "sent" }).onConflictDoNothing();
  await db.update(schema.orders).set({ supplierNote: null }).where(eq(schema.orders.id, o.id));
  await sendOrderToSupplier(o.id, { manual: true });
  const [after] = await db.select().from(schema.orders).where(eq(schema.orders.id, o.id));
  console.log(`[oneoff-recolor] sent to supplier: ${after?.supplierOrderId ?? "-"} note=${after?.supplierNote ?? "-"}`);
}

/** 第三步：客戶要求 Logo 去背、放在包身中間（避開翻蓋接縫）。換上新排版（已在正式站產生並人工確認），重新送單 */
export async function oneoffRelayout() {
  const K = "oneoff_relayout_li_v1", DESIGN = "843da84e746439f44d1d0cfe";
  const [done] = await db.select().from(schema.settings).where(eq(schema.settings.key, K));
  if (done) return;
  await db.insert(schema.settings).values({ key: K, value: "run" }).onConflictDoNothing();
  const [o] = await db.select().from(schema.orders).where(eq(schema.orders.orderNo, "G20261206111235"));
  const [d] = await db.select().from(schema.designs).where(eq(schema.designs.id, DESIGN));
  const items = o ? await db.select().from(schema.orderItems).where(eq(schema.orderItems.orderId, o.id)) : [];
  const it = items.find((x) => d && x.productId === d.productId);
  if (!o || !d || !it || o.status === "cancelled" || (o.supplierStatus != null && o.supplierStatus >= 3 && o.supplierStatus !== 7)) {
    console.log(`[oneoff-relayout] skipped: order=${!!o} design=${!!d} item=${!!it} status=${o?.status} supplierStatus=${o?.supplierStatus ?? "-"}`);
    return;
  }
  await db.update(schema.orderItems).set({ designId: d.id, previewUrl: d.previewUrl ?? it.previewUrl, supplierProductCode: null, supplierStockId: null }).where(eq(schema.orderItems.id, it.id));
  const old = o.supplierOrderId;
  await db.update(schema.orders).set({ supplierOrderId: null, supplierStatus: null, supplierNote: null, supplierCost: null }).where(eq(schema.orders.id, o.id));
  if (o.paid) await sendOrderToSupplier(o.id, { manual: true });
  const [after] = await db.select().from(schema.orders).where(eq(schema.orders.id, o.id));
  console.log(`[oneoff-relayout] item ${it.id} -> design ${d.id}; old supplier order ${old ?? "-"}; new ${after?.supplierOrderId ?? "-"} note=${after?.supplierNote ?? "-"}`);
}

/** 第四步：上一步重送時，之前成功過的物流（顺丰标快-福建）已在「試過」清單裡被跳過，其餘都不可用。改用它重送 */
export async function oneoffRelayoutSend() {
  const K = "oneoff_relayout_li_send_v1";
  const [done] = await db.select().from(schema.settings).where(eq(schema.settings.key, K));
  if (done) return;
  await db.insert(schema.settings).values({ key: K, value: "run" }).onConflictDoNothing();
  const [o] = await db.select().from(schema.orders).where(eq(schema.orders.orderNo, "G20261206111235"));
  if (!o || !o.paid || o.status === "cancelled" || o.supplierStatus !== -1 || !/物流方式不可用/.test(o.supplierNote ?? "")) {
    console.log(`[oneoff-relayout] send skipped: status=${o?.status} supplierStatus=${o?.supplierStatus ?? "-"} note=${o?.supplierNote ?? "-"}`);
    return;
  }
  const old = o.supplierOrderId;
  await db.update(schema.orders).set({ supplierOrderId: null, supplierStatus: null, supplierNote: null, supplierCost: null }).where(eq(schema.orders.id, o.id));
  await sendOrderToSupplier(o.id, { manual: true, logistics: "顺丰标快-福建" });
  const [after] = await db.select().from(schema.orders).where(eq(schema.orders.id, o.id));
  console.log(`[oneoff-relayout] resent with 顺丰标快-福建: old ${old ?? "-"} -> ${after?.supplierOrderId ?? "-"} note=${after?.supplierNote ?? "-"} cost=${after?.supplierCost ?? "-"}`);
}
