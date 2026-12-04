import "server-only";
import { saveRandom } from "@/lib/storage";

/** 上傳的照片：轉正方向、縮到長邊 1600 px、存成 WebP。不是圖片或太大的檔案略過 */
export async function savePhotos(entries: FormDataEntryValue[], dir: string, max: number): Promise<string[]> {
  const sharp = (await import("sharp")).default;
  const out: string[] = [];
  for (const f of entries) {
    if (out.length >= max) break;
    if (!(f instanceof File) || !f.size || f.size > 12 * 1024 * 1024 || !/^image\//.test(f.type)) continue;
    try {
      const data = await sharp(Buffer.from(await f.arrayBuffer()), { limitInputPixels: 60_000_000 }).rotate().resize(1600, 1600, { fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
      out.push(await saveRandom(dir, ".webp", data));
    } catch { /* 讀不了的圖片略過 */ }
  }
  return out;
}
