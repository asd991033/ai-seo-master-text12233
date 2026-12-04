import { NextResponse } from "next/server";
import { gzipSync } from "node:zlib";
import { isTrLocale, trExport, trMissing, trReviewed, trStats, TR_LOCALES } from "@/lib/tr";
import { registerTrSources } from "@/lib/tr-sources";

export const dynamic = "force-dynamic";

/**
 * 翻譯狀態（公開資料：內容都是網站上本來就看得到的商品文字）
 *   /api/i18n                    各語系進度
 *   /api/i18n?l=ja&missing=1     該語系還沒翻譯的英文原文
 *   /api/i18n?l=ja&export=1      該語系全部翻譯（gzip JSON），人工整理後放進 catalog/i18n/
 */
export function GET(req: Request) {
  registerTrSources();
  const q = new URL(req.url).searchParams, l = q.get("l") ?? "";
  if (!l) return NextResponse.json({ locales: TR_LOCALES, stats: trStats() });
  if (!isTrLocale(l)) return NextResponse.json({ error: "unknown locale" }, { status: 400 });
  if (q.get("reviewed")) return new Response(gzipSync(JSON.stringify(trReviewed(l))), { headers: { "Content-Type": "application/gzip", "Cache-Control": "no-store" } });
  if (q.get("export")) return new Response(gzipSync(JSON.stringify(trExport(l))), { headers: { "Content-Type": "application/gzip", "Content-Disposition": `attachment; filename="${l}.json.gz"`, "Cache-Control": "no-store" } });
  const missing = trMissing(l);
  return NextResponse.json({ locale: l, missing: missing.length, items: q.get("missing") ? missing.slice(0, 5000) : undefined }, { headers: { "Cache-Control": "no-store" } });
}
