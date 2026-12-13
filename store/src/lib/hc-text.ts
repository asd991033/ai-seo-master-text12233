/**
 * 送 HiCustom 的收件資料清理。HiCustom 會擋「詳細地址包含中文的中劃線」：
 * 日本地址常見的「−」(U+2212)、全形「－」、「‐」「–」「—」等都要換成半形「-」，
 * 全形英數與空白轉半形（NFKC）。片假名的長音「ー」只在數字之間（番地被誤打成長音）才換，
 * 單字裡的「コーポ」之類保留。表情符號（😊 等）去掉：HiCustom 存不了，只會回「请求失败」。
 */
const DASHES = /[‐-―−⁃﹘﹣－ーｰ]/g;
/** 去掉表情符號（BMP 以外的字元、變體選擇符、零寬連接、雜項符號）；台灣地址、備註也用 */
export const noEmoji = (s: string | null | undefined) => (s ?? "").replace(/[\u{10000}-\u{10FFFF}\u{FE00}-\u{FE0F}\u{200D}\u{2600}-\u{27BF}]/gu, "");

export function hcText(s: string | null | undefined): string {
  if (!s) return "";
  return noEmoji(s)
    .normalize("NFKC")
    .replace(/(\d)\s*[ーｰ]\s*(?=\d)/g, "$1-")
    .replace(DASHES, (c) => (c === "ー" || c === "ｰ" ? c : "-"))
    .replace(/[　\s]+/g, " ")
    .trim();
}
