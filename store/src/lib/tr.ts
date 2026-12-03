import "server-only";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import path from "node:path";
import type { Locale } from "@/config/markets";

/**
 * 商品內容的多語系翻譯（法、西、義、德、巴西葡文）。英文是原文：
 *   tr(英文, 語系) → 有翻譯就回傳翻譯，沒有就先回傳英文並排入待翻譯清單；
 *   定時工作 translatePending() 用 Gemini 分批翻譯，結果存在磁碟（I18N_DIR，預設在 STORAGE_DIR 旁的 i18n 資料夾），重啟不會遺失。
 * 版本庫裡的 catalog/i18n/<語系>.json.gz 是預先翻好的種子，會先載入。
 */
export const TR_LOCALES = ["fr", "es", "it", "de", "pt-BR", "ja", "ko", "nl", "sv", "da", "nb", "pl", "th", "id", "vi"] as const;
export type TrLocale = (typeof TR_LOCALES)[number];
const LANG_NAME: Record<TrLocale, string> = { fr: "French (France)", es: "Spanish (Spain)", it: "Italian (Italy)", de: "German (Germany, informal du)", "pt-BR": "Brazilian Portuguese", ja: "Japanese (polite です・ます style)", ko: "Korean (polite 해요/합니다 style)", nl: "Dutch (Netherlands, informal je)", sv: "Swedish", da: "Danish", nb: "Norwegian Bokmål", pl: "Polish", th: "Thai", id: "Indonesian", vi: "Vietnamese" };
export const isTrLocale = (l: string): l is TrLocale => (TR_LOCALES as readonly string[]).includes(l);

const dir = () => path.resolve(process.env.I18N_DIR?.trim() || path.join(path.resolve(process.env.STORAGE_DIR ?? "./data/files"), "..", "i18n"));
const caches = new Map<TrLocale, Map<string, string>>();
const pending = new Map<TrLocale, Set<string>>();

function cache(l: TrLocale): Map<string, string> {
  let c = caches.get(l);
  if (c) return c;
  c = new Map();
  try { for (const [k, v] of Object.entries(JSON.parse(gunzipSync(readFileSync(path.join(process.cwd(), "catalog", "i18n", `${l}.json.gz`))).toString("utf8")) as Record<string, string>)) c.set(k, v); } catch { /* 沒有種子檔 */ }
  try { for (const [k, v] of Object.entries(JSON.parse(readFileSync(path.join(dir(), `${l}.json`), "utf8")) as Record<string, string>)) c.set(k, v); } catch { /* 還沒有翻譯檔 */ }
  caches.set(l, c);
  return c;
}
function save(l: TrLocale) {
  const d = dir();
  if (!existsSync(d)) mkdirSync(d, { recursive: true });
  const f = path.join(d, `${l}.json`);
  writeFileSync(`${f}.tmp`, JSON.stringify(Object.fromEntries(cache(l))));
  renameSync(`${f}.tmp`, f);
}

const SKIP = /^[\s\d.,:;/×x*+\-–—%()#&'"’]*$/;
/** 英文字串翻成指定語系（英文、中文站原樣回傳）。還沒翻好時回傳英文 */
export function tr(text: string, locale: Locale | string): string {
  if (!text || !isTrLocale(locale)) return text;
  const key = text.trim();
  if (!key || SKIP.test(key) || key.length > 4000) return text;
  const hit = cache(locale).get(key);
  if (hit) return text.replace(key, hit);
  let p = pending.get(locale);
  if (!p) pending.set(locale, (p = new Set()));
  if (p.size < 20000) p.add(key);
  return text;
}
/** 多行文字逐行翻譯（商品說明、規格） */
export const trLines = (text: string | null | undefined, locale: Locale | string) => (text && isTrLocale(locale) ? text.split("\n").map((l) => tr(l, locale)).join("\n") : text ?? "");

/** 要預先翻好的英文原文（商品名、說明、選項用語、設計款…）；由各模組註冊 */
const sources: (() => string[])[] = [];
export const registerSource = (f: () => string[]) => { sources.push(f); };

class NoModelError extends Error {}
let workingModel: string | null = null;
async function translateBatch(l: TrLocale, items: string[]): Promise<string[] | null> {
  const key = process.env.AI_IMAGE_API_KEY?.trim();
  if (!key) return null;
  const base = (process.env.AI_IMAGE_API_BASE?.trim() || "https://generativelanguage.googleapis.com/v1beta").replace(/\/$/, "");
  const models = workingModel ? [workingModel] : [...new Set([process.env.AI_TRANSLATE_MODEL?.trim(), process.env.AI_CHAT_MODEL?.trim(), "gemini-3-flash-preview", "gemini-2.5-flash", "gemini-2.0-flash"].filter((x): x is string => !!x))];
  const prompt = `You translate the English UI and product texts of Kindmark, an online shop for custom printed gifts and merchandise (printed on demand, one-piece minimum), into ${LANG_NAME[l]}.
Rules: natural, concise e-commerce wording a local shopper would search for; keep brand and character names (Kindmark, Moffle, Jellie, Peeko, Nibbo, HiCustom), SKUs, numbers, units, sizes like "2x3 Ft" or "11oz", quoted sample texts that are printed on products (e.g. 'Best Mom Ever', "Love, Emma") and any markup unchanged. Do not add explanations.
Return ONLY a JSON array of ${items.length} strings, the translations in the same order.
Input:
${JSON.stringify(items)}`;
  let res: Response | null = null, last = "";
  for (const model of models) {
    const thinking = /^gemini-3/.test(model) ? { thinkingConfig: { thinkingLevel: "low" } } : {};
    const r = await fetch(`${base}/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { temperature: 0.2, responseMimeType: "application/json", ...thinking } }),
      signal: AbortSignal.timeout(240_000),
    });
    // 模型代號不存在或這把金鑰不能用：換下一個
    if (r.status === 404 || r.status === 400) { last = `${model}: HTTP ${r.status}`; await r.text().catch(() => ""); continue; }
    if (!r.ok) throw new Error(`${model}: HTTP ${r.status}: ${(await r.text()).slice(0, 200)}`);
    workingModel = model; res = r; break;
  }
  if (!res) throw new NoModelError(`no usable model (${last})`);
  const j = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  const out = JSON.parse(j.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "null") as unknown;
  return Array.isArray(out) && out.length === items.length && out.every((x) => typeof x === "string") ? (out as string[]) : null;
}

let running = false;
/**
 * 定時工作：每個語系最多翻 maxPerLocale 句（先翻客人實際看到但還沒翻的，再翻其餘商品內容）。回傳這輪翻了幾句。
 */
export async function translatePending(maxPerLocale = 1200): Promise<number> {
  if (running || !process.env.AI_IMAGE_API_KEY?.trim()) return 0;
  running = true;
  let done = 0;
  try {
    const all = [...new Set(sources.flatMap((f) => { try { return f(); } catch { return []; } }).map((s) => s.trim()).filter((s) => s && !SKIP.test(s) && s.length <= 4000))];
    // 五個語系同時翻（各自一條佇列）
    await Promise.all(TR_LOCALES.map(async (l) => {
      const c = cache(l), seen = pending.get(l) ?? new Set<string>();
      const todo = [...new Set([...seen, ...all])].filter((s) => !c.has(s)).slice(0, maxPerLocale);
      for (let i = 0; i < todo.length; ) {
        // 一批約 20 句或 3000 字（模型回應較快、逾時重試的代價小）
        const batch: string[] = [];
        for (let n = 0; i < todo.length && batch.length < 20 && n + todo[i].length < 3000; i++) { batch.push(todo[i]); n += todo[i].length; }
        if (!batch.length) batch.push(todo[i++]);
        try {
          const out = await translateBatch(l, batch);
          if (!out) continue;
          batch.forEach((s, k) => { if (out[k].trim()) c.set(s, out[k].trim()); seen.delete(s); });
          done += batch.length;
          save(l);
          if (done % 200 < batch.length) console.log(`[i18n] ${l}: ${c.size} translated (${workingModel})`);
        } catch (e) {
          console.error(`[i18n] ${l} batch failed`, (e as Error).message);
          if (e instanceof NoModelError) return;
          await new Promise((r) => setTimeout(r, 5000));
        }
      }
    }));
  } finally { running = false; }
  return done;
}

/** 翻譯進度（後台與檢查用） */
export function trStats() {
  const all = new Set(sources.flatMap((f) => { try { return f(); } catch { return []; } }).map((s) => s.trim()).filter(Boolean));
  return Object.fromEntries(TR_LOCALES.map((l) => { const c = cache(l); return [l, { done: [...all].filter((s) => c.has(s)).length, total: all.size }]; }));
}
