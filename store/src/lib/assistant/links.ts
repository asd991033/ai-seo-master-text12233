/** 站內可以直接連的頁面（其他站內連結要是工具給的才保留） */
const SAFE_PATH = /^\/(?:[a-z]{2}\/)?(?:products(?:\/[\w-]+)?|guide|about|returns|blog(?:\/[\w-]+)?|login|register|account|cart|checkout)?\/?(?:[?#][^\s)]*)?$/;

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

/**
 * 模型偶爾把工具呼叫寫成文字（例如 {"type": "show_style_options"} 或 ```json …```）。
 * 把這些片段從回覆拿掉，並回傳提到的工具名稱，讓伺服器補做（只補不需要參數的工具）。
 */
export function stripPseudoTools(text: string, toolNames: string[]): { text: string; called: string[] } {
  const called = new Set<string>();
  const names = toolNames.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  const hit = new RegExp(`\\b(${names})\\b`);
  const mark = (s: string) => { const m = s.match(new RegExp(`\\b(${names})\\b`, "g")); m?.forEach((x) => called.add(x)); };
  let out = text
    // ```…``` 程式碼區塊
    .replace(/```[\s\S]*?```/g, (b) => (hit.test(b) ? (mark(b), "") : b))
    // {…} JSON 片段（可跨行）
    .replace(/\{[^{}]*\}/g, (b) => (hit.test(b) ? (mark(b), "") : b))
    // 單獨一行的工具名稱或呼叫，例如 show_style_options() 或 `show_style_options`
    .replace(new RegExp(`^[ \\t>*-]*\`?(${names})(\\([^)]*\\))?\`?[ \\t]*$`, "gm"), (b) => (mark(b), ""));
  // 文字中提到工具名稱（例如「呼叫 show_style_options」）：只拿掉名稱本身
  out = out.replace(new RegExp(`\`?\\b(${names})\\b\`?`, "g"), (b) => (mark(b), ""));
  return { text: out.replace(/\n{3,}/g, "\n\n").trim(), called: [...called] };
}

/** 回覆太短（少於 3 個字），或不是中日韓語的站、回覆大半是漢字（偶爾引用客人要印的中文字不算）：視為壞掉的回覆 */
export function brokenReply(text: string, locale: string) {
  const chars = text.replace(/[\s\p{P}\p{S}]/gu, "");
  if (chars.length < 3) return true;
  if (/^(zh|ja|ko)/.test(locale)) return false;
  const han = chars.match(/[\u3400-\u9fff\uf900-\ufaff]/g)?.length ?? 0;
  return han / chars.length > 0.3;
}

export type Script = "ja" | "ko" | "zh" | "latin";
/**
 * 一段文字用的是哪一種文字（日文有假名、韓文有諺文、只有漢字是中文、拼音字母是英文等）。
 * 拿掉內部標記、Email、網址、訂單編號與數字後太短的（例如只回 Email 或電話）不判斷，回 null。
 */
export function scriptOf(text: string): Script | null {
  const t = text.replace(/\[[^\]]*\]/g, "").replace(/\S+@\S+|https?:\/\/\S+|\b[A-Z]{1,3}\d{6,}\b/gi, "").replace(/[\s\p{P}\p{S}\d]/gu, "");
  const kana = t.match(/[\u3040-\u30ff]/g)?.length ?? 0, hangul = t.match(/[\uac00-\ud7af\u1100-\u11ff]/g)?.length ?? 0;
  const han = t.match(/[\u3400-\u9fff\uf900-\ufaff]/g)?.length ?? 0, latin = t.match(/\p{Script=Latin}/gu)?.length ?? 0;
  if (kana >= 2) return "ja";
  if (hangul >= 2) return "ko";
  if (han >= 2 && han >= latin / 3) return "zh";
  if (latin >= 12 && !han) return "latin";
  return null;
}

/** 客人最近一句看得出語言的訊息（只回 Email、電話、按鈕文字的不算） */
export function customerScript(userTexts: string[]): Script | null {
  for (let i = userTexts.length - 1; i >= 0; i--) { const s = scriptOf(userTexts[i]); if (s) return s; }
  return null;
}

/**
 * 回覆的語言和客人不一樣：客人寫英文等拼音文字卻回中文、客人寫日文／韓文卻回中文、客人寫中文卻整段回英文。
 * 回覆裡引用要印的中文字或商品名不算（看比例）。
 */
export function wrongLanguage(text: string, customer: Script | null) {
  if (!customer) return false;
  const chars = text.replace(/\S+@\S+|https?:\/\/\S+/g, "").replace(/[\s\p{P}\p{S}\d]/gu, "");
  if (chars.length < 15) return false;
  const han = chars.match(/[\u3400-\u9fff\uf900-\ufaff]/g)?.length ?? 0, kana = chars.match(/[\u3040-\u30ff]/g)?.length ?? 0;
  const hangul = chars.match(/[\uac00-\ud7af]/g)?.length ?? 0, latin = chars.match(/\p{Script=Latin}/gu)?.length ?? 0;
  if (customer === "latin") return han / chars.length > 0.3;
  if (customer === "ja") return kana / chars.length < 0.05 && (han + latin) / chars.length > 0.6;
  if (customer === "ko") return hangul / chars.length < 0.1;
  return latin / chars.length > 0.6; // zh
}

export const LANG_NAME: Record<Script, string> = { ja: "Japanese", ko: "Korean", zh: "Chinese (the same script the customer uses)", latin: "the customer's language (English or the language they write in)" };

/** 回覆說「正在幫您做／請稍等我馬上…」：回覆送出後 AI 不會再動作，客人會一直等 */
export const claimsPending = (t: string) =>
  /[（(]\s*(正在|處理中|生成中|執行中|已執行)[^）)\n]{0,40}[）)]|請稍(候|等)[^。！？\n]{0,8}(我|馬上|立即|立刻)|(我|這就)(現在)?(馬上|立刻|立即)(為您|幫您|替您)?(生成|製作|處理|查詢|排版|重新|調整|設計)|正在為您(生成|製作|處理|重新|調整|排版|查詢)|(one moment|please wait|give me a (moment|minute)|i'?ll (get back to you|be right back|check and (come back|get back)))|少々お待ち|お待ちください|잠시만 기다려|잠시 기다려/i.test(t);

/** 拿掉「（已執行）」「(正在為您生成…)」這類假的進度說明 */
export const stripProgressNotes = (t: string) => t.replace(/^[ \t]*[（(]\s*(正在|處理中|生成中|執行中|已執行|系統)[^）)\n]{0,60}[）)][ \t]*$/gm, "").replace(/[（(]\s*(已執行|執行中)\s*[）)]/g, "").replace(/\n{3,}/g, "\n\n").trim();

/** 回覆說「這是我為您設計的圖／已幫您排版」：這一輪沒有真的做圖或排版時，就是在說謊（客人會說看不到圖） */
export const claimsNewImage = (t: string) =>
  /(這是|以下是)我?(為您|幫您|替您)?(重新)?(設計|繪製|生成|製作|畫)的|我(已經|已)?(為您|幫您|替您)?(重新)?(設計|繪製|生成|製作|畫)了(一款|一張|一個|新的|這款)|(here is|here's) (a |the |your )?(new |updated |redesigned )?(design|artwork|image|illustration)|i(?:'ve| have) (re)?(created|designed|drawn|made) [^.!?\n]{0,40}(design|artwork|image|illustration)/i.test(t);

/** 回覆說「已轉達給客服／工作人員會聯絡您」：這一輪沒有真的呼叫 notify_store 時，客人會以為有人處理，其實沒有 */
export const claimsHandoff = (t: string) =>
  /(立刻|馬上|立即|現在)(就)?(為您|幫您|替您)?(通報|轉達|轉交|反映|回報|聯繫|通知)[^。！？\n]{0,12}(真人|專人|客服|工作人員|店長|後台|後勤|團隊|同仁|專員)|(已|已經)(正式)?(將|把|為您|幫您)?[^。！？\n]{0,40}(轉達|轉交|轉給|通知|反映|回報|提交)[^。！？\n]{0,12}(真人|專人|客服|工作人員|店長|後台|團隊|同仁)|(passed|forwarded|sent|escalated|handed)( (it|this|your (request|details|message)))? (on )?to (our|a) (staff|team|human|colleague|customer (service|support))|(staff|team|a human agent) (will|is going to) (contact|reply|get back)/i.test(t);
