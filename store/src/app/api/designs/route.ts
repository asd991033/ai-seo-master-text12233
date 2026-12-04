import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getUser } from "@/lib/auth";
import { parseDataUrl, saveRandom } from "@/lib/storage";

const PNG = { "image/png": ".png" };
const PREVIEW = { "image/png": ".png", "image/jpeg": ".jpg" };
const MAX_BODY = 80 * 1024 * 1024;

type Incoming = {
  productId: number;
  preview?: string | null;
  source?: string;
  parentId?: string | null;
  positions: Record<string, { areaCode: string; json: unknown; pxPerMm: number; print: string | string[]; svg: string; mockup: string }>;
};

/** 大印刷檔在手機上是分成橫條傳上來的，這裡由上而下接回一張 PNG */
async function stitch(parts: Buffer[]): Promise<Buffer | null> {
  const sharp = (await import("sharp")).default;
  const metas = await Promise.all(parts.map((p) => sharp(p).metadata()));
  const width = metas[0]?.width;
  if (!width || metas.some((m) => m.width !== width || !m.height)) return null;
  let top = 0;
  const layers = parts.map((input, i) => { const l = { input, top, left: 0 }; top += metas[i].height!; return l; });
  return sharp({ create: { width, height: top, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } }, limitInputPixels: false }).composite(layers).png({ compressionLevel: 6 }).toBuffer();
}

/** 印刷檔的長寬比要和供應商的印刷區一致，否則送單後會被拉伸變形 */
async function ratioOk(data: Buffer, pxW: number | null, pxH: number | null) {
  if (!pxW || !pxH) return true;
  const m = await (await import("sharp")).default(data).metadata().catch(() => null);
  if (!m?.width || !m.height) return false;
  return Math.abs(m.width / m.height / (pxW / pxH) - 1) < 0.02;
}

/** 儲存線上排版結果：每個位置的可編輯 JSON、300dpi 印刷 PNG、向量 SVG、示意圖合成 */
export async function POST(req: Request) {
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) return NextResponse.json({ error: "設計檔過大" }, { status: 413 });
  const body = (await req.json().catch(() => null)) as Incoming | null;
  if (!body || typeof body.productId !== "number" || !body.positions || typeof body.positions !== "object") {
    return NextResponse.json({ error: "格式錯誤" }, { status: 400 });
  }
  const [product] = await db.select({ id: schema.products.id }).from(schema.products).where(and(eq(schema.products.id, body.productId), eq(schema.products.active, true)));
  if (!product) return NextResponse.json({ error: "商品不存在" }, { status: 404 });
  const positions = await db.select().from(schema.printPositions).where(eq(schema.printPositions.productId, product.id));

  const data: (typeof schema.designs.$inferInsert)["data"] = {};
  for (const [code, p] of Object.entries(body.positions)) {
    const pos = positions.find((x) => x.code === code);
    if (!pos) return NextResponse.json({ error: `未知的印刷位置 ${code}` }, { status: 400 });
    const raw = (Array.isArray(p.print) ? p.print : [p.print]).slice(0, 40).map((x) => parseDataUrl(String(x ?? ""), PNG));
    if (!raw.length || raw.some((x) => !x)) return NextResponse.json({ error: "印刷檔格式錯誤，請重新整理頁面後再存一次" }, { status: 400 });
    const print = raw.length === 1 ? raw[0]! : await stitch(raw.map((x) => x!.data)).then((data) => (data ? { ext: ".png", data } : null)).catch(() => null);
    if (!print) return NextResponse.json({ error: "印刷檔合併失敗，請重新整理頁面後再存一次" }, { status: 400 });
    if (!(await ratioOk(print.data, pos.pxW, pos.pxH))) return NextResponse.json({ error: "印刷檔尺寸異常，請重新整理頁面後再存一次" }, { status: 400 });
    const mockup = parseDataUrl(String(p.mockup ?? ""), PREVIEW);
    const svg = typeof p.svg === "string" && p.svg.includes("<svg") ? p.svg : null;
    data[code] = {
      areaCode: String(p.areaCode),
      json: { pxPerMm: p.pxPerMm, canvas: p.json },
      printUrl: await saveRandom("designs", print.ext, print.data),
      svgUrl: svg ? await saveRandom("designs", ".svg", Buffer.from(svg, "utf8")) : null,
      mockupUrl: mockup ? await saveRandom("designs", mockup.ext, mockup.data) : null,
    };
  }
  if (!Object.keys(data).length) return NextResponse.json({ error: "設計內容是空的" }, { status: 400 });

  const preview = body.preview ? parseDataUrl(body.preview, PREVIEW) : null;
  const previewUrl = preview ? await saveRandom("designs", preview.ext, preview.data) : Object.values(data)[0].mockupUrl;
  const id = randomBytes(12).toString("hex");
  const user = await getUser();
  // 原稿必須存在且是同一件商品
  let parentId: string | null = null;
  if (typeof body.parentId === "string" && /^[0-9a-f]{24}$/.test(body.parentId)) {
    const [par] = await db.select({ id: schema.designs.id, productId: schema.designs.productId }).from(schema.designs).where(eq(schema.designs.id, body.parentId));
    if (par && par.productId === product.id) parentId = par.id;
  }
  await db.insert(schema.designs).values({ id, productId: product.id, userId: user?.id ?? null, data, previewUrl, source: body.source === "shopify" ? "shopify" : null, parentId });
  // 每一面的示意圖（線上客服的排版預覽會全部顯示）
  const mockups = Object.values(data).map((d) => d.mockupUrl).filter((u): u is string => !!u);
  return NextResponse.json({ id, previewUrl, mockups });
}
