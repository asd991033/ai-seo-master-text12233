import "server-only";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { metaPixelId } from "@/lib/meta-server";

/**
 * 啟動時檢查追蹤設定（結果寫在伺服器日誌，不含金鑰）：
 *   Meta 轉換 API 權杖能不能讀取像素、GA4 Measurement Protocol 密鑰是否有效（用除錯端點，不會記錄資料），
 *   以及最近 6 天已付款訂單的轉換送出狀況。
 */
export async function checkTracking() {
  const out: string[] = [];
  const token = process.env.META_CAPI_TOKEN?.trim(), pixel = metaPixelId();
  if (!token) out.push("meta: 未設定 META_CAPI_TOKEN");
  else {
    try {
      const r = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(pixel)}?fields=name,last_fired_time&access_token=${encodeURIComponent(token)}`, { signal: AbortSignal.timeout(20_000) });
      const j = (await r.json()) as { name?: string; last_fired_time?: string; error?: { message?: string } };
      // 事件管理工具產生的轉換 API 權杖只能送事件、不能讀像素資料，回「Missing Permission」是正常的
      out.push(!j.error ? `meta: OK（像素 ${j.name ?? pixel}，最後觸發 ${j.last_fired_time ?? "?"}）` : /Missing Permission/i.test(j.error.message ?? "") ? "meta: 權杖已設定（轉換 API 專用權杖，無讀取權限屬正常；送出結果看下方 Meta 已送筆數）" : `meta: 權杖有問題：${j.error.message}`);
    } catch (e) { out.push(`meta: 連線失敗 ${(e as Error).message}`); }
  }
  const ga = process.env.GA_ID?.trim(), secret = process.env.GA_API_SECRET?.trim();
  if (!ga || !secret) out.push("ga: 未設定 GA_ID 或 GA_API_SECRET");
  else {
    try {
      const r = await fetch(`https://www.google-analytics.com/debug/mp/collect?measurement_id=${encodeURIComponent(ga)}&api_secret=${encodeURIComponent(secret)}`, {
        method: "POST", body: JSON.stringify({ client_id: "123.456", events: [{ name: "purchase", params: { transaction_id: "CHECK", value: 1, currency: "TWD" } }] }), signal: AbortSignal.timeout(20_000),
      });
      const j = (await r.json()) as { validationMessages?: { description?: string }[] };
      out.push(r.ok && !j.validationMessages?.length ? `ga: OK（${ga}）` : `ga: HTTP ${r.status} ${JSON.stringify(j.validationMessages ?? []).slice(0, 200)}`);
    } catch (e) { out.push(`ga: 連線失敗 ${(e as Error).message}`); }
  }
  const now = Math.floor(Date.now() / 1000), o = schema.orders;
  const [s] = await db.select({
    paid: sql<number>`count(*)`,
    noPaidAt: sql<number>`coalesce(sum(case when ${o.paidAt} is null then 1 end), 0)`,
    metaSent: sql<number>`coalesce(sum(case when ${o.metaSentAt} is not null then 1 end), 0)`,
    gaSent: sql<number>`coalesce(sum(case when ${o.trackedAt} is not null then 1 end), 0)`,
    gclid: sql<number>`coalesce(sum(case when ${o.gclid} is not null then 1 end), 0)`,
    noGa: sql<number>`coalesce(sum(case when ${o.gaClientId} is null then 1 end), 0)`,
  }).from(o).where(and(eq(o.paid, true), gt(o.createdAt, now - 6 * 86400)));
  out.push(`orders(6d): 已付款 ${s.paid}・沒有付款時間 ${s.noPaidAt}・Meta 已送 ${s.metaSent}・GA4 已送 ${s.gaSent}・有 Google 廣告點擊 ${s.gclid}・沒有 GA 用戶代碼 ${s.noGa}`);
  void isNull;
  return out;
}
