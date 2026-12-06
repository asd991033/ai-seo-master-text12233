import ZIP from "./tw-zip.json";

/** 台灣縣市 → HiCustom 使用的地區代碼（ISO 3166-2:TW） */
const TW_REGION: Record<string, string> = {
  台北市: "TPE", 新北市: "NWT", 桃園市: "TAO", 台中市: "TXG", 台南市: "TNN", 高雄市: "KHH", 基隆市: "KEE", 新竹市: "HSZ", 新竹縣: "HSQ", 苗栗縣: "MIA", 彰化縣: "CHA",
  南投縣: "NAN", 雲林縣: "YUN", 嘉義市: "CYI", 嘉義縣: "CYQ", 屏東縣: "PIF", 宜蘭縣: "ILA", 花蓮縣: "HUA", 台東縣: "TTT", 澎湖縣: "PEN", 金門縣: "KIN", 連江縣: "LIE",
};
/** 舊縣市名（升格前）→ 現在的名稱 */
const OLD: Record<string, string> = { 台北縣: "新北市", 桃園縣: "桃園市", 台中縣: "台中市", 台南縣: "台南市", 高雄縣: "高雄市" };

/** 3 碼郵遞區號 → [縣市, 鄉鎮市區][]（新竹市、嘉義市幾個區共用一個郵遞區號） */
const zipTable = ZIP as unknown as Record<string, [string, string][]>;
const pairs = Object.values(zipTable).flat().filter(([c]) => TW_REGION[c]);
/** 縣市＋鄉鎮市區 → 3 碼郵遞區號（地址沒寫郵遞區號時補上） */
const zipOf = new Map(Object.entries(zipTable).flatMap(([z, list]) => list.map(([c, d]) => [`${c}${d}`, z] as const)).reverse());

export type TwAddress = { postcode: string; region: string; city: string; street: string };

/**
 * 把台灣地址拆成 HiCustom 需要的欄位（縣市代碼、鄉鎮市區、街道）。
 * 支援：前面有郵遞區號或「台灣／台灣省」、臺台混用、縣市寫舊名、沒寫縣市只寫鄉鎮市區（如「彰化市中山路」）；
 * 都拆不出來時用郵遞區號反查縣市與鄉鎮市區。仍無法判斷時回傳 null
 */
export function parseTwAddress(raw: string, postcodeHint?: string | null): TwAddress | null {
  const strip = (x: string) => x.replace(/^(中華民國|台灣省|台灣)/, "");
  let s = strip(raw.replace(/\s+/g, "").replace(/臺/g, "台"));
  const zm = /^\d{3,6}/.exec(s);
  const zip = zm?.[0] ?? "";
  if (zm) s = strip(s.slice(zip.length));
  const hint = (zip || (postcodeHint ?? "").replace(/\D/g, "")).slice(0, 3);
  const byZip = (hint && zipTable[hint]) || [];
  const inZip = (c: string, d: string) => byZip.some(([zc, zd]) => zc === c && zd === d);

  // 1. 開頭是縣市（含舊名）
  let county = "", rest = s;
  for (const c of [...Object.keys(TW_REGION), ...Object.keys(OLD)]) {
    if (s.startsWith(c)) { county = OLD[c] ?? c; rest = s.slice(c.length); break; }
  }

  // 2. 找鄉鎮市區：有縣市就在該縣市裡找，沒有就全台找；同名的用郵遞區號分辨
  let found = pairs.filter(([c, d]) => (!county || c === county) && rest.startsWith(d)).sort((a, b) => b[1].length - a[1].length);
  if (found.length > 1) {
    const exact = found.filter(([c, d]) => inZip(c, d));
    if (exact.length) found = exact;
  }
  if (new Set(found.map(([c]) => c)).size > 1) found = []; // 不同縣市有同名鄉鎮區、又分辨不出來
  if (found.length) {
    const [c, d] = found[0];
    const street = rest.slice(d.length);
    if (street) return { postcode: zip || (zipOf.get(`${c}${d}`) ?? ""), region: TW_REGION[c], city: d, street };
  }

  // 3. 用郵遞區號反查（地址只寫路名，或縣市區寫法特殊）；共用郵遞區號的幾個區無法分辨時用第一個（同縣市，不影響配送）
  const z = byZip.find(([c]) => TW_REGION[c] && (!county || county === c));
  if (z) {
    const [c, d] = z;
    const street = rest.startsWith(d) ? rest.slice(d.length) : rest;
    if (street) return { postcode: zip || (zipOf.get(`${c}${d}`) ?? ""), region: TW_REGION[c], city: d, street };
  }
  return null;
}
