import { mkdir, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";

/**
 * 新版情境封面的 JPG 版：/lifestyle/v2/{SKU}.jpg?v=雜湊。
 * Meta 目錄、Google Merchant 與社群分享用 JPG 比 webp 穩；網站頁面繼續用 webp（public/lifestyle/v2/{SKU}.webp 直接由靜態檔提供）。
 * 從 webp 轉成 1080×1080 JPG，轉好的檔案快取在暫存資料夾；網址帶內容雜湊，所以可以長期快取。
 */
const CACHE = path.join(os.tmpdir(), "kindmark-cover-jpg");

export async function GET(req: Request, { params }: { params: Promise<{ file: string }> }) {
  const m = /^(HC-[A-Z0-9]+)\.jpg$/.exec((await params).file);
  if (!m) return new Response("Not found", { status: 404 });
  const src = path.join(process.cwd(), "public", "lifestyle", "v2", `${m[1]}.webp`);
  let webp: Buffer;
  try { webp = await readFile(src); } catch { return new Response("Not found", { status: 404 }); }
  const v = new URL(req.url).searchParams.get("v") ?? "x";
  const out = path.join(CACHE, `${m[1]}-${v.replace(/[^0-9a-f]/gi, "").slice(0, 16)}.jpg`);
  let jpg: Buffer;
  try {
    jpg = await readFile(out);
  } catch {
    jpg = await sharp(webp).resize(1080, 1080, { fit: "cover" }).flatten({ background: "#ffffff" }).jpeg({ quality: 88, mozjpeg: true }).toBuffer();
    await mkdir(CACHE, { recursive: true }).then(() => writeFile(out, jpg)).catch(() => {});
  }
  return new Response(new Uint8Array(jpg), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=31536000, immutable" } });
}
