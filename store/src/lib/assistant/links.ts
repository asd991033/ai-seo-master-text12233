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

/** 客人用拼音文字（英文等）寫，回覆卻大半是漢字：語言用錯了（例如台灣站的外國客人，AI 用工具後又改回中文） */
export function wrongLanguage(text: string, lastUser: string) {
  const said = lastUser.replace(/\[[^\]]*\]/g, "").replace(/[\s\p{P}\p{S}\d]/gu, "");
  if (said.length < 12 || /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(said)) return false;
  const chars = text.replace(/[\s\p{P}\p{S}\d]/gu, "");
  const han = chars.match(/[\u3400-\u9fff\uf900-\ufaff]/g)?.length ?? 0;
  return chars.length > 0 && han / chars.length > 0.3;
}

/** 回覆說「這是我為您設計的圖／已幫您排版」：這一輪沒有真的做圖或排版時，就是在說謊（客人會說看不到圖） */
export const claimsNewImage = (t: string) =>
  /(這是|以下是)我?(為您|幫您|替您)?(重新)?(設計|繪製|生成|製作|畫)的|我(已經|已)?(為您|幫您|替您)?(重新)?(設計|繪製|生成|製作|畫)了(一款|一張|一個|新的|這款)|(here is|here's) (a |the |your )?(new |updated |redesigned )?(design|artwork|image|illustration)|i(?:'ve| have) (re)?(created|designed|drawn|made) [^.!?\n]{0,40}(design|artwork|image|illustration)/i.test(t);

/** 回覆說「已轉達給客服／工作人員會聯絡您」：這一輪沒有真的呼叫 notify_store 時，客人會以為有人處理，其實沒有 */
export const claimsHandoff = (t: string) =>
  /(已|已經)(將|把|為您|幫您)?[^。！？\n]{0,40}(轉達|轉交|轉給|通知|反映|回報|提交)[^。！？\n]{0,12}(真人|專人|客服|工作人員|店長|後台|團隊|同仁)|(passed|forwarded|sent|escalated|handed)( (it|this|your (request|details|message)))? (on )?to (our|a) (staff|team|human|colleague|customer (service|support))|(staff|team|a human agent) (will|is going to) (contact|reply|get back)/i.test(t);
