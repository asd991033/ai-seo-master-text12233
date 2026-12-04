import "server-only";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import path from "node:path";
import { isZh, toLocal, type Market } from "@/config/markets";
import { tr, trLines } from "./tr";
import { term, uniqueTerms } from "@/i18n/terms";
import type { ProductPricing, Tier } from "./pricing";
import { convertDims, convertText, unitFor } from "./units";

type EnData = { names: Record<string, string>; lines: Record<string, string> };
let en: EnData | null = null;
/** 商品英文名稱與說明（catalog/en.json.gz），第一次用到時載入 */
export function enData(): EnData {
  if (!en) {
    try { en = JSON.parse(gunzipSync(readFileSync(path.join(process.cwd(), "catalog", "en.json.gz"))).toString("utf8")) as EnData; }
    catch { en = { names: {}, lines: {} }; }
  }
  return en;
}
/** 人工改寫的商品文案（catalog/copy/<語系>.json：{ sku: { name, summary, description } }），優先於直譯；瑞士德文用德文版並把 ß 換成 ss */
type Copy = { name?: string; summary?: string; description?: string };
const copies = new Map<string, Record<string, Copy>>();
function copyOf(locale: string, sku: string): Copy | undefined {
  const key = locale === "de-CH" ? "de" : locale;
  let c = copies.get(key);
  if (!c) { try { c = JSON.parse(readFileSync(path.join(process.cwd(), "catalog", "copy", `${key}.json`), "utf8")) as Record<string, Copy>; } catch { c = {}; } copies.set(key, c); }
  const hit = c[sku];
  if (!hit || locale !== "de-CH") return hit;
  const ss = (x?: string) => x?.replace(/ß/g, "ss");
  return { name: ss(hit.name), summary: ss(hit.summary), description: ss(hit.description) };
}

/** 英式拼字（英國、澳洲、紐西蘭、愛爾蘭等英文站）；美國、加拿大、菲律賓維持美式 */
const isBritish = (m: Pick<Market, "code" | "locale">) => m.locale === "en" && !["us", "ca", "ph"].includes(m.code);
const UK_SPELL: [RegExp, string][] = [
  [/\b([Cc])olor(s|ful|fast|ed|ing|-changing)?\b/g, "$1olour$2"], [/\b([Gg])ray\b/g, "$1rey"], [/\b([Pp])ersonaliz(e|ed|ing|ation)\b/g, "$1ersonalis$2"],
  [/\b([Ff])avorite(s)?\b/g, "$1avourite$2"], [/\b([Cc])enter(s|ed)?\b/g, "$1entre$2"], [/\b([Ff])iber(s)?\b/g, "$1ibre$2"], [/\b([Oo])rganizer(s)?\b/g, "$1rganiser$2"],
  [/\b([Jj])ewelry\b/g, "$1ewellery"], [/\b([Mm])ouse [Pp]ad(s)?\b/g, "$1ouse mat$2"], [/\b([Kk])eychain(s)?\b/g, "$1eyring$2"], [/\b([Aa])luminum\b/g, "$1luminium"],
  [/\b([Pp])ajama(s)?\b/g, "$1yjama$2"], [/\b([Cc])ozy\b/g, "$1osy"], [/\bMom\b/g, "Mum"], [/\bmom\b/g, "mum"], [/\bMoms\b/g, "Mums"], [/\b([Tt])ire(s)?\b/g, "$1yre$2"],
  [/\b([Mm])icrowavable\b/g, "$1icrowave-safe"],
];
const british = (s: string) => UK_SPELL.reduce((a, [re, to]) => a.replace(re, to), s);
/** 英國人送禮類商品多搜 personalised（杯子、毛毯、抱枕、寵物、相片、掛畫…），服飾與包袋仍用 custom */
const GIFTY = /\b(Mug|Cup|Tumbler|Bottle|Blanket|Throw|Cushion|Pillow|Pet|Dog|Cat|Photo|Ornament|Canvas|Poster|Wall|Tapestry|Puzzle|Keyring|Keychain|Apron|Towel|Baby|Coaster|Clock|Frame|Stocking|Christmas)/i;
const gbName = (s: string) => (GIFTY.test(s) ? s.replace(/^Custom /, "Personalised ") : s);

const CJK = /[㐀-鿿]/;
const lineEn = (l: string) => { const k = l.trim(); return k && CJK.test(k) ? enData().lines[k] ?? term(k, "en") : l; };
export const textEn = (s: string | null | undefined) => (s ? s.split("\n").map(lineEn).join("\n") : s ?? "");
export const nameEn = (sku: string, name: string) => enData().names[sku] ?? name;

/** 英文站搜尋：回傳英文品名符合關鍵字的 SKU */
export function searchEn(q: string): string[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return Object.entries(enData().names).filter(([sku, n]) => { const s = `${n} ${sku}`.toLowerCase(); return words.every((w) => s.includes(w)); }).map(([sku]) => sku);
}

const tiersTo = (rows: Tier[], m: Market) => rows.map((r) => ({ ...r, unitPrice: toLocal(r.unitPrice, m) }));

/** 把定價表從新台幣換成市場幣別，款式鍵值（顏色|尺碼）換成該語系的名稱 */
export function pricingFor(p: ProductPricing, m: Market, colors: string[], sizes: string[]): ProductPricing {
  if (m.rate === 1 && isZh(m.locale)) return p;
  const cMap = new Map(colors.map((c, i) => [c, uniqueTerms(colors, m.locale)[i]])), sMap = new Map(sizes.map((s, i) => [s, uniqueTerms(sizes, m.locale)[i]]));
  return {
    ...p,
    tiers: tiersTo(p.tiers, m),
    ...(p.variants ? { variants: Object.fromEntries(Object.entries(p.variants).map(([k, rows]) => { const i = k.indexOf("|"), c = k.slice(0, i), s = k.slice(i + 1); return [`${cMap.get(c) ?? c}|${sMap.get(s) ?? s}`, tiersTo(rows, m)]; })) } : {}),
    ...(p.extraFacePrice ? { extraFacePrice: toLocal(p.extraFacePrice, m) } : {}),
    printPrices: p.printPrices.map((r) => ({ ...r, unitPrice: toLocal(r.unitPrice, m), setupFee: toLocal(r.setupFee, m) })),
    methods: p.methods.map((x) => ({ ...x, name: tr(term(x.name, m.locale), m.locale) })),
  };
}

type Loc = {
  sku: string; name: string; summary?: string | null; description?: string | null; material?: string | null; sizeText?: string | null; categoryName?: string | null;
  colors?: { name: string; hex: string; image?: string; display?: string }[]; sizes?: string[];
};
/** 商品的顯示文字換成市場語系（中文站原樣回傳） */
export function localizeText<T extends Loc>(p: T, m: Market): T {
  return withUnits(translate(p, m), m);
}

/** 尺寸換成該市場的單位（美國英吋、其他公分）：品名、摘要、說明與尺碼表 */
function withUnits<T extends Loc>(p: T, m: Market): T {
  const u = unitFor(m.code);
  return {
    ...p,
    name: convertDims(p.name, u),
    ...(p.summary ? { summary: convertText(p.summary, u) } : {}),
    ...(p.description ? { description: convertText(p.description, u) } : {}),
    ...(p.sizeText ? { sizeText: convertText(p.sizeText, u) } : {}),
  };
}

function translate<T extends Loc>(p: T, m: Market): T {
  if (isZh(m.locale)) {
    // 中文站：熱銷商品用改寫過的台灣用語文案
    const z = copyOf(m.locale, p.sku);
    if (!z) return p;
    return { ...p, ...(z.name ? { name: z.name } : {}), ...(z.summary && p.summary !== undefined ? { summary: z.summary } : {}), ...(z.description && p.description !== undefined ? { description: z.description } : {}) };
  }
  const colorNames = p.colors ? uniqueTerms(p.colors.map((c) => c.name), "en") : [];
  // 先換成英文；法、西、義、德、巴西站再由英文翻成當地語言（顏色、尺碼維持英文，當作款式鍵值）
  const L = m.locale;
  // 英文站：有人工改寫的文案就用改寫版；英式英文站再換成英式拼字與 personalised
  const c = copyOf(L, p.sku), gb = isBritish(m);
  const en1 = (x: string) => (gb ? british(x) : x);
  return {
    ...p,
    name: L === "en" ? (gb ? gbName(en1(c?.name ?? nameEn(p.sku, p.name))) : c?.name ?? nameEn(p.sku, p.name)) : c?.name ?? tr(nameEn(p.sku, p.name), L),
    ...(p.summary !== undefined ? { summary: L === "en" ? en1(c?.summary ?? textEn(p.summary)) : c?.summary ?? trLines(textEn(p.summary), L) } : {}),
    ...(p.description !== undefined ? { description: L === "en" ? en1(c?.description ?? textEn(p.description)) : c?.description ?? trLines(textEn(p.description), L) } : {}),
    ...(p.material !== undefined ? { material: p.material ? tr(term(p.material, "en"), L) : p.material } : {}),
    ...(p.sizeText !== undefined ? { sizeText: p.sizeText ? trLines(textEn(p.sizeText), L) : p.sizeText } : {}),
    ...(p.categoryName !== undefined ? { categoryName: p.categoryName ? tr(term(p.categoryName, "en"), L) : p.categoryName } : {}),
    ...(p.colors ? { colors: p.colors.map((c, i) => ({ ...c, name: colorNames[i], ...(c.display ? { display: term(c.display, "en") } : {}) })) } : {}),
    ...(p.sizes ? { sizes: uniqueTerms(p.sizes, "en") } : {}),
  };
}

/** 訂單上的英文顏色／尺碼名稱反查回原本的中文名稱（送單給供應商時用） */
export function originalOption(options: string[], shown: string | null | undefined): number {
  if (!shown) return -1;
  const i = options.indexOf(shown);
  return i >= 0 ? i : uniqueTerms(options, "en").indexOf(shown);
}
