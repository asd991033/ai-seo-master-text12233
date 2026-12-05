/**
 * 搜尋結果的標題與說明長度控制（所有語系共用）。
 * 以「顯示寬度」計算：中日韓全形字算 2，其他算 1。Google 標題約 60、說明約 160 個半形寬度就會被截斷。
 * 標題後面還會自動接「｜Kindmark」（約 9），所以頁面標題本身控制在 51 以內。
 */
const WIDE = /[ᄀ-ᇿ⺀-鿿가-힯豈-﫿＀-￯]/;
export const width = (s: string) => [...s].reduce((n, ch) => n + (WIDE.test(ch) ? 2 : 1), 0);

/** 依寬度截到 max；盡量停在分隔符號或空白，不硬切單字 */
function cut(s: string, max: number, breaks: RegExp): string {
  if (width(s) <= max) return s;
  let out = "", w = 0;
  for (const ch of s) { const cw = WIDE.test(ch) ? 2 : 1; if (w + cw > max) break; out += ch; w += cw; }
  let best = -1;
  for (let i = out.length - 1; i > out.length * 0.55; i--) if (breaks.test(out[i])) { best = i; break; }
  return (best > 0 ? out.slice(0, best) : out).replace(/[\s,，、;；:：|｜·・\-–(（]+$/, "");
}

export const TITLE_MAX = 51;
/** 頁面標題：主標題＋補充語；放不下就只留主標題，再放不下就截短主標題 */
export function fitTitle(main: string, full?: string): string {
  const whole = full ?? main;
  if (width(whole) <= TITLE_MAX) return whole;
  if (width(main) <= TITLE_MAX) return main;
  return cut(main, TITLE_MAX, /[\s,，、|｜·・\-–(（]/);
}

/** 說明：清掉重複標點，超過長度就停在句尾（其次是逗號或空白） */
export function fitDesc(s: string | null | undefined, max = 158): string {
  const t = (s ?? "").replace(/\s+/g, " ").replace(/([.。！!？?])\s*[.。]+/g, "$1").replace(/\s+([,.;:])/g, "$1").trim();
  if (width(t) <= max) return t;
  const head = cut(t, max, /[\s]/);
  // 停在最後一個完整句子（至少保留一半）
  const m = /^(.*[.。！!？?；])/.exec(head);
  if (m && width(m[1]) >= max * 0.5) return m[1].trim();
  const c = cut(t, max - 1, /[\s,，、;；]/);
  return `${c}…`;
}

/** 句子結尾的標點拿掉（接在其他句子前面時避免「..」） */
export const noEndPunct = (s: string) => s.replace(/[\s.。!！?？]+$/, "");
