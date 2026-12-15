// 台灣身分證字號／居留證號（寄台灣的跨境包裹報關用，收件人姓名後面要接身分證字號）
const LETTER: Record<string, number> = { A: 10, B: 11, C: 12, D: 13, E: 14, F: 15, G: 16, H: 17, I: 34, J: 18, K: 19, L: 20, M: 21, N: 22, O: 35, P: 23, Q: 24, R: 25, S: 26, T: 27, U: 28, V: 29, W: 32, X: 30, Y: 31, Z: 33 };

/** 去掉空白、轉大寫（全形英數也轉成半形） */
export const normTwId = (s: unknown) => String(s ?? "").normalize("NFKC").replace(/[\s-]/g, "").toUpperCase().slice(0, 12);

/** 身分證字號（A123456789）、新式居留證（A800000014）、舊式居留證（AA00000009）都接受，並檢查檢查碼 */
export function validTwId(raw: unknown): boolean {
  const s = normTwId(raw);
  const m = /^([A-Z])([1289A-D])(\d{8})$/.exec(s);
  if (!m) return false;
  const a = LETTER[m[1]];
  const second = /\d/.test(m[2]) ? Number(m[2]) : LETTER[m[2]] % 10;
  const d = [Math.floor(a / 10), a % 10, second, ...m[3].split("").map(Number)];
  const w = [1, 9, 8, 7, 6, 5, 4, 3, 2, 1, 1];
  return d.reduce((sum, x, i) => sum + x * w[i], 0) % 10 === 0;
}

/** 送給供應商的收件人：姓名後面接身分證字號（例：王小明 A123456789） */
export const nameWithId = (name: string, id: string | null | undefined) => {
  const n = name.trim(), i = normTwId(id);
  return i && !n.toUpperCase().includes(i) ? `${n} ${i}` : n;
};
