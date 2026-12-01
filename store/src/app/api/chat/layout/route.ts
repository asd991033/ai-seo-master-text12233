import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";

/**
 * 線上客服排版完成（或失敗）時，視窗回報結果，記到該段對話最近一則有排版的 AI 回覆上，
 * 讓後台的對話紀錄看得到 AI 排好的示意圖。只記設計編號，圖片由後台從設計稿資料讀取（不信任客戶端給的網址）
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { sessionId?: unknown; designId?: unknown; sku?: unknown; reason?: unknown } | null;
  const sid = typeof body?.sessionId === "string" && /^[\w-]{8,64}$/.test(body.sessionId) ? body.sessionId : null;
  if (!sid) return NextResponse.json({ error: "bad session" }, { status: 400 });
  const designId = typeof body?.designId === "string" && /^[\w-]{6,40}$/.test(body.designId) ? body.designId : null;
  const sku = typeof body?.sku === "string" ? body.sku.slice(0, 40) : "";
  const reason = typeof body?.reason === "string" ? body.reason.slice(0, 160) : "";
  if (designId) {
    const [d] = await db.select({ id: schema.designs.id }).from(schema.designs).where(eq(schema.designs.id, designId));
    if (!d) return NextResponse.json({ error: "no design" }, { status: 404 });
  }
  // 最近 15 分鐘內、用過 preview_layout 的 AI 回覆
  const since = Math.floor(Date.now() / 1000) - 15 * 60;
  const rows = await db.select().from(schema.chatLogs)
    .where(and(eq(schema.chatLogs.sessionId, sid), eq(schema.chatLogs.role, "assistant")))
    .orderBy(desc(schema.chatLogs.id)).limit(10);
  for (const r of rows) {
    if (r.createdAt < since) break;
    let meta: { tools?: string[]; layouts?: { designId?: string; sku?: string; failed?: string }[] } = {};
    try { meta = JSON.parse(r.meta ?? "{}"); } catch { /* 舊資料 */ }
    if (!meta.tools?.includes("preview_layout")) continue;
    const list = meta.layouts ?? [];
    if (designId && list.some((x) => x.designId === designId)) return NextResponse.json({ ok: true });
    if (list.length >= 6) return NextResponse.json({ ok: true });
    list.push(designId ? { designId, sku } : { sku, failed: reason || "failed" });
    await db.update(schema.chatLogs).set({ meta: JSON.stringify({ ...meta, layouts: list }) }).where(eq(schema.chatLogs.id, r.id));
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ ok: false });
}
