/** 站內可以直接連的頁面（其他站內連結要是工具給的才保留） */
const SAFE_PATH = /^\/(?:[a-z]{2}\/)?(?:products(?:\/[\w-]+)?|categories\/[\w-]+|faq|guide|about|contact|returns|shipping|privacy|terms|blog(?:\/[\w-]+)?|login|register|account|cart|checkout)?\/?(?:[?#][^\s)]*)?$/;

/**
 * 模型偶爾會自己編網址（例如假的付款連結）。只保留：工具結果裡出現過的網址、本站的一般頁面；
 * 其他連結只留文字。付款與訂單一律用下方的按鈕。
 */
export function cleanLinks(text: string, seen: string): string {
  const ok = (url: string) => seen.includes(url) || (url.startsWith("/") && SAFE_PATH.test(url));
  return text
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (all, label: string, url: string) => (ok(url) ? all : label))
    .replace(/(^|[\s(（])(https?:\/\/[^\s)）]+)/g, (all, pre: string, url: string) => (seen.includes(url) ? all : pre))
    .replace(/[ \t]+\n/g, "\n");
}
