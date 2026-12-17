/** 寄台灣是否要求填收件人身分證字號／公司統編（暫停使用：改回 false 時結帳頁、線上客服都不再要求） */
export const TW_ID_ENABLED = false;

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

/** 統一編號（8 碼）檢查碼：加權後各位數相加可被 5 整除；第 7 碼是 7 時，加 1 也算對 */
export function validTaxId(raw: unknown): boolean {
  const s = String(raw ?? "").normalize("NFKC").replace(/\s/g, "");
  if (!/^\d{8}$/.test(s)) return false;
  const w = [1, 2, 1, 2, 1, 2, 4, 1];
  const sum = s.split("").reduce((a, c, i) => { const p = Number(c) * w[i]; return a + Math.floor(p / 10) + (p % 10); }, 0);
  return sum % 5 === 0 || (s[6] === "7" && (sum + 1) % 5 === 0);
}

/** 報關用的證號是公司統編（8 碼數字）還是個人身分證／居留證 */
export const isCompanyId = (id: string | null | undefined) => /^\d{8}$/.test(id ?? "");

/** 個人身分證／居留證，或公司統編（公司收件） */
export const validCustomsId = (id: unknown) => (isCompanyId(normTwId(id)) ? validTaxId(id) : validTwId(id));

/** 送給供應商的收件人姓名：個人收件用收件人姓名，公司收件用公司名稱。
 *  不能把身分證字號／統編接在姓名後面：物流（例如順豐）的收件人姓名不能有數字，會「下单出错：addresseeContName禁止下单,包含数字」 */
export const recipientName = (name: string, id: string | null | undefined, company?: string | null) => {
  const n = (isCompanyId(normTwId(id)) && company?.trim() ? company : name).normalize("NFKC");
  // 客人自己在姓名欄打了身分證字號或數字（例：王小明A123456789、36胡哲瑄）也一併去掉
  const clean = n.replace(/[A-Za-z][1289A-Da-d]\d{8}/g, "").replace(/\d+/g, "").replace(/\s+/g, " ").trim();
  return clean || n.trim();
};
