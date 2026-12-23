import "server-only";
import { promises as fs } from "fs";
import path from "path";
import { gunzipSync } from "zlib";
import { readStored } from "./storage";

/**
 * 供應商 HiCustom 開放平台 API（https://api.hicustom.com）。
 * 憑證放在環境變數：HICUSTOM_APP_KEY / HICUSTOM_APP_SECRET / HICUSTOM_STORE_ID。
 * 流程：上傳印刷圖 → 自動合成定製產品 → 建立訂單（建立後需到 HiCustom 後台付款才會生產）→ 查詢狀態與物流單號。
 */
const BASE = "https://api.hicustom.com";

export function hicustomConfig() {
  const appKey = process.env.HICUSTOM_APP_KEY?.trim(), appSecret = process.env.HICUSTOM_APP_SECRET?.trim(), storeId = Number(process.env.HICUSTOM_STORE_ID);
  return appKey && appSecret ? { appKey, appSecret, storeId: Number.isFinite(storeId) && storeId > 0 ? storeId : null } : null;
}
export const hicustomEnabled = () => !!hicustomConfig();

export class HicustomError extends Error {
  /** network：連線中斷或逾時（沒有收到 HiCustom 的回應） */
  constructor(message: string, public code?: number, public network = false) { super(message); }
}

let token: { value: string; expires: number } | null = null;
async function accessToken(): Promise<string> {
  const cfg = hicustomConfig();
  if (!cfg) throw new HicustomError("尚未設定 HiCustom 憑證");
  if (token && token.expires > Date.now() + 60_000) return token.value;
  const r = await fetch(`${BASE}/oauth/token?app_key=${encodeURIComponent(cfg.appKey)}&app_secret=${encodeURIComponent(cfg.appSecret)}`, { cache: "no-store" });
  const j = await r.json().catch(() => null);
  if (!j || j.code !== 200) throw new HicustomError(`HiCustom 授權失敗：${j?.msg ?? r.status}`, j?.code);
  token = { value: j.data.access_token, expires: Date.now() + (Number(j.data.expires_in) || 7200) * 1000 };
  return token.value;
}

async function call<T>(method: "GET" | "POST", pathname: string, opts: { query?: Record<string, string | number>; form?: Record<string, string>; multipart?: FormData } = {}): Promise<T> {
  const q = new URLSearchParams({ access_token: await accessToken() });
  for (const [k, v] of Object.entries(opts.query ?? {})) q.set(k, String(v));
  const init: RequestInit = { method, cache: "no-store" };
  if (opts.multipart) init.body = opts.multipart;
  else if (opts.form) { init.body = new URLSearchParams(opts.form); init.headers = { "Content-Type": "application/x-www-form-urlencoded" }; }
  let r: Response | null = null, lastErr: unknown;
  // 只有「讀取」在這裡重試；上傳圖片由 uploadGallery 自己重試（會換較小的檔）；建立商品、建立訂單不重試，避免對方其實已經收到而重複建立
  const retryable = method === "GET";
  for (let attempt = 0; attempt < (retryable ? 2 : 1) && !r; attempt++) {
    try { r = await fetch(`${BASE}${pathname}?${q}`, { ...init, signal: AbortSignal.timeout(pathname === "/api/v1/gallery" ? 290_000 : 240_000) }); }
    catch (e) { lastErr = e; }
  }
  if (!r) {
    const cause = (lastErr as { cause?: { code?: string } })?.cause?.code;
    throw new HicustomError(`連不上 HiCustom（${pathname.split("/").pop()}）：${(lastErr as Error)?.message ?? "逾時"}${cause ? ` ${cause}` : ""}`, undefined, true);
  }
  const text = await r.text();
  let j: { code?: number; msg?: string; data?: T } | null = null;
  try { j = JSON.parse(text); } catch { /* 非 JSON 代表路徑或服務異常 */ }
  if (!j) throw new HicustomError(`HiCustom 回應異常（${r.status}）`);
  if (j.code !== 200) {
    // HiCustom 常只回「请求失败」：加上是哪一步（gallery 上傳圖、product 合成商品、order 建立訂單）與代碼，方便判斷
    const step = pathname.replace(/^\/api\/v1\//, "").split("/")[0];
    if (method === "POST") console.error(`[hicustom] ${step} failed`, j.code, (j.msg ?? "").slice(0, 200), text.slice(0, 500));
    throw new HicustomError(`${j.msg || "HiCustom 錯誤"}（${step}，代碼 ${j.code ?? r.status}）`, j.code);
  }
  return j.data as T;
}

export type ProductTypeInfo = {
  id: number; cn_name: string;
  colors: { id: number; name: string; tone1: string }[];
  sizes: { id: number; name: string }[];
  stock_info: { id: number; color_id: number; size_id: number }[];
  product_description?: { print_areas?: { id: number; name: string; width: number; height: number }[] };
};
export const productTypeInfo = (id: number) => call<ProductTypeInfo>("GET", `/api/v1/product-type/${id}`);

/** 上傳一張印刷圖到圖庫，回傳圖片編碼 */
/**
 * 上傳前把印刷檔縮小（HiCustom 在中國，從主機上傳大檔很慢，十幾 MB 的 PNG 常常逾時）：
 *  1. 比供應商印刷區還大的圖，縮到印刷區的像素大小（對方本來就會縮成這個大小，畫質不變）
 *  2. 整面不透明的圖（滿版設計）轉成高品質 JPEG，檔案通常只剩原本的一兩成
 *  3. 有透明區域的圖維持 PNG（透明處不能變成白色），但用最高壓縮重新存檔（瀏覽器輸出的 PNG 幾乎沒壓縮）
 */
/** 上傳 HiCustom 的印刷檔上限（實測 6MB 可以、22MB 會被斷線） */
const MAX_UPLOAD = 15 * 1024 * 1024;

export async function shrinkPrintFile(data: Buffer, target?: { width: number; height: number }): Promise<{ data: Buffer; ext: "png" | "jpg"; type: string }> {
  const keep = { data, ext: "png" as const, type: "image/png" };
  try {
    const sharp = (await import("sharp")).default;
    const meta = await sharp(data, { limitInputPixels: false }).metadata();
    const W = meta.width ?? 0, H = meta.height ?? 0;
    const tw = target && target.width > 0 ? Math.round(target.width) : 0, th = target && target.height > 0 ? Math.round(target.height) : 0;
    const resize = tw && th && W > tw * 1.02 ? { width: tw, height: th, fit: "fill" as const } : null;
    if (!resize && data.length < 3 * 1024 * 1024) return keep;
    const base = () => { const img = sharp(data, { limitInputPixels: false }); return resize ? img.resize(resize) : img; };
    const stats = await sharp(data, { limitInputPixels: false }).stats();
    const alpha = stats.channels.length === 4 ? stats.channels[3] : null;
    // 平均不透明度接近 100% 才算整面不透明（邊緣少量反鋸齒的半透明像素不算）
    if (!alpha || alpha.mean >= 254) {
      const jpg = await base().flatten({ background: "#ffffff" }).jpeg({ quality: 93, chromaSubsampling: "4:4:4" }).toBuffer();
      if (jpg.length < data.length || resize) return { data: jpg, ext: "jpg", type: "image/jpeg" };
    }
    let png = await base().png({ compressionLevel: 9, adaptiveFiltering: true, effort: 10 }).toBuffer();
    // 有透明的大圖（例如整面印的毛毯）壓完仍可能有 20MB 以上，HiCustom 收不下會直接斷線（fetch failed）：
    // 等比例縮小到 15MB 以內（最多三次）。大尺寸布品縮小後解析度仍足夠印刷
    let w = resize ? tw : W, h = resize ? th : H;
    for (let i = 0; i < 3 && png.length > MAX_UPLOAD && w > 2000; i++) {
      const k = Math.sqrt((MAX_UPLOAD * 0.9) / png.length);
      w = Math.round(w * k); h = Math.round(h * k);
      png = await sharp(data, { limitInputPixels: false }).resize({ width: w, height: h, fit: "fill" }).png({ compressionLevel: 9, adaptiveFiltering: true, effort: 10 }).toBuffer();
    }
    return png.length < data.length || resize ? { data: png, ext: "png", type: "image/png" } : keep;
  } catch (e) {
    console.error("[hicustom] shrink failed, uploading original", e);
    return keep;
  }
}

export async function uploadGallery(data: Buffer, filename: string, externalId: string, type = "image/png") {
  let body = data, last: unknown;
  // 剛剛才確認這麼大的檔傳不過去：同一張訂單的其他面直接從縮小的檔開始，不用每一面都再等 5 分鐘
  const known = Date.now() < dropped.until && data.length >= dropped.size;
  for (const max of known ? RETRY_SIZES : [Infinity, ...RETRY_SIZES]) {
    // 檔案太大在 5 分鐘內傳不完會斷線：原檔傳不過去時，改傳縮小後的檔（合成時寬高固定等於印刷區，位置不受影響）
    if (max !== Infinity) body = await fitBytes(data, type, max);
    try {
      const fd = new FormData();
      fd.set("image", new Blob([new Uint8Array(body)], { type }), filename);
      fd.set("external_id", externalId.slice(0, 60));
      fd.set("cn_name", externalId.slice(0, 60));
      const code = (await call<{ code: string }>("POST", "/api/v1/gallery", { multipart: fd })).code;
      if (body !== data && !known) dropped = { size: data.length, until: Date.now() + 2 * 3600_000 };
      return code;
    } catch (e) {
      last = e;
      if (!(e instanceof HicustomError && e.network)) throw e;
      console.error(`[hicustom] upload ${filename} ${(body.length / 1048576).toFixed(1)}MB dropped: ${e.message}`);
    }
  }
  throw last;
}

/** 原檔上傳斷線後，依序改傳的檔案大小上限（實測 6MB 傳得過、8.9MB 會超過 5 分鐘） */
const RETRY_SIZES = [5 * 1024 * 1024, 3 * 1024 * 1024];
let dropped = { size: Infinity, until: 0 };

/** 把圖等比例縮到指定檔案大小以內（本來就夠小的原樣回傳） */
export async function fitBytes(data: Buffer, type: string, max: number): Promise<Buffer> {
  if (data.length <= max) return data;
  const sharp = (await import("sharp")).default;
  const meta = await sharp(data, { limitInputPixels: false }).metadata();
  let w = meta.width ?? 0, h = meta.height ?? 0, out = data;
  for (let i = 0; i < 4 && out.length > max && w && h; i++) {
    const k = Math.sqrt((max * 0.92) / out.length);
    w = Math.max(1, Math.round(w * k)); h = Math.max(1, Math.round(h * k));
    const img = sharp(data, { limitInputPixels: false }).resize({ width: w, height: h, fit: "fill" });
    out = await (type === "image/jpeg" ? img.jpeg({ quality: 93, chromaSubsampling: "4:4:4" }) : img.png({ compressionLevel: 9, adaptiveFiltering: true, effort: 10 })).toBuffer();
  }
  return out;
}

export type SynthCfg = { view_id: number; gallery_code: string; width: number; height: number; top_x: number; top_y: number };
/** 自動合成定製產品，回傳定製產品編碼 */
export async function synthesizeProduct(productTypeId: number, colorId: number | null, cfgs: SynthCfg[], externalId: string) {
  const form: Record<string, string> = { product_type_id: String(productTypeId), external_id: externalId.slice(0, 60), cfgs: JSON.stringify(cfgs.map((c) => ({ ...c, view_id: String(c.view_id), width: String(c.width), height: String(c.height), top_x: String(c.top_x), top_y: String(c.top_y) }))) };
  if (colorId) form.default_color_id = String(colorId);
  if (cfgs[0]) form.default_view_id = String(cfgs[0].view_id);
  return (await call<{ code: string }>("POST", "/api/v1/product", { form })).code;
}

export type HcOrder = {
  order_id: string; out_order_id: string; status: number; error_msg?: string; platform_grand_total?: string; platform_subtotal?: string; platform_shipping_amount?: string;
  logistic_info?: { shipping_track_number?: string; logistics_company_name?: string; channel_tracking_number?: string; shipping_time?: string };
};
export const createOrder = (order: Record<string, unknown>) => call<HcOrder>("POST", "/api/v1/order", { form: { order: JSON.stringify(order) } });
export const getOrder = (orderId: string) => call<HcOrder>("GET", `/api/v1/order/${encodeURIComponent(orderId)}`);
/** HiCustom 限制查詢頻率時回的代碼（超出当前接口请求频率） */
export const HC_RATE_LIMIT = 2004;
export const isRateLimit = (e: unknown) => e instanceof HicustomError && e.code === HC_RATE_LIMIT;

/** 用訂單列表一次拿到很多張訂單的狀態（列表沒有物流資訊）；比逐張查明細省很多次請求，不會被限制頻率 */
export async function supplierStatuses(maxPages = 40): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  for (let page = 1; page <= maxPages; page++) {
    const d = await call<{ data?: { order_id?: string; status?: number }[]; last_page?: number }>("GET", "/api/v1/order/list", { query: { page, limit: 100, per_page: 100 } });
    for (const o of d?.data ?? []) if (o.order_id && typeof o.status === "number") out.set(o.order_id, o.status);
    if (!d?.data?.length || page >= (d.last_page ?? 1)) break;
    await new Promise((r) => setTimeout(r, 700));
  }
  return out;
}

/** 最近的供應商訂單（找「其實已經建立、但當下沒收到回應」的單） */
export async function recentOrders(pageSize = 50): Promise<(HcOrder & { created?: string })[]> {
  const d = await call<unknown>("GET", "/api/v1/orders", { query: { page: 1, limit: pageSize, page_size: pageSize } });
  const o = d as { list?: unknown; items?: unknown; data?: unknown } | null;
  const arr = Array.isArray(d) ? d : Array.isArray(o?.list) ? o.list : Array.isArray(o?.items) ? o.items : Array.isArray(o?.data) ? o.data : [];
  return arr as (HcOrder & { created?: string })[];
}

/** HiCustom 訂單狀態的中文說明 */
export const HC_STATUS: Record<number, string> = { [-2]: "待編輯（資料不完整）", [-1]: "未付貨款", 3: "已付貨款", 5: "排單中", 8: "確認生產", 9: "已發貨", 7: "已取消" };

export { parseTwAddress } from "./tw-address";

/** 供應商排版資料（catalog/hc-design）：顏色與印刷面的 ID */
export async function hcDesignOf(sku: string): Promise<{ views: { id: number; name: string; pa: { pxW: number; pxH: number } }[]; colors: { id: number; name: string; hex: string }[] } | null> {
  try {
    const code = sku.toUpperCase().replace(/^HC-/, "");
    return JSON.parse(gunzipSync(await fs.readFile(path.join(process.cwd(), "catalog", "hc-design", `${code}.json.gz`))).toString("utf8"));
  } catch { return null; }
}

/** 讀取本站儲存的檔案（/files/...） */
export async function readSiteFile(url: string): Promise<Buffer | null> {
  const m = /^\/files\/(.+)$/.exec(url);
  if (!m) return null;
  const hit = await readStored(m[1].split("/").map(decodeURIComponent));
  return hit?.data ?? null;
}
