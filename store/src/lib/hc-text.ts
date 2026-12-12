/**
 * 送 HiCustom 的收件資料清理。HiCustom 會擋「詳細地址包含中文的中劃線」：
 * 日本地址常見的「−」(U+2212)、全形「－」、「‐」「–」「—」等都要換成半形「-」，
 * 全形英數與空白轉半形（NFKC）。片假名的長音「ー」只在數字之間（番地被誤打成長音）才換，
 * 單字裡的「コーポ」之類保留。
 */
const DASHES = /[‐-―−⁃﹘﹣－ーｰ]/g;
export function hcText(s: string | null | undefined): string {
  if (!s) return "";
  return s
    .normalize("NFKC")
    .replace(/(\d)\s*[ーｰ]\s*(?=\d)/g, "$1-")
    .replace(DASHES, (c) => (c === "ー" || c === "ｰ" ? c : "-"))
    .replace(/[　\s]+/g, " ")
    .trim();
}
