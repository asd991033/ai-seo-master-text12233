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
export const TR_LOCALES = ["fr", "es", "it", "de", "pt-BR", "ja", "ko", "nl", "sv", "da", "nb", "pl", "th", "id", "vi", "pt-PT", "es-419"] as const;
export type TrLocale = (typeof TR_LOCALES)[number];
/**
 * 各語系的翻譯規範：地區用語、稱呼方式、電商常用詞與固定術語。翻譯與校稿都會帶入，確保用的是當地人實際搜尋與購物時的說法。
 */
const GUIDE: Record<TrLocale, { name: string; market: string; rules: string; glossary: string }> = {
  fr: { name: "French", market: "France", rules: "Address the shopper with 'vous'. Use French e-commerce wording (panier, livraison, commande, personnaliser). French typography: non-breaking space before : ; ? ! and inside « ».", glossary: "custom/personalised = personnalisé(e); mug = mug; T-shirt = t-shirt; hoodie = sweat à capuche; tote bag = tote bag; phone case = coque de téléphone; print = impression; gift = cadeau" },
  es: { name: "Spanish (Spain)", market: "Spain", rules: "Spain usage: address the shopper with 'tú'; 'vosotros' is fine for plurals. Use móvil, ordenador, camiseta, sudadera, envío, pedido, carrito.", glossary: "custom = personalizado; mug = taza; hoodie = sudadera con capucha; phone case = funda de móvil; tote bag = bolsa tote; print = impresión/estampado; gift = regalo" },
  "es-419": { name: "Latin American Spanish (neutral, for Mexico, Chile, Argentina, Colombia, Peru, Uruguay, Costa Rica, Panama and Ecuador)", market: "Latin America", rules: "Latin American usage: address the shopper with 'tú'; NEVER use 'vosotros' or its verb forms (tenéis, podéis, os). Avoid Spain-only words (móvil→celular, ordenador→computadora, vale, guay, coger). Prefer neutral words understood across Latin America (no Argentine voseo, no country-specific slang).", glossary: "custom = personalizado; mug = taza; T-shirt = camiseta; hoodie = sudadera con capucha; phone case = funda para celular; tote bag = bolsa tote; print = impresión/estampado; gift = regalo; cart = carrito" },
  it: { name: "Italian", market: "Italy", rules: "Address the shopper with 'tu'. Italian e-commerce wording (carrello, spedizione, ordine, personalizzato).", glossary: "custom = personalizzato; mug = tazza; T-shirt = maglietta/t-shirt; hoodie = felpa con cappuccio; phone case = cover per telefono; tote bag = borsa tote/shopper; print = stampa; gift = regalo" },
  de: { name: "German (Germany)", market: "Germany, Austria and Switzerland", rules: "Address the shopper with 'du' consistently. Natural German shop wording (Warenkorb, Versand, Bestellung, personalisieren, bedrucken). Correct compound nouns and capitalisation.", glossary: "custom = personalisiert/individuell bedruckt; mug = Tasse; T-shirt = T-Shirt; hoodie = Hoodie/Kapuzenpullover; phone case = Handyhülle; tote bag = Stoffbeutel/Tragetasche; print = Druck; gift = Geschenk" },
  "pt-BR": { name: "Brazilian Portuguese", market: "Brazil", rules: "Brazilian usage: address the shopper with 'você'. Use pedido, frete, carrinho, personalizado, camiseta, caneca, capinha de celular.", glossary: "custom = personalizado; mug = caneca; T-shirt = camiseta; hoodie = moletom com capuz; phone case = capinha de celular; tote bag = ecobag; print = estampa/impressão; gift = presente" },
  "pt-PT": { name: "European Portuguese (Portugal)", market: "Portugal", rules: "Portugal usage, NOT Brazilian: no gerund progressive (use 'a fazer'), enclitic pronouns ('envie-nos'), polite register with 'o seu/a sua' and imperatives ('Personalize', 'Adicione'); avoid 'você'. Vocabulary: encomenda (not pedido), portes/envio (not frete), telemóvel (not celular), ecrã, ficheiro, utilizador, morada, t-shirt, sweat com capuz. Current Portuguese orthography (receção, ação, ótimo).", glossary: "custom = personalizado; mug = caneca; T-shirt = t-shirt; hoodie = sweat com capuz; phone case = capa de telemóvel; tote bag = saco de pano/tote bag; print = impressão/estampagem; gift = presente/prenda; order = encomenda; shipping = envio/portes" },
  ja: { name: "Japanese", market: "Japan", rules: "Polite です・ます style. Natural Japanese EC wording (カート, 送料, ご注文, 名入れ, オリジナル). Use full-width Japanese punctuation; keep sizes and numbers half-width.", glossary: "custom = オリジナル/名入れ; mug = マグカップ; T-shirt = Tシャツ; hoodie = パーカー; phone case = スマホケース; tote bag = トートバッグ; print = プリント; gift = ギフト/プレゼント" },
  ko: { name: "Korean", market: "South Korea", rules: "Polite 해요/합니다 style. Natural Korean shopping wording (장바구니, 배송비, 주문, 주문제작, 커스텀).", glossary: "custom = 커스텀/주문제작; mug = 머그컵; T-shirt = 티셔츠; hoodie = 후드티; phone case = 폰케이스; tote bag = 에코백/토트백; print = 프린팅/인쇄; gift = 선물" },
  nl: { name: "Dutch (Netherlands)", market: "the Netherlands and Flanders", rules: "Address the shopper with 'je/jij'. Dutch shop wording (winkelwagen, verzending, bestelling, bedrukken, gepersonaliseerd).", glossary: "custom = gepersonaliseerd/bedrukt; mug = mok; T-shirt = T-shirt; hoodie = hoodie; phone case = telefoonhoesje; tote bag = tas/totebag; print = bedrukking; gift = cadeau" },
  sv: { name: "Swedish", market: "Sweden", rules: "Address the shopper with 'du'. Swedish shop wording (varukorg, frakt, beställning, personligt tryck).", glossary: "custom = personlig/med eget tryck; mug = mugg; T-shirt = t-shirt; hoodie = hoodie/luvtröja; phone case = mobilskal; tote bag = tygkasse/tygväska; print = tryck; gift = present" },
  da: { name: "Danish", market: "Denmark", rules: "Address the shopper with 'du'. Danish shop wording (kurv, fragt, ordre/bestilling, personligt tryk).", glossary: "custom = personlig/med eget tryk; mug = krus; T-shirt = T-shirt; hoodie = hættetrøje/hoodie; phone case = mobilcover; tote bag = mulepose; print = tryk; gift = gave" },
  nb: { name: "Norwegian Bokmål", market: "Norway", rules: "Address the shopper with 'du'. Norwegian shop wording (handlekurv, frakt, bestilling, eget trykk). Bokmål only, no Danish spellings.", glossary: "custom = personlig/med eget trykk; mug = krus; T-shirt = T-skjorte; hoodie = hettegenser; phone case = mobildeksel; tote bag = handlenett/tøynett; print = trykk; gift = gave" },
  pl: { name: "Polish", market: "Poland", rules: "Address the shopper directly with 2nd person singular. Correct Polish declension and plural forms. Polish shop wording (koszyk, dostawa, zamówienie, nadruk, personalizowany).", glossary: "custom = personalizowany/z nadrukiem; mug = kubek; T-shirt = koszulka/t-shirt; hoodie = bluza z kapturem; phone case = etui na telefon; tote bag = torba bawełniana; print = nadruk; gift = prezent" },
  th: { name: "Thai", market: "Thailand", rules: "Polite, neutral Thai used by Thai online shops (Shopee/Lazada style). Use ตะกร้าสินค้า, ค่าจัดส่ง, คำสั่งซื้อ, สกรีน, สั่งทำ.", glossary: "custom = สั่งทำ/สกรีนลาย; mug = แก้วมัค; T-shirt = เสื้อยืด; hoodie = เสื้อฮู้ด; phone case = เคสโทรศัพท์; tote bag = กระเป๋าผ้า; print = พิมพ์ลาย/สกรีน; gift = ของขวัญ" },
  id: { name: "Indonesian", market: "Indonesia", rules: "Friendly Indonesian e-commerce wording with 'kamu' (Tokopedia/Shopee style). Use keranjang, ongkir/biaya pengiriman, pesanan, sablon/cetak, custom.", glossary: "custom = custom/personalisasi; mug = mug; T-shirt = kaos; hoodie = hoodie; phone case = casing HP; tote bag = tote bag; print = cetak/sablon; gift = kado/hadiah" },
  vi: { name: "Vietnamese", market: "Vietnam", rules: "Polite, friendly Vietnamese with 'bạn'. Use giỏ hàng, phí vận chuyển, đơn hàng, in theo yêu cầu.", glossary: "custom = in theo yêu cầu/cá nhân hóa; mug = cốc sứ/ly sứ; T-shirt = áo thun; hoodie = áo hoodie; phone case = ốp lưng điện thoại; tote bag = túi tote/túi vải; print = in; gift = quà tặng" },
};
const LANG_NAME = Object.fromEntries(Object.entries(GUIDE).map(([k, g]) => [k, g.name])) as Record<TrLocale, string>;
const guideText = (l: TrLocale) => `Target: ${GUIDE[l].name}, for shoppers in ${GUIDE[l].market}.
Regional rules: ${GUIDE[l].rules}
Fixed glossary (use these terms consistently): ${GUIDE[l].glossary}`;
export const isTrLocale = (l: string): l is TrLocale => (TR_LOCALES as readonly string[]).includes(l);

const dir = () => path.resolve(process.env.I18N_DIR?.trim() || path.join(path.resolve(process.env.STORAGE_DIR ?? "./data/files"), "..", "i18n"));
const caches = new Map<TrLocale, Map<string, string>>();
const pending = new Map<TrLocale, Set<string>>();

function cache(l: TrLocale): Map<string, string> {
  let c = caches.get(l);
  if (c) return c;
  c = new Map();
  // 先載入磁碟上的舊翻譯（之前用 Gemini 翻的），再載入版本庫裡人工翻好的 catalog/i18n/<語系>.json.gz：版本庫的優先
  try { for (const [k, v] of Object.entries(JSON.parse(readFileSync(path.join(dir(), `${l}.json`), "utf8")) as Record<string, string>)) c.set(k, v); } catch { /* 還沒有翻譯檔 */ }
  try { for (const [k, v] of Object.entries(JSON.parse(gunzipSync(readFileSync(path.join(process.cwd(), "catalog", "i18n", `${l}.json.gz`))).toString("utf8")) as Record<string, string>)) c.set(k, v); } catch { /* 沒有種子檔 */ }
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
  // 瑞士德文：用德國德文的翻譯，但瑞士不用 ß（一律寫 ss）
  if (locale === "de-CH") return tr(text, "de").replace(/ß/g, "ss");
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
export const trLines = (text: string | null | undefined, locale: Locale | string) => (text && (isTrLocale(locale) || locale === "de-CH") ? text.split("\n").map((l) => tr(l, locale)).join("\n") : text ?? "");

/** 要預先翻好的英文原文（商品名、說明、選項用語、設計款…）；由各模組註冊 */
const sources: (() => string[])[] = [];
export const registerSource = (f: () => string[]) => { sources.push(f); };

class NoModelError extends Error {}
const trKey = () => process.env.AI_TRANSLATE_API_KEY?.trim() || process.env.AI_IMAGE_API_KEY?.trim() || "";
/**
 * 每日用量上限（翻譯＋校稿的句數，預設 4000 句／天，約 1–3 美元）：背景工作不能把線上客服與 AI 設計的額度用光。
 * 用獨立金鑰（AI_TRANSLATE_API_KEY）時可用 I18N_DAILY_MAX 調高。
 */
const dailyMax = () => Math.max(0, Number(process.env.I18N_DAILY_MAX) || 4000);
const today = () => new Date().toISOString().slice(0, 10);
let usage: { day: string; n: number } | null = null;
function usageNow() {
  if (!usage) { try { usage = JSON.parse(readFileSync(path.join(dir(), "usage.json"), "utf8")); } catch { /* 沒有紀錄 */ } }
  if (!usage || usage.day !== today()) usage = { day: today(), n: 0 };
  return usage;
}
const budgetLeft = () => dailyMax() - usageNow().n;
function spend(n: number) {
  const u = usageNow(); u.n += n;
  try { const d = dir(); if (!existsSync(d)) mkdirSync(d, { recursive: true }); writeFileSync(path.join(d, "usage.json"), JSON.stringify(u)); } catch { /* 無妨 */ }
}
/** 花費上限或配額用完時暫停到這個時間 */
let pausedUntil = 0;
/** 各用途目前可用的模型（第一次成功後記住，避免每次都從清單第一個試） */
const workingModels = new Map<string, string>();
let workingModel: string | null = null;
/** 呼叫 Gemini，要求回傳 n 個字串的 JSON 陣列 */
async function askList(kind: "translate" | "review", prompt: string, n: number, candidates: (string | undefined)[]): Promise<string[] | null> {
  // 翻譯可用獨立的金鑰（另一個 Google AI 專案），避免和線上客服、AI 設計共用額度
  const key = trKey();
  if (!key) return null;
  const base = (process.env.AI_IMAGE_API_BASE?.trim() || "https://generativelanguage.googleapis.com/v1beta").replace(/\/$/, "");
  const known = workingModels.get(kind);
  const models = known ? [known] : [...new Set(candidates.map((x) => x?.trim()).filter((x): x is string => !!x))];
  let res: Response | null = null, last = "";
  for (const model of models) {
    const thinking = /^gemini-3/.test(model) ? { thinkingConfig: { thinkingLevel: kind === "review" ? "low" : "low" } } : {};
    const r = await fetch(`${base}/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { temperature: 0.2, responseMimeType: "application/json", ...thinking } }),
      signal: AbortSignal.timeout(300_000),
    });
    // 模型代號不存在或這把金鑰不能用：換下一個
    if (r.status === 404 || r.status === 400 || r.status === 403) { last = `${model}: HTTP ${r.status}`; await r.text().catch(() => ""); continue; }
    if (!r.ok) {
      const body = (await r.text()).slice(0, 300);
      // Google AI 專案的每月花費上限已滿：整個翻譯工作先停一小時，不要一直重試
      if (r.status === 402 || (r.status === 429 && /spending cap|billing|quota/i.test(body))) { pausedUntil = Date.now() + 60 * 60_000; throw new NoModelError(`${model}: spending cap or quota reached`); }
      throw new Error(`${model}: HTTP ${r.status}: ${body.slice(0, 200)}`);
    }
    workingModels.set(kind, model);
    if (kind === "translate") workingModel = model;
    res = r; break;
  }
  if (!res) throw new NoModelError(`no usable model (${last})`);
  const j = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  const out = JSON.parse(j.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "null") as unknown;
  return Array.isArray(out) && out.length === n && out.every((x) => typeof x === "string") ? (out as string[]) : null;
}

const KEEP = `keep brand and character names (Kindmark, Moffle, Jellie, Peeko, Nibbo, HiCustom), SKUs, numbers, units, sizes like "2x3 Ft" or "11oz", quoted sample texts that are printed on products (e.g. 'Best Mom Ever', "Love, Emma") and any markup unchanged`;

async function translateBatch(l: TrLocale, items: string[]): Promise<string[] | null> {
  const prompt = `You are a professional native ${LANG_NAME[l]} e-commerce translator. Translate the English UI and product texts of Kindmark, an online shop for custom printed gifts and merchandise (printed on demand, one-piece minimum), into ${LANG_NAME[l]}.
${guideText(l)}
Rules: accurate meaning first, then natural, concise e-commerce wording a native shopper in ${GUIDE[l].market} would actually use and search for (never word-for-word or machine-like); product terms must be the words local shops use; ${KEEP}. Do not add explanations.
Return ONLY a JSON array of ${items.length} strings, the translations in the same order.
Input:
${JSON.stringify(items)}`;
  return askList("translate", prompt, items.length, [process.env.AI_TRANSLATE_MODEL, process.env.AI_CHAT_MODEL, "gemini-3-flash-preview", "gemini-2.5-flash", "gemini-2.0-flash"]);
}

/** 母語校稿：逐句比對英文原文與譯文，修正誤譯、不自然或不符合當地用語的地方 */
async function reviewBatch(l: TrLocale, pairs: [string, string][]): Promise<string[] | null> {
  const prompt = `You are a senior native ${LANG_NAME[l]} copy editor for an online shop selling custom printed gifts and merchandise to shoppers in ${GUIDE[l].market}.
Review each machine translation against its English source and return the final ${LANG_NAME[l]} text.
${guideText(l)}
Fix: mistranslations or missing/added meaning; wording that is literal, unnatural or not what local shops in ${GUIDE[l].market} use; wrong regional variant vocabulary or grammar; inconsistent terminology versus the glossary; grammar, agreement, spelling, punctuation and capitalisation. ${KEEP}.
If a translation is already correct and natural, return it unchanged. Do not add explanations.
Return ONLY a JSON array of ${pairs.length} strings (the final translations, same order).
Input (array of [English source, current translation]):
${JSON.stringify(pairs)}`;
  return askList("review", prompt, pairs.length, [process.env.AI_REVIEW_MODEL, workingModel ?? undefined, "gemini-3-flash-preview", "gemini-2.5-flash"]);
}

/** 已校稿的句子（存在磁碟，校過的不再重校；譯文變動時會重新校稿） */
const reviewedSets = new Map<TrLocale, Set<string>>();
function reviewed(l: TrLocale): Set<string> {
  let r = reviewedSets.get(l);
  if (r) return r;
  r = new Set();
  try { for (const k of JSON.parse(readFileSync(path.join(dir(), `${l}.reviewed.json`), "utf8")) as string[]) r.add(k); } catch { /* 還沒有校稿紀錄 */ }
  reviewedSets.set(l, r);
  return r;
}
function saveReviewed(l: TrLocale) {
  const d = dir();
  if (!existsSync(d)) mkdirSync(d, { recursive: true });
  const f = path.join(d, `${l}.reviewed.json`);
  writeFileSync(`${f}.tmp`, JSON.stringify([...reviewed(l)]));
  renameSync(`${f}.tmp`, f);
}

const allSources = () => [...new Set(sources.flatMap((f) => { try { return f(); } catch { return []; } }).map((s) => s.trim()).filter((s) => s && !SKIP.test(s) && s.length <= 4000))];

let running = false;
/**
 * 定時工作：先翻譯（每個語系最多 maxPerLocale 句；先翻客人實際看到但還沒翻的），再做母語校稿（每個語系最多 maxReview 句）。回傳這輪處理了幾句。
 */
export async function translatePending(maxPerLocale = 3000, maxReview = 3000): Promise<number> {
  // 自動翻譯（呼叫 Gemini）預設關閉：翻譯改為人工翻好後放進 catalog/i18n/。要開啟請設 I18N_AI=on
  if (process.env.I18N_AI?.trim().toLowerCase() !== "on") return 0;
  if (running || !trKey()) return 0;
  if (Date.now() < pausedUntil) { console.log("[i18n] paused: Google AI spending cap, credits or quota reached"); return 0; }
  if (budgetLeft() <= 0) { console.log(`[i18n] daily budget used (${dailyMax()} strings); continuing tomorrow`); return 0; }
  running = true;
  let done = 0;
  try {
    const all = allSources();
    // 所有語系同時處理（各自一條佇列）
    // 每個語系同時跑 I18N_CONCURRENCY 批（預設 3）；被限流（HTTP 429）時等一下重試
    const conc = Math.max(1, Math.min(8, Number(process.env.I18N_CONCURRENCY) || 3));
    const retry = async <T,>(f: () => Promise<T>): Promise<T> => {
      for (let k = 0; ; k++) {
        try { return await f(); } catch (e) {
          const msg = (e as Error).message;
          if (e instanceof NoModelError || k >= 3 || !/HTTP 429|HTTP 5\d\d|timeout|aborted/i.test(msg)) throw e;
          await new Promise((r) => setTimeout(r, (k + 1) * 20_000));
        }
      }
    };
    const pool = async <T,>(jobs: T[], run: (job: T) => Promise<void>) => {
      let next = 0;
      await Promise.all(Array.from({ length: Math.min(conc, jobs.length) }, async () => { while (next < jobs.length) await run(jobs[next++]); }));
    };
    let lastLog = Date.now();
    const progress = () => { if (Date.now() - lastLog > 15 * 60_000) { lastLog = Date.now(); const st = trStats(); console.log(`[i18n] progress ${Object.entries(st).map(([l, v]) => `${l}=${v.done}/${v.reviewed}/${v.total}`).join(" ")}`); } };
    await Promise.all(TR_LOCALES.map(async (l) => {
      const c = cache(l), seen = pending.get(l) ?? new Set<string>(), rv = reviewed(l);
      let stop = false;
      // 翻譯：一批約 20 句或 3000 字
      const todo = [...new Set([...seen, ...all])].filter((s) => !c.has(s)).slice(0, maxPerLocale);
      const tBatches: string[][] = [];
      for (let i = 0; i < todo.length; ) {
        const batch: string[] = [];
        for (let n = 0; i < todo.length && batch.length < 20 && n + todo[i].length < 3000; i++) { batch.push(todo[i]); n += todo[i].length; }
        if (!batch.length) batch.push(todo[i++]);
        tBatches.push(batch);
      }
      await pool(tBatches, async (batch) => {
        if (stop || budgetLeft() <= 0) return;
        spend(batch.length);
        try {
          const out = await retry(() => translateBatch(l, batch));
          if (!out) return;
          batch.forEach((s, k) => { if (out[k].trim()) { c.set(s, out[k].trim()); rv.delete(s); } seen.delete(s); });
          done += batch.length;
          save(l);
          if (done % 200 < batch.length) console.log(`[i18n] ${l}: ${c.size} translated (${workingModel})`);
          progress();
        } catch (e) {
          console.error(`[i18n] ${l} batch failed`, (e as Error).message.slice(0, 200));
          if (e instanceof NoModelError) stop = true;
        }
      });
      // 母語校稿：已翻好但還沒校過的句子，一批約 25 句
      const check = [...c.keys()].filter((s) => !rv.has(s)).slice(0, maxReview);
      const rBatches: [string, string][][] = [];
      for (let i = 0; i < check.length; ) {
        const batch: [string, string][] = [];
        for (let n = 0; i < check.length && batch.length < 25 && n + check[i].length < 4000; i++) { batch.push([check[i], c.get(check[i])!]); n += check[i].length * 2; }
        if (!batch.length) { batch.push([check[i], c.get(check[i])!]); i++; }
        rBatches.push(batch);
      }
      await pool(rBatches, async (batch) => {
        if (stop || budgetLeft() <= 0) return;
        spend(batch.length);
        try {
          const out = await retry(() => reviewBatch(l, batch));
          if (!out) return;
          const changes: string[] = [];
          batch.forEach(([s, t], k) => { const v = out[k].trim(); if (v && v !== t) { c.set(s, v); changes.push(`${t} → ${v}`); } rv.add(s); });
          done += batch.length;
          save(l); saveReviewed(l);
          // 留一個修改範例在日誌，方便抽查校稿改了什麼
          if (changes.length) console.log(`[i18n] ${l}: review fixed ${changes.length}/${batch.length} (${workingModels.get("review")}) e.g. ${changes[0].slice(0, 200)}`);
          progress();
        } catch (e) {
          console.error(`[i18n] ${l} review failed`, (e as Error).message.slice(0, 200));
          if (e instanceof NoModelError) stop = true;
        }
      });
    }));
    const st = trStats();
    console.log(`[i18n] progress ${Object.entries(st).map(([l, v]) => `${l}=${v.done}/${v.reviewed}/${v.total}`).join(" ")}`);
  } finally { running = false; }
  return done;
}

/** 翻譯進度（後台與檢查用） */
export function trStats() {
  const all = allSources();
  return Object.fromEntries(TR_LOCALES.map((l) => { const c = cache(l), rv = reviewed(l); return [l, { done: all.filter((s) => c.has(s)).length, reviewed: all.filter((s) => rv.has(s)).length, total: all.length }]; }));
}

/** 匯出某語系目前所有的翻譯（英文原文 → 譯文），給人工整理與校對用 */
export function trExport(l: TrLocale): Record<string, string> { return Object.fromEntries(cache(l)); }
/** 已經用 AI 校稿過的英文原文 */
export const trReviewed = (l: TrLocale): string[] => [...reviewed(l)];
/** 某語系還沒翻譯的英文原文 */
export function trMissing(l: TrLocale): string[] {
  const c = cache(l), seen = pending.get(l) ?? new Set<string>();
  return [...new Set([...allSources(), ...seen])].filter((s) => !c.has(s) && !SKIP.test(s));
}
