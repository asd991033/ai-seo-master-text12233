import type { Market } from "@/config/markets";
import zhTW, { type Dict } from "./zh-TW";
import en from "./en";
import fr from "./fr";
import es from "./es";
import it from "./it";
import de from "./de";
import ptBR from "./pt-BR";
import ja from "./ja";
import ko from "./ko";
import nl from "./nl";
import sv from "./sv";
import da from "./da";
import nb from "./nb";
import pl from "./pl";
import th from "./th";
import idLang from "./id";
import vi from "./vi";
import ptPT from "./pt-PT";
import es419 from "./es-419";

const LOCAL: Partial<Record<string, (m: Market) => Dict>> = { fr, es, it, de, "pt-BR": ptBR, ja, ko, nl, sv, da, nb, pl, th, id: idLang, vi, "pt-PT": ptPT, "es-419": es419, "de-CH": (m) => swiss(de(m)) };

const cacheByMarket = new Map<string, Dict>();
/** 取得某個市場的字典（字典裡的運費、幣別文字會依市場帶入） */
export function dictFor(m: Market): Dict {
  const key = `${m.code}:${m.locale}`;
  let d = cacheByMarket.get(key);
  if (!d) cacheByMarket.set(key, (d = LOCAL[m.locale]?.(m) ?? (m.locale === "zh-TW" ? (m.code === "tw" ? zhTW(m) : hongKong(zhTW(m), m.code === "mo" ? macauText : hkText)) : m.code === "us" ? american(en(m)) : en(m))));
  return d;
}
/** 香港站沿用繁中字典，但把台灣才適用的付款方式、法規與發票用語換掉 */
const HK: [RegExp | string, string][] = [
  ["一、客製化商品不適用七天鑑賞期", "一、客製化商品恕不接受個人因素退換"],
  [/依《通訊交易解除權合理例外情事適用準則》[^。]*。因此/, "所有商品皆依你的要求個別製作，因此"],
  ["不適用七天鑑賞期；", "恕不接受個人因素退換；"],
  ["以 ATM 轉帳或超商付款的訂單，我們會請你提供本人的銀行帳戶以便匯款退還。", "退款會退回你付款時使用的信用卡或付款方式。"],
  ["線上付款（綠界 ECPay）", "線上付款（信用卡／Apple Pay／Google Pay）"],
  ["送出訂單後前往綠界付款頁，可選信用卡、ATM 轉帳或超商付款；", "送出訂單後前往 Stripe 安全付款頁，以港幣付款；"],
  ["點綠色按鈕前往綠界安全付款頁（信用卡、ATM、超商）", "點綠色按鈕前往 Stripe 安全付款頁（信用卡、Apple Pay、Google Pay）"],
  ["統一編號（選填）", "商業登記號碼（選填）"],
  ["結帳時填寫公司名稱與統一編號即可。", "可以提供收據，結帳時在備註填寫公司名稱即可。"],
  ["可以開立發票嗎？", "可以提供收據嗎？"],
  ["收件地址（請含縣市與鄉鎮市區）", "收件地址（請含地區、街道、大廈與樓層）"],
  ["、發票抬頭", "、收據抬頭"],
];
const hkText = (s: string) => HK.reduce((a, [re, to]) => a.replace(re, to), s);
/** 澳門站：同香港的改寫，幣別改成澳門元 */
const macauText = (s: string) => hkText(s).replace(/港幣/g, "澳門元");
function hongKong<T>(v: T, f: (s: string) => string = hkText): T {
  if (typeof v === "string") return f(v) as T;
  if (typeof v === "function") return ((...args: unknown[]) => hongKong((v as (...a: unknown[]) => unknown)(...args), f)) as T;
  if (Array.isArray(v)) return v.map((x) => hongKong(x, f)) as T;
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, hongKong(x, f)])) as T;
  return v;
}
/** 瑞士德文：不用 ß，一律寫 ss */
function swiss<T>(v: T): T {
  if (typeof v === "string") return v.replace(/ß/g, "ss") as T;
  if (typeof v === "function") return ((...args: unknown[]) => swiss((v as (...a: unknown[]) => unknown)(...args))) as T;
  if (Array.isArray(v)) return v.map(swiss) as T;
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, swiss(x)])) as T;
  return v;
}
/** 美國站用美式拼字（colour → color、customise → customize…） */
const US: [RegExp, string][] = [[/([Cc])olour/g, "$1olor"], [/([Cc])ustomis/g, "$1ustomiz"], [/([Pp])ersonalis/g, "$1ersonaliz"], [/([Cc])entre/g, "$1enter"], [/([Cc])atalogue/g, "$1atalog"], [/\bPostcode\b/g, "ZIP code"], [/\bpostcode\b/g, "ZIP code"], [/State \/ Region/g, "State"], [/City \/ Suburb/g, "City"]];
const usText = (s: string) => US.reduce((a, [re, to]) => a.replace(re, to), s);
function american<T>(v: T): T {
  if (typeof v === "string") return usText(v) as T;
  if (typeof v === "function") return ((...args: unknown[]) => american((v as (...a: unknown[]) => unknown)(...args))) as T;
  if (Array.isArray(v)) return v.map(american) as T;
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, american(x)])) as T;
  return v;
}
export type { Dict };
