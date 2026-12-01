/**
 * 尺寸單位換算：美國站顯示英吋，其他市場（台灣、英國、澳洲、新加坡…）顯示公分。
 * 只改「顯示的文字」，資料庫裡的品名、尺碼選項（款式鍵值）都不動，購物車、定價與供應商對應不受影響。
 */
export type LengthUnit = "cm" | "in";

/** 該市場使用的長度單位 */
export const unitFor = (marketCode: string | null | undefined): LengthUnit => (marketCode === "us" ? "in" : "cm");

const NUM = String.raw`\d+(?:\.\d+)?`;
const JOIN = String.raw`\s*(?:[x×X*]|[-–~])\s*`;
// 單位（in 後面不能接數字，避免把「3 in 1」當成英吋）
const UNIT = String.raw`(?:cm|CM|Cm|公分|mm|MM|毫米|inches|inch|INCH|Inch|in(?![a-zA-Z])(?!\s*\d)|IN(?![a-zA-Z])(?!\s*\d)|英吋|吋|"|″|ft(?![a-zA-Z])|FT(?![a-zA-Z])|Ft(?![a-zA-Z]))`;
const GROUP = new RegExp(String.raw`(?<![\d.])(${NUM}(?:${JOIN}${NUM})*)\s*(${UNIT})`, "g");

type Kind = "cm" | "mm" | "in" | "ft";
const kindOf = (u: string): Kind => {
  const l = u.toLowerCase();
  if (l === "cm" || u === "公分") return "cm";
  if (l === "mm" || u === "毫米") return "mm";
  if (l === "ft") return "ft";
  return "in";
};
const toCm = (v: number, k: Kind) => (k === "cm" ? v : k === "mm" ? v / 10 : k === "ft" ? v * 30.48 : v * 2.54);
const fmt = (v: number, digits: number) => String(Number(v.toFixed(digits)));
/** 換算後的數字：公分 10 以上取整數，小於 10 留一位；英吋留一位小數 */
const show = (cm: number, unit: LengthUnit) => (unit === "cm" ? fmt(cm, cm >= 10 ? 0 : 1) : fmt(cm / 2.54, 1));

/** 把一段數字（可能是 30x40、2-4、45*30*1.6）從某單位換成目標單位，保留原本的連接符號 */
function convertNums(nums: string, k: Kind, unit: LengthUnit): string {
  return nums.replace(new RegExp(NUM, "g"), (n) => show(toCm(Number(n), k), unit));
}
const label = (unit: LengthUnit, cjk: boolean) => (unit === "cm" ? "cm" : cjk ? "吋" : " in");
const matches = (k: Kind, unit: LengthUnit) => (unit === "cm" ? k === "cm" || k === "mm" : k === "in");

/**
 * 換算一段文字裡的尺寸：「60×90吋」→「152×229cm」、「30x40cm」→「11.8x15.7 in」。
 * 同時寫兩種單位的（「137cm/54in」「4in（10cm）」「45*30*1.6cm, 12x18inch」）只留目標單位那一個。
 */
export function convertDims(text: string, unit: LengthUnit): string {
  if (!text || !/\d/.test(text)) return text;
  const cjk = /[㐀-鿿]/.test(text);
  // 40"x30" 這種每個數字都帶英吋符號的，先合併成 40x30"
  let s = text.replace(new RegExp(String.raw`(${NUM})\s*["″]\s*([x×X*])\s*(?=\d)`, "g"), "$1$2");
  // 兩種單位並列：保留目標單位的那一組
  const pair = new RegExp(String.raw`(${NUM}(?:${JOIN}${NUM})*)\s*(${UNIT})(\s*(?:/|,\s*|，|\s*[（(])\s*)(${NUM}(?:${JOIN}${NUM})*)\s*(${UNIT})\s*([）)]?)`, "g");
  s = s.replace(pair, (all, n1: string, u1: string, _sep: string, n2: string, u2: string) => {
    const k1 = kindOf(u1), k2 = kindOf(u2);
    const isMetric = (k: Kind) => k === "cm" || k === "mm";
    if (isMetric(k1) === isMetric(k2)) return all; // 同一種單位（例如 2.5cm/8cm）不是並列
    // 括號一併移除，只留目標單位那一組
    const keep = matches(k1, unit) ? [n1, u1] : matches(k2, unit) ? [n2, u2] : [n1, u1];
    return `${keep[0]}${keep[1]}`;
  });
  return s.replace(GROUP, (all, nums: string, u: string) => {
    const k = kindOf(u);
    if (matches(k, unit)) return all;
    // 公尺級的英呎（例如 6FT 桌布）在公分市場換成公分；英吋市場遇到英呎維持原樣
    if (k === "ft" && unit === "in") return all;
    return `${convertNums(nums, k, unit)}${label(unit, cjk)}`;
  });
}

const HEAD_UNIT = /[（(]\s*(cm|CM|公分|in|inch|吋)\s*[)）]/g;
const isBare = (c: string) => new RegExp(String.raw`^\s*${NUM}(?:${JOIN}${NUM})*\s*$`).test(c);

/**
 * 換算整段商品說明（含尺碼表）：表頭標示「(cm)」的欄位，底下沒寫單位的數字也一起換，
 * 表頭改成目標單位。表格以「｜」分欄。
 */
export function convertText(text: string, unit: LengthUnit): string {
  if (!text || !/\d/.test(text)) return text;
  let cols: (Kind | null)[] | null = null;
  return text.split("\n").map((line) => {
    if (!line.includes("｜")) {
      cols = null;
      return convertDims(line, unit).replace(HEAD_UNIT, (m, u: string) => (matches(kindOf(u), unit) ? m : m.replace(u, unit)));
    }
    const cells = line.split("｜");
    if (cells.some((c) => /[（(]\s*(cm|CM|公分|in|inch|吋)\s*[)）]/.test(c))) {
      cols = cells.map((c) => { const m = /[（(]\s*(cm|CM|公分|in|inch|吋)\s*[)）]/.exec(c); return m ? kindOf(m[1]) : null; });
      return cells.map((c) => c.replace(HEAD_UNIT, (m, u: string) => { const k = kindOf(u); return matches(k, unit) ? m : m.replace(u, unit); })).join("｜");
    }
    const head = cols;
    return cells.map((c, i) => {
      const k = head?.[i];
      if (k && isBare(c) && !matches(k, unit)) return convertNums(c, k, unit);
      return convertDims(c, unit);
    }).join("｜");
  }).join("\n");
}
