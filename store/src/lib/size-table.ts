/** 從商品說明（已翻譯、已換算單位）抽出尺碼表，給設計款／IP 周邊商品頁的「尺寸規格」區塊用 */
export type SizeTable = { head: string[]; rows: string[][]; notes: string[] };

export function sizeTable(description: string | null | undefined): SizeTable | null {
  if (!description) return null;
  const lines = description.split("\n").map((l) => l.trim());
  const i = lines.findIndex((l) => l.split("｜").length >= 2);
  const notes: string[] = [];
  // 「【尺碼說明】長寬厚20*30*1.6cm」這種一行式說明
  for (const l of lines) {
    const m = /^【([^】]*(?:尺碼說明|尺寸|Size note|Dimensions|Size info)[^】]*)】\s*(.+)$/i.exec(l);
    if (m && /\d/.test(m[2])) notes.push(m[2]);
  }
  if (i < 0) return notes.length ? { head: [], rows: [], notes } : null;
  const head = lines[i].split("｜").map((c) => c.replace(/\s*[(（]code[)）]/i, "").trim());
  const rows: string[][] = [];
  for (let j = i + 1; j < lines.length && lines[j].includes("｜"); j++) rows.push(lines[j].split("｜").map((c) => c.trim()));
  if (!rows.length) return notes.length ? { head: [], rows: [], notes } : null;
  return { head, rows, notes: [] };
}
