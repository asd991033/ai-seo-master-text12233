import "server-only";
import { normTwId, recipientName, validCustomsId } from "./tw-id";
import { and, asc, eq, inArray, isNotNull, isNull, ne } from "drizzle-orm";
import { db, schema } from "@/db";
import { originalOption } from "@/lib/localize";
import { localPhone } from "@/config/markets";
import { hcText, noEmoji } from "@/lib/hc-text";
import { HC_STATUS, HicustomError, createOrder, getOrder, isRateLimit, recentOrders, supplierStatuses, hcDesignOf, hicustomConfig, parseTwAddress, productTypeInfo, readSiteFile, shrinkPrintFile, synthesizeProduct, uploadGallery, type SynthCfg } from "@/lib/hicustom";

const now = () => Math.floor(Date.now() / 1000);
const note = (id: number, text: string) => db.update(schema.orders).set({ supplierNote: text.slice(0, 1000), supplierSyncedAt: now() }).where(eq(schema.orders.id, id));

/** 把一張訂單送到 HiCustom：上傳印刷圖 → 合成定製產品 → 建立訂單。失敗時把原因記在訂單上 */
const CLAIM = "送單處理中…";
export async function sendOrderToSupplier(id: number, opts: { postcode?: string; logistics?: string; idNo?: string; manual?: boolean } = {}) {
  // 先標記「處理中」再開始：綠界可能重複通知，避免同一張訂單被送兩次。後台手動送單不受這個標記限制
  if (!opts.manual) {
    const claimed = await db.update(schema.orders).set({ supplierNote: CLAIM, supplierSyncedAt: now() })
      .where(and(eq(schema.orders.id, id), isNull(schema.orders.supplierOrderId), isNull(schema.orders.supplierNote))).returning({ id: schema.orders.id });
    if (!claimed.length) return;
  }
  const [order] = await db.select().from(schema.orders).where(eq(schema.orders.id, id));
  if (!order) return;
  const done = () => undefined;
  if (opts.manual && order.supplierNote === CLAIM && now() - (order.supplierSyncedAt ?? 0) < 10 * 60) return;
  // 手動送單也先標記處理中，畫面上看得到進度，也避免和定時工作同時送
  if (opts.manual && !order.supplierOrderId) await note(id, CLAIM);
  const cfg = hicustomConfig();
  if (!cfg?.storeId) { await note(id, "尚未設定 HiCustom 憑證或店鋪編號"); return done(); }
  if (order.supplierOrderId) { await note(id, "這張訂單已經送過了，請用「同步狀態」更新"); return done(); }
  const postcode = order.country !== "TW" ? (opts.postcode ?? "").trim().slice(0, 12) : (opts.postcode ?? "").replace(/\D/g, "").slice(0, 6);
  const overseas = order.country !== "TW";
  // 台灣地址：線上客服下單時縣市、區可能分開存在 city／region，地址欄只有路名，要合併再判斷
  const twFull = [order.city, order.region].filter((x) => x && !order.address.replace(/臺/g, "台").includes(x.replace(/臺/g, "台"))).join("") + order.address;
  const addr = overseas ? { region: hcText(order.region || order.city), city: hcText(order.city), street: hcText(order.address), postcode: hcText(order.postcode) } : (parseTwAddress(order.address, postcode || order.postcode) ?? parseTwAddress(twFull, postcode || order.postcode));
  if (!addr) { await note(id, `無法從收件地址「${order.address}」判斷縣市與鄉鎮市區。請填正確的郵遞區號（3 碼即可）再送出，或把地址改成「縣市＋鄉鎮市區＋路名」的格式（例：台北市信義區市府路1號）`); return done(); }
  const zip = postcode || order.postcode || addr.postcode;
  if (!zip) { await note(id, "請填寫郵遞區號再送出"); return done(); }
  if (postcode && postcode !== order.postcode) await db.update(schema.orders).set({ postcode }).where(eq(schema.orders.id, id));
  // 後台手動送單時可補填／更正收件人身分證字號
  const idNo = normTwId(opts.idNo);
  if (!overseas && idNo && idNo !== order.recipientIdNo) {
    if (!validCustomsId(idNo)) { await note(id, `身分證字號／統一編號「${idNo}」格式或檢查碼不對，請確認後再送出`); return done(); }
    if (/^\d{8}$/.test(idNo) && !order.company) { await note(id, "填的是統一編號（公司收件），但這張訂單沒有公司名稱，請改填收件人身分證字號"); return done(); }
    await db.update(schema.orders).set({ recipientIdNo: idNo }).where(eq(schema.orders.id, id));
    order.recipientIdNo = idNo;
  }

  try {
    const lines = await itemLines(order, overseas);
    const fmt = (ts: number) => new Date((ts + 8 * 3600) * 1000).toISOString().slice(0, 19).replace("T", " ");
    // 物流方式：有指定就用指定的名稱，否則由 HiCustom 依帳號的預設規則配對
    // 海外訂單不套用台灣的預設物流（E特快），可用 HICUSTOM_LOGISTICS_SG 這類變數指定各國的物流名稱
    // HICUSTOM_LOGISTICS 可用逗號列出多個（例：顺丰标快-广东,顺丰标快-浙江），依序使用；「物流方式不可用」時自動換下一個
    // 自動換物流重試（有指定 logistics）時沿用「試過」清單；重新送單則從頭開始，之前成功過的物流才不會被跳過
    const tried = opts.logistics ? (order.supplierLogisticsTried ?? []) : [];
    const logistics = (opts.logistics ?? "").trim().slice(0, 60) || nextLogistics(overseas ? order.country : null, tried) || "";
    // 重新送單時供應商的外部訂單編號要不同（加上 -2、-3…）
    const attempt = (order.supplierAttempts ?? 0) + 1, suffix = attempt > 1 ? `-${attempt}` : "";
    for (const l of lines) l.out_item_id = `${l.out_item_id}${suffix}`;
    const res = await createOrder({
      ...(logistics ? { logistics_company_name: logistics } : {}),
      order_items: lines, out_order_id: `${order.orderNo}${suffix}`, store_id: cfg.storeId, ...(overseas ? {} : { currency_code: 11 }), remark: noEmoji(order.note).slice(0, 200),
      order_time: fmt(order.createdAt), payment_time: fmt(order.createdAt), ...(overseas ? {} : { subtotal: order.goodsTotal + order.printTotal, shipping_amount: order.shippingFee, grand_total: order.total }),
      address: { country: order.country, region: addr.region, city: addr.city, area: "", street: noEmoji(addr.street), postcode: zip, mobile_phone: overseas ? order.contactPhone.replace(/\s/g, "") : localPhone(order.contactPhone, "+886"), firstname: overseas ? hcText(order.contactName) : recipientName(noEmoji(order.contactName), order.recipientIdNo, noEmoji(order.company)), lastname: "", email: order.contactEmail },
    });
    const triedNow = logistics ? [...tried.filter((x) => x !== logistics), logistics] : tried;
    await db.update(schema.orders).set({
      supplierLogisticsTried: triedNow, supplierAttempts: attempt,
      supplierOrderId: res.order_id, supplierStatus: res.status, supplierSyncedAt: now(),
      supplierCost: res.platform_grand_total ? `¥${res.platform_grand_total}（貨款 ¥${res.platform_subtotal}＋運費 ¥${res.platform_shipping_amount}）` : null,
      supplierNote: noLogisticsNote((res.error_msg || "").replace(/<br\s*\/?>/g, "；")) || "已建立，請到 HiCustom 後台完成付款後才會開始生產",
    }).where(eq(schema.orders.id, id));
  } catch (e) {
    await note(id, e instanceof HicustomError ? e.message : `送單失敗：${(e as Error).message}`);
  }
  done();
}

type OrderRow = typeof schema.orders.$inferSelect;
/** 一張訂單的商品 → HiCustom 訂單項目（沒合成過的定製產品先上傳印刷檔、合成） */
async function itemLines(order: OrderRow, overseas: boolean): Promise<Record<string, unknown>[]> {
  const items = await db.select().from(schema.orderItems).where(eq(schema.orderItems.orderId, order.id));
  const lines: Record<string, unknown>[] = [];
  for (const it of items) {
    let code = it.supplierProductCode, stockId = it.supplierStockId;
    if (!code || !stockId) {
      const [product] = await db.select().from(schema.products).where(eq(schema.products.id, it.productId));
      const typeId = Number(/\/item\/(\d+)/.exec(product?.sourceUrl ?? "")?.[1]);
      if (!product || !typeId) throw new HicustomError(`「${it.name}」不是 HiCustom 的商品，無法自動送單`);
      const [design] = it.designId ? await db.select().from(schema.designs).where(eq(schema.designs.id, it.designId)) : [];
      if (!design) throw new HicustomError(`「${it.name}」沒有線上排版的設計檔（客戶選擇稍後提供稿件或自行上傳），請到 HiCustom 後台手動處理`);
      const [hc, info, positions] = await Promise.all([
        hcDesignOf(product.sku), productTypeInfo(typeId),
        db.select().from(schema.printPositions).where(eq(schema.printPositions.productId, product.id)).orderBy(asc(schema.printPositions.sort), asc(schema.printPositions.id)),
      ]);
      if (!hc) throw new HicustomError(`「${it.name}」缺少供應商的排版資料`);
      // 顏色：先比色碼，再比順序；尺寸：比順序
      const colors = (product.colors ?? []) as { name: string; hex: string }[], sizes = (product.sizes ?? []) as string[];
      const ci = originalOption(colors.map((c) => c.name), it.colorName), hex = (colors[ci]?.hex ?? "").replace("#", "").toLowerCase();
      const colorId = (hc.colors.find((c) => c.hex && c.hex.toLowerCase() === hex) ?? hc.colors[ci] ?? hc.colors[0])?.id ?? info.colors[0]?.id;
      const si = originalOption(sizes, it.sizeName), sizeId = (info.sizes[si] ?? info.sizes[0])?.id;
      const stock = info.stock_info.find((s) => s.color_id === colorId && s.size_id === sizeId) ?? (info.stock_info.length === 1 ? info.stock_info[0] : undefined);
      if (!stock) throw new HicustomError(`「${it.name}」找不到對應的款式（${it.colorName ?? ""} ${it.sizeName ?? ""}）`);
      const cfgs: SynthCfg[] = [];
      for (const [posCode, d] of Object.entries(design.data)) {
        const idx = positions.findIndex((p) => p.code === posCode), view = hc.views[idx];
        if (!view || !d.printUrl) continue;
        const file = await readSiteFile(d.printUrl);
        if (!file) throw new HicustomError(`「${it.name}」的印刷檔讀取失敗（${posCode}）`);
        const area = info.product_description?.print_areas?.find((a) => a.id === view.id);
        const small = await shrinkPrintFile(file, { width: Math.ceil(view.pa.pxW), height: Math.ceil(view.pa.pxH) });
        console.log(`[supplier] ${order.orderNo} ${posCode}: print file ${(file.length / 1048576).toFixed(1)}MB -> ${small.ext} ${(small.data.length / 1048576).toFixed(1)}MB`);
        const gallery = await uploadGallery(small.data, `${order.orderNo}-${it.id}-${posCode}.${small.ext}`, `${order.orderNo}-${it.id}-${posCode}`, small.type);
        // 印刷檔與供應商的印刷區同比例：放在原點、寬高等於印刷區，就會剛好填滿
        cfgs.push({ view_id: view.id, gallery_code: gallery, width: area?.width ?? Math.ceil(view.pa.pxW), height: area?.height ?? Math.ceil(view.pa.pxH), top_x: 0, top_y: 0 });
      }
      if (!cfgs.length) throw new HicustomError(`「${it.name}」沒有可用的印刷檔`);
      code = await synthesizeProduct(typeId, colorId ?? null, cfgs, `${order.orderNo}-${it.id}`);
      stockId = stock.id;
      await db.update(schema.orderItems).set({ supplierProductCode: code, supplierStockId: stockId }).where(eq(schema.orderItems.id, it.id));
    }
    lines.push({ product_code: code, stock_item_id: stockId, qty: it.qty, out_item_id: `${order.orderNo}-${it.id}`, ...(overseas ? {} : { price: it.unitPrice, total: it.lineTotal }), product_name: it.name });
  }
  return lines;
}

/**
 * 合併送單：同一位客人、同一個收件地址的幾張已付款訂單，在 HiCustom 合成一張訂單（只算一次運費）。
 * 每張訂單都記上同一個 HiCustom 訂單編號，之後同步狀態、物流單號會一起更新。回傳結果說明。
 */
export async function sendMergedToSupplier(orderNos: string[], opts: { logistics?: string } = {}): Promise<{ ok: boolean; message: string }> {
  const nos = [...new Set(orderNos.map((x) => x.trim().toUpperCase()).filter(Boolean))];
  if (nos.length < 2) return { ok: false, message: "至少要兩張訂單才能合併" };
  const rows = await db.select().from(schema.orders).where(inArray(schema.orders.orderNo, nos));
  const orders = nos.map((n) => rows.find((r) => r.orderNo === n));
  const missing = nos.filter((_, i) => !orders[i]);
  if (missing.length) return { ok: false, message: `找不到訂單：${missing.join("、")}` };
  const list = orders as OrderRow[];
  // 已經送過、但在 HiCustom 是錯誤單（未付款、不會生產，例如物流方式不可用）的訂單也可以合併；舊的錯誤單要到 HiCustom 後台刪除
  const replaceable = (o: OrderRow) => !o.supplierOrderId || o.supplierStatus === -1;
  const bad = list.filter((o) => !o.paid || o.status === "cancelled" || !replaceable(o));
  if (bad.length) return { ok: false, message: `這些訂單還沒付款、已取消，或已經在 HiCustom 建立正常訂單：${bad.map((o) => o.orderNo).join("、")}` };
  const oldIds = [...new Set(list.map((o) => o.supplierOrderId).filter((x): x is string => !!x))];
  const norm = (o: OrderRow) => [o.country, o.region, o.city, o.address, o.postcode, o.contactName, o.recipientIdNo, o.company].map((x) => (x ?? "").toLowerCase().replace(/[\s,.，。#-]/g, "")).join("|");
  const diff = list.filter((o) => norm(o) !== norm(list[0]));
  if (diff.length) return { ok: false, message: `收件人或地址和 ${list[0].orderNo} 不同，不能合併：${diff.map((o) => o.orderNo).join("、")}` };
  const cfg = hicustomConfig();
  if (!cfg?.storeId) return { ok: false, message: "尚未設定 HiCustom 憑證或店鋪編號" };
  const first = list[0], overseas = first.country !== "TW";
  const addr = overseas ? { region: first.region || first.city || "", city: first.city || "", street: first.address, postcode: first.postcode ?? "" } : parseTwAddress(first.address, first.postcode);
  const zip = first.postcode || addr?.postcode;
  if (!addr || !zip) return { ok: false, message: `${first.orderNo} 的地址或郵遞區號不完整，請先在後台補上` };
  for (const o of list) await note(o.id, CLAIM);
  try {
    const lines: Record<string, unknown>[] = [];
    for (const o of list) lines.push(...(await itemLines(o, overseas)));
    const fmt = (ts: number) => new Date((ts + 8 * 3600) * 1000).toISOString().slice(0, 19).replace("T", " ");
    const logistics = (opts.logistics ?? "").trim().slice(0, 60) || nextLogistics(overseas ? first.country : null, []) || "";
    const sum = (f: (o: OrderRow) => number) => Math.round(list.reduce((a, o) => a + f(o), 0) * 100) / 100;
    const remark = noEmoji(`合併訂單：${list.map((o) => o.orderNo).join("、")}${list.some((o) => o.note) ? `；${list.map((o) => o.note).filter(Boolean).join("；")}` : ""}`).slice(0, 200);
    const res = await createOrder({
      ...(logistics ? { logistics_company_name: logistics } : {}),
      order_items: lines, out_order_id: `${first.orderNo}-M${(first.supplierAttempts ?? 0) + 1}`, store_id: cfg.storeId, ...(overseas ? {} : { currency_code: 11 }), remark,
      order_time: fmt(first.createdAt), payment_time: fmt(first.createdAt), ...(overseas ? {} : { subtotal: sum((o) => o.goodsTotal + o.printTotal), shipping_amount: sum((o) => o.shippingFee), grand_total: sum((o) => o.total) }),
      address: { country: first.country, region: addr.region, city: addr.city, area: "", street: addr.street, postcode: zip, mobile_phone: overseas ? first.contactPhone.replace(/\s/g, "") : localPhone(first.contactPhone, "+886"), firstname: overseas ? noEmoji(first.contactName).trim() : recipientName(noEmoji(first.contactName), first.recipientIdNo, noEmoji(first.company)), lastname: "", email: first.contactEmail },
    });
    const cost = res.platform_grand_total ? `¥${res.platform_grand_total}（貨款 ¥${res.platform_subtotal}＋運費 ¥${res.platform_shipping_amount}，${list.length} 張合併）` : null;
    const old = oldIds.length ? `；之前的錯誤單 ${oldIds.join("、")} 請到 HiCustom 後台刪除，以免重複` : "";
    const msg = (noLogisticsNote((res.error_msg || "").replace(/<br\s*\/?>/g, "；")) || `已和 ${list.map((o) => o.orderNo).join("、")} 合併成一張 HiCustom 訂單，請到 HiCustom 後台完成付款後才會開始生產`) + old;
    for (const o of list) {
      await db.update(schema.orders).set({ supplierOrderId: res.order_id, supplierStatus: res.status, supplierSyncedAt: now(), supplierAttempts: (o.supplierAttempts ?? 0) + 1, supplierLogisticsTried: logistics ? [logistics] : [], supplierCost: cost, supplierNote: msg }).where(eq(schema.orders.id, o.id));
    }
    console.log(`[supplier] merged ${list.map((o) => o.orderNo).join(",")} -> ${res.order_id} status=${res.status} ${cost ?? ""} ${res.error_msg ?? ""}`);
    return { ok: true, message: `已合併送出：HiCustom 訂單 ${res.order_id}。${msg}` };
  } catch (e) {
    const m = e instanceof HicustomError ? e.message : `合併送單失敗：${(e as Error).message}`;
    for (const o of list) await note(o.id, m);
    console.error(`[supplier] merge failed ${nos.join(",")}: ${m}`);
    return { ok: false, message: m };
  }
}

/** 依序取還沒試過的物流方式 */
export function logisticsList(country: string | null): string[] {
  const raw = (country ? process.env[`HICUSTOM_LOGISTICS_${country}`] : process.env.HICUSTOM_LOGISTICS) ?? "";
  return raw.split(/[,，\n]/).map((x) => x.trim()).filter(Boolean);
}
const nextLogistics = (country: string | null, tried: string[]) => logisticsList(country).find((x) => !tried.includes(x));
const NO_LOGISTICS = /物流方式不可用/;
/**
 * HiCustom 回「物流方式不可用」時不再自動換物流重新建單：
 * 這個錯誤常常幾秒後就自己消失、原本的單照常扣款排產，自動重建會變成同一張訂單在 HiCustom 有好幾張、重複生產
 * （G20261209260829 就因此多出 -2、-3 兩張）。改成在備註提醒到 HiCustom 後台處理原本那張單。
 */
const noLogisticsNote = (note: string) => NO_LOGISTICS.test(note) ? `${note}（請到 HiCustom 後台把這張單改用可用的物流方式後付款；不要重新送單，以免重複建單）` : note;

/** 向 HiCustom 查詢這張訂單的狀態與物流單號，並回寫到本站訂單 */
export async function syncOrderFromSupplier(id: number, opts: { manual?: boolean } = {}): Promise<"ok" | "rate" | "fail" | undefined> {
  const [order] = await db.select().from(schema.orders).where(eq(schema.orders.id, id));
  if (!order?.supplierOrderId) return;
  try {
    // HiCustom 限制查詢頻率：後台手動按的等幾秒再試一次（定時同步由外層放慢、等待）
    const res = await getOrder(order.supplierOrderId).catch(async (e) => {
      if (!opts.manual || !isRateLimit(e)) throw e;
      await new Promise((r) => setTimeout(r, 8000));
      return getOrder(order.supplierOrderId!);
    });
    const track = res.logistic_info?.shipping_track_number || res.logistic_info?.channel_tracking_number || "";
    // 供應商確認生產／發貨後，同步推進本站的訂單狀態（不會往回退）
    let status = order.status;
    if (res.status === 9 && ["reviewing", "in_production", "pending_payment"].includes(status)) status = "shipped";
    else if ([5, 8].includes(res.status) && status === "reviewing") status = "in_production";
    await db.update(schema.orders).set({
      supplierStatus: res.status, supplierSyncedAt: now(), status, trackingNo: track || order.trackingNo, trackingCarrier: res.logistic_info?.logistics_company_name?.trim().slice(0, 80) || order.trackingCarrier,
      supplierCost: res.platform_grand_total ? `¥${res.platform_grand_total}（貨款 ¥${res.platform_subtotal}＋運費 ¥${res.platform_shipping_amount}）` : order.supplierCost,
      supplierNote: noLogisticsNote((res.error_msg || "").replace(/<br\s*\/?>/g, "；")) || `${HC_STATUS[res.status] ?? res.status}${res.logistic_info?.logistics_company_name ? `・${res.logistic_info.logistics_company_name}` : ""}`,
    }).where(eq(schema.orders.id, id));
    return "ok";
  } catch (e) {
    // 被限制頻率不是訂單有問題：定時同步就保留原本的狀態，下一輪再查；後台手動按的才提示稍後再試
    if (isRateLimit(e)) {
      if (opts.manual) await note(id, "同步失敗：HiCustom 暫時限制查詢次數，請過 1～2 分鐘再按一次「同步狀態」");
      return "rate";
    }
    await note(id, `同步失敗：${(e as Error).message}`);
    return "fail";
  }
}

/** 每一輪最多逐張查幾張明細（其餘下一輪再查） */
const MAX_DETAIL_SYNC = 25;

/** 定時工作：同步所有已送單、還沒結束的訂單（物流單號、生產與出貨狀態） */
export async function syncAllFromSupplier() {
  if (!hicustomConfig()) return 0;
  const rows = await db.select({ id: schema.orders.id, supplierOrderId: schema.orders.supplierOrderId, supplierStatus: schema.orders.supplierStatus, status: schema.orders.status, trackingNo: schema.orders.trackingNo, supplierNote: schema.orders.supplierNote })
    .from(schema.orders)
    .where(and(isNotNull(schema.orders.supplierOrderId), inArray(schema.orders.status, ["pending_payment", "reviewing", "in_production", "shipped"])))
    .orderBy(asc(schema.orders.supplierSyncedAt));
  // 先用訂單列表一次拿到所有狀態（以前每 30 分鐘逐張查近百張明細，會被 HiCustom 限制頻率，畫面上就出現一堆「同步失敗」）
  const listed = await supplierStatuses().catch((e) => { console.error("[supplier] order list failed:", (e as Error).message); return null; });
  const failed = (n: string | null) => !!n?.startsWith("同步失敗");
  const need: typeof rows = [];
  let fromList = 0;
  for (const r of rows) {
    const st = listed?.get(r.supplierOrderId!);
    // 列表查不到、已發貨但還沒有物流單號、未付貨款／待編輯（要看錯誤原因）的才查明細
    if (st === undefined || (st === 9 && !r.trackingNo) || ((st === -1 || st === -2) && (st !== r.supplierStatus || failed(r.supplierNote)))) { need.push(r); continue; }
    if (st === r.supplierStatus && !failed(r.supplierNote)) continue;
    // 其他狀態改變（或上次同步失敗）直接用列表的狀態更新，不用查明細；本站訂單狀態只往前推進
    let status = r.status;
    if (st === 9 && ["reviewing", "in_production", "pending_payment"].includes(status)) status = "shipped";
    else if ([5, 8].includes(st) && status === "reviewing") status = "in_production";
    await db.update(schema.orders).set({ supplierStatus: st, status, supplierSyncedAt: now(), supplierNote: st === r.supplierStatus && !failed(r.supplierNote) ? r.supplierNote : (HC_STATUS[st] ?? String(st)) }).where(eq(schema.orders.id, r.id));
    fromList++;
  }
  // HiCustom 的查詢頻率限制很嚴：查完列表先停一下，明細之間也隔幾秒；被限制時等一分鐘再繼續，連續兩次才留到下一輪
  const sleep = (ms: number) => new Promise((res) => setTimeout(res, ms));
  let checked = 0, limited = 0;
  if (need.length) await sleep(15_000);
  for (const r of need.slice(0, MAX_DETAIL_SYNC)) {
    let res = await syncOrderFromSupplier(r.id);
    if (res === "rate") { await sleep(65_000); res = await syncOrderFromSupplier(r.id); }
    if (res === "rate") { limited++; console.error(`[supplier] HiCustom rate limit after ${checked} detail checks; the rest wait for the next run`); break; }
    checked++;
    await sleep(5_000);
  }
  console.log(`[supplier] sync: ${rows.length} open, list ${listed ? `ok (${listed.size})` : "failed"}, updated from list ${fromList}, ${need.length} need details, checked ${checked}${limited ? ", rate-limited" : ""}`);
  return checked + fromList;
}

/** 定時工作的補救：客戶已付款、但自動送單當下沒送出去（例如服務剛好重啟）的訂單，再送一次。已記錄失敗原因的不重送，交給人工處理 */
export async function sendPendingToSupplier() {
  if (!hicustomConfig()?.storeId) return 0;
  const rows = await db.select({ id: schema.orders.id }).from(schema.orders)
    .where(and(eq(schema.orders.paid, true), isNull(schema.orders.supplierOrderId), isNull(schema.orders.supplierNote), eq(schema.orders.status, "reviewing")));
  for (const r of rows) await sendOrderToSupplier(r.id);
  const n = rows.length + (await retryNetworkFailures());
  // 已付款但還沒送出去的訂單記在 log（只有單號、狀態與原因，不含個資），方便查是哪一張、為什麼
  const stuck = await db.select({ orderNo: schema.orders.orderNo, status: schema.orders.status, note: schema.orders.supplierNote }).from(schema.orders)
    .where(and(eq(schema.orders.paid, true), eq(schema.orders.isTest, false), ne(schema.orders.status, "cancelled"), isNull(schema.orders.supplierOrderId)));
  if (stuck.length) console.log(`[supplier] paid but not sent: ${stuck.map((o) => `${o.orderNo}（${o.status}）${o.note ? `：${o.note.slice(0, 120)}` : ""}`).join("；")}`);
  return n;
}

/**
 * 連不上 HiCustom（逾時、網路斷線）或 HiCustom 回「请求失败」「超出当前接口请求频率」（限流）是暫時性的：
 * 每次定時工作自動再送一次（先找 HiCustom 有沒有其實已建立的單，有就接上不重建），最多 6 次，
 * 每次失敗會在原因後面記「已自動重試 n 次」；超過次數就留給人工按「送到 HiCustom」。
 */
// HiCustom 回應異常（5xx）是對方伺服器暫時出錯（例如 502），一樣自動重試（重試前會先查 HiCustom 有沒有這張單，不會重複建立）
const NETWORK = /^(連不上 HiCustom|请求失败|超出当前接口请求频率|HiCustom 回應異常（5\d\d）)/;
const MAX_AUTO_RETRY = 6;
export const retriesOf = (note: string | null) => Number(/已自動重試 (\d+) 次/.exec(note ?? "")?.[1] ?? 0);
async function retryNetworkFailures() {
  const rows = await db.select({ id: schema.orders.id, note: schema.orders.supplierNote, syncedAt: schema.orders.supplierSyncedAt }).from(schema.orders)
    .where(and(eq(schema.orders.paid, true), isNull(schema.orders.supplierOrderId), eq(schema.orders.status, "reviewing")));
  let n = 0;
  for (const r of rows) {
    // 卡在「送單處理中…」超過 30 分鐘：送到一半服務重啟或斷線，標記沒清掉，也當成可重送
    const stuck = r.note === CLAIM && now() - (r.syncedAt ?? 0) > 30 * 60;
    if ((!NETWORK.test(r.note ?? "") && !stuck) || retriesOf(r.note) >= MAX_AUTO_RETRY || now() - (r.syncedAt ?? 0) < 20 * 60) continue;
    const tries = retriesOf(r.note) + 1;
    // 建立訂單時斷線，HiCustom 可能其實已經收到：先找有沒有這張訂單（沒取消的），有就直接接上，不重複建立
    const [o] = await db.select({ orderNo: schema.orders.orderNo }).from(schema.orders).where(eq(schema.orders.id, r.id));
    const hit = o ? (await recentOrders().catch(() => [])).find((x) => x.status !== 7 && (x.out_order_id === o.orderNo || x.out_order_id?.startsWith(`${o.orderNo}-`))) : undefined;
    if (hit) {
      await db.update(schema.orders).set({ supplierOrderId: hit.order_id, supplierStatus: hit.status, supplierNote: null, supplierSyncedAt: now() }).where(eq(schema.orders.id, r.id));
      console.log(`[supplier] ${o!.orderNo}: found existing HiCustom order ${hit.order_id} (${hit.out_order_id}); not re-created`);
      await syncOrderFromSupplier(r.id);
      n++;
      continue;
    }
    await db.update(schema.orders).set({ supplierNote: null }).where(eq(schema.orders.id, r.id));
    await sendOrderToSupplier(r.id);
    const [after] = await db.select({ note: schema.orders.supplierNote, sent: schema.orders.supplierOrderId }).from(schema.orders).where(eq(schema.orders.id, r.id));
    if (!after?.sent && NETWORK.test(after?.note ?? "")) await note(r.id, `${(after!.note ?? "").replace(/（已自動重試 \d+ 次）$/, "")}（已自動重試 ${tries} 次）`);
    n++;
  }
  return n;
}
