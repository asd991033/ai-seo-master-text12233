/**
 * 圖片縮圖：透過 Next.js 的圖片最佳化（/_next/image）依顯示尺寸縮小並轉成 WebP。
 * 只處理站內的商品圖、示意圖、已儲存設計的示意圖（/files/designs）與供應商 HiCustom 的圖片；其他網址（上傳檔、data:、SVG）原樣回傳。
 */
const LOCAL = /^\/(lifestyle|eg|brand|showcase|files\/designs)\/[^?#]+\.(?:jpe?g|png|webp)(?:\?v=[0-9a-f]{8})?$/i;
const REMOTE = /^https:\/\/(?:[a-z0-9-]+\.)*hicustom\.com\/[^?#]+\.(?:jpe?g|png|webp)$/i;
export const canOptimize = (src: string | null | undefined): src is string => !!src && (LOCAL.test(src) || REMOTE.test(src));

/** 寬度必須是 next.config 允許的尺寸之一 */
export type ImgW = 128 | 256 | 384 | 640 | 828 | 1080;
export const imgUrl = (src: string, w: ImgW) => (canOptimize(src) ? `/_next/image?url=${encodeURIComponent(src)}&w=${w}&q=75` : src);

/** 給 <img> 用的 src／srcSet；不能最佳化的網址只回傳原本的 src */
export function responsive(src: string, widths: ImgW[], fallback: ImgW = widths[widths.length - 1]) {
  if (!canOptimize(src)) return { src };
  return { src: imgUrl(src, fallback), srcSet: widths.map((w) => `${imgUrl(src, w)} ${w}w`).join(", ") };
}
