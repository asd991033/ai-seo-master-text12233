/**
 * 各國市場設定。台灣站在根目錄，其他國家用子目錄（/sg、/my、/au、/ae、/uk 為英文；/fr 法文、/es 西班牙文、/it 義大利文、/de 德文、/br 巴西葡萄牙文）。
 * 商品成本與定價以新台幣維護，海外站依匯率換算成當地幣別；匯率與運費可用環境變數覆寫：
 *   NEXT_PUBLIC_FX_SGD=0.0407（1 新台幣換多少當地幣）、NEXT_PUBLIC_SHIP_SG=9.9,80（運費,免運門檻）、NEXT_PUBLIC_PRICE_US=1.5（價格倍率）
 * 運費與免運門檻依各國消費者可接受的水準設定（2026-12 調研：同業 POD／客製禮品店、當地電商免運門檻、跨境稅費）；歐洲站倍率 2.3 已含增值稅、國際運費與歐盟每件 €3 進口關稅
 */
export type MarketCode = "tw" | "us" | "sg" | "my" | "au" | "ae" | "uk" | "fr" | "es" | "it" | "de" | "br" | "jp" | "kr"
  | "hk" | "ca" | "nl" | "nz" | "ie" | "mx" | "ch" | "pt" | "se" | "dk" | "no" | "pl" | "th" | "ph" | "id" | "vn" | "sa" | "za" | "in" | "cl"
  | "at" | "be" | "lu" | "cy" | "mt" | "mo" | "bn" | "ar" | "co" | "pe" | "uy" | "cr" | "pa" | "ec" | "qa" | "il" | "ke" | "ng" | "ma" | "pk";
export type Locale = "zh-TW" | "en" | "fr" | "es" | "it" | "de" | "pt-BR" | "ja" | "ko" | "nl" | "sv" | "da" | "nb" | "pl" | "th" | "id" | "vi" | "pt-PT" | "es-419" | "de-CH";
/** 沒有小數位的幣別（日圓、韓圓、新台幣） */
export const ZERO_DECIMAL = new Set(["TWD", "JPY", "KRW", "VND", "IDR", "CLP", "COP", "ARS", "CRC", "PKR", "NGN", "KES", "UYU"]);
export const digitsOf = (currency: string) => (ZERO_DECIMAL.has(currency) ? 0 : 2);
/** 非中文站：英文是內容的原文，其他語系由英文翻譯而來 */
export const isZh = (l: Locale) => l === "zh-TW";
export type Market = {
  code: MarketCode;
  /** 網址前綴，台灣是空字串 */
  prefix: string;
  locale: Locale;
  /** <html lang> 與 hreflang */
  lang: string;
  /** ISO 國碼 */
  country: string;
  countryName: string;
  currency: string;
  symbol: string;
  /** 1 新台幣換多少當地幣 */
  rate: number;
  /** 這個市場的價格倍率：台幣定價換匯後再乘上這個數字（美國、英國 1.5，澳洲 1.3，其餘 1） */
  priceFactor: number;
  shipping: { fee: number; freeOver: number; days: string };
  payment: "ecpay" | "stripe";
  /** 電話國碼（結帳表單的預設值） */
  dial: string;
};

const num = (v: string | undefined, d: number) => (v && Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : d);
function ship(cc: string, fee: number, freeOver: number, days: string) {
  // NEXT_PUBLIC_ 開頭的變數才會進到瀏覽器端，這裡兩種都讀
  const raw = process.env[`NEXT_PUBLIC_SHIP_${cc}`];
  const [f, o] = (raw ?? "").split(",").map(Number);
  return { fee: Number.isFinite(f) && raw ? f : fee, freeOver: Number.isFinite(o) ? o : freeOver, days };
}

export const markets: Record<MarketCode, Market> = {
  tw: {
    code: "tw", dial: "+886", prefix: "", locale: "zh-TW", lang: "zh-TW", country: "TW", countryName: "台灣", currency: "TWD", symbol: "NT$", rate: 1, priceFactor: 1, payment: "ecpay",
    shipping: { fee: Number(process.env.NEXT_PUBLIC_SHIP_FEE ?? "150"), freeOver: Number(process.env.NEXT_PUBLIC_SHIP_FREE_OVER ?? "1490"), days: process.env.NEXT_PUBLIC_SHIP_DAYS ?? "3–5" },
  },
  us: { code: "us", dial: "+1", prefix: "/us", locale: "en", lang: "en-US", country: "US", countryName: "United States", currency: "USD", symbol: "$", rate: num(process.env.NEXT_PUBLIC_FX_USD, 0.0313), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_US, 1.5), payment: "stripe", shipping: ship("US", 6.99, 59, "8–14") },
  sg: { code: "sg", dial: "+65", prefix: "/sg", locale: "en", lang: "en-SG", country: "SG", countryName: "Singapore", currency: "SGD", symbol: "S$", rate: num(process.env.NEXT_PUBLIC_FX_SGD, 0.041), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_SG, 1), payment: "stripe", shipping: ship("SG", 6.9, 69, "7–12") },
  my: { code: "my", dial: "+60", prefix: "/my", locale: "en", lang: "en-MY", country: "MY", countryName: "Malaysia", currency: "MYR", symbol: "RM", rate: num(process.env.NEXT_PUBLIC_FX_MYR, 0.133), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_MY, 1), payment: "stripe", shipping: ship("MY", 14.9, 149, "7–12") },
  au: { code: "au", dial: "+61", prefix: "/au", locale: "en", lang: "en-AU", country: "AU", countryName: "Australia", currency: "AUD", symbol: "A$", rate: num(process.env.NEXT_PUBLIC_FX_AUD, 0.048), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_AU, 1.3), payment: "stripe", shipping: ship("AU", 9.95, 89, "8–14") },
  ae: { code: "ae", dial: "+971", prefix: "/ae", locale: "en", lang: "en-AE", country: "AE", countryName: "United Arab Emirates", currency: "AED", symbol: "AED ", rate: num(process.env.NEXT_PUBLIC_FX_AED, 0.116), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_AE, 1), payment: "stripe", shipping: ship("AE", 29, 249, "8–14") },
  fr: { code: "fr", dial: "+33", prefix: "/fr", locale: "fr", lang: "fr-FR", country: "FR", countryName: "France", currency: "EUR", symbol: "€", rate: num(process.env.NEXT_PUBLIC_FX_EUR, 0.0288), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_FR, 2.3), payment: "stripe", shipping: ship("FR", 4.99, 49, "8–14") },
  es: { code: "es", dial: "+34", prefix: "/es", locale: "es", lang: "es-ES", country: "ES", countryName: "España", currency: "EUR", symbol: "€", rate: num(process.env.NEXT_PUBLIC_FX_EUR, 0.0288), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_ES, 2.3), payment: "stripe", shipping: ship("ES", 4.95, 45, "8–14") },
  it: { code: "it", dial: "+39", prefix: "/it", locale: "it", lang: "it-IT", country: "IT", countryName: "Italia", currency: "EUR", symbol: "€", rate: num(process.env.NEXT_PUBLIC_FX_EUR, 0.0288), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_IT, 2.3), payment: "stripe", shipping: ship("IT", 5.9, 49, "8–14") },
  de: { code: "de", dial: "+49", prefix: "/de", locale: "de", lang: "de-DE", country: "DE", countryName: "Deutschland", currency: "EUR", symbol: "€", rate: num(process.env.NEXT_PUBLIC_FX_EUR, 0.0288), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_DE, 2.3), payment: "stripe", shipping: ship("DE", 4.95, 49, "8–14") },
  br: { code: "br", dial: "+55", prefix: "/br", locale: "pt-BR", lang: "pt-BR", country: "BR", countryName: "Brasil", currency: "BRL", symbol: "R$", rate: num(process.env.NEXT_PUBLIC_FX_BRL, 0.172), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_BR, 1.5), payment: "stripe", shipping: ship("BR", 29.9, 249, "12–20") },
  jp: { code: "jp", dial: "+81", prefix: "/jp", locale: "ja", lang: "ja-JP", country: "JP", countryName: "日本", currency: "JPY", symbol: "¥", rate: num(process.env.NEXT_PUBLIC_FX_JPY, 4.7), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_JP, 2), payment: "stripe", shipping: ship("JP", 800, 5000, "5–10") },
  kr: { code: "kr", dial: "+82", prefix: "/kr", locale: "ko", lang: "ko-KR", country: "KR", countryName: "대한민국", currency: "KRW", symbol: "₩", rate: num(process.env.NEXT_PUBLIC_FX_KRW, 43), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_KR, 2), payment: "stripe", shipping: ship("KR", 5000, 50000, "5–10") },
  // 2026-12 新增：價格倍率依當地稅費與行情（歐洲含增值稅與 €3 進口關稅約 2.3–2.5、北美／大洋洲 1.8、亞洲 1.5）
  hk: { code: "hk", dial: "+852", prefix: "/hk", locale: "zh-TW", lang: "zh-HK", country: "HK", countryName: "香港", currency: "HKD", symbol: "HK$", rate: num(process.env.NEXT_PUBLIC_FX_HKD, 0.244), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_HK, 1.5), payment: "stripe", shipping: ship("HK", 49, 399, "4–8") },
  ca: { code: "ca", dial: "+1", prefix: "/ca", locale: "en", lang: "en-CA", country: "CA", countryName: "Canada", currency: "CAD", symbol: "C$", rate: num(process.env.NEXT_PUBLIC_FX_CAD, 0.0435), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_CA, 1.8), payment: "stripe", shipping: ship("CA", 9.99, 79, "8–15") },
  nl: { code: "nl", dial: "+31", prefix: "/nl", locale: "nl", lang: "nl-NL", country: "NL", countryName: "Nederland", currency: "EUR", symbol: "€", rate: num(process.env.NEXT_PUBLIC_FX_EUR, 0.0288), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_NL, 2.3), payment: "stripe", shipping: ship("NL", 4.95, 45, "8–14") },
  nz: { code: "nz", dial: "+64", prefix: "/nz", locale: "en", lang: "en-NZ", country: "NZ", countryName: "New Zealand", currency: "NZD", symbol: "NZ$", rate: num(process.env.NEXT_PUBLIC_FX_NZD, 0.053), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_NZ, 1.8), payment: "stripe", shipping: ship("NZ", 11.95, 99, "8–14") },
  ie: { code: "ie", dial: "+353", prefix: "/ie", locale: "en", lang: "en-IE", country: "IE", countryName: "Ireland", currency: "EUR", symbol: "€", rate: num(process.env.NEXT_PUBLIC_FX_EUR, 0.0288), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_IE, 2.3), payment: "stripe", shipping: ship("IE", 5.95, 50, "8–14") },
  mx: { code: "mx", dial: "+52", prefix: "/mx", locale: "es-419", lang: "es-MX", country: "MX", countryName: "México", currency: "MXN", symbol: "MX$", rate: num(process.env.NEXT_PUBLIC_FX_MXN, 0.58), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_MX, 1.8), payment: "stripe", shipping: ship("MX", 149, 999, "10–20") },
  ch: { code: "ch", dial: "+41", prefix: "/ch", locale: "de-CH", lang: "de-CH", country: "CH", countryName: "Schweiz", currency: "CHF", symbol: "CHF ", rate: num(process.env.NEXT_PUBLIC_FX_CHF, 0.0275), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_CH, 2.5), payment: "stripe", shipping: ship("CH", 7.9, 69, "8–15") },
  pt: { code: "pt", dial: "+351", prefix: "/pt", locale: "pt-PT", lang: "pt-PT", country: "PT", countryName: "Portugal", currency: "EUR", symbol: "€", rate: num(process.env.NEXT_PUBLIC_FX_EUR, 0.0288), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_PT, 2.3), payment: "stripe", shipping: ship("PT", 5.9, 49, "8–14") },
  se: { code: "se", dial: "+46", prefix: "/se", locale: "sv", lang: "sv-SE", country: "SE", countryName: "Sverige", currency: "SEK", symbol: "kr ", rate: num(process.env.NEXT_PUBLIC_FX_SEK, 0.33), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_SE, 2.5), payment: "stripe", shipping: ship("SE", 59, 549, "8–14") },
  dk: { code: "dk", dial: "+45", prefix: "/dk", locale: "da", lang: "da-DK", country: "DK", countryName: "Danmark", currency: "DKK", symbol: "kr ", rate: num(process.env.NEXT_PUBLIC_FX_DKK, 0.215), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_DK, 2.5), payment: "stripe", shipping: ship("DK", 49, 399, "8–14") },
  no: { code: "no", dial: "+47", prefix: "/no", locale: "nb", lang: "nb-NO", country: "NO", countryName: "Norge", currency: "NOK", symbol: "kr ", rate: num(process.env.NEXT_PUBLIC_FX_NOK, 0.335), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_NO, 2.5), payment: "stripe", shipping: ship("NO", 99, 699, "8–15") },
  pl: { code: "pl", dial: "+48", prefix: "/pl", locale: "pl", lang: "pl-PL", country: "PL", countryName: "Polska", currency: "PLN", symbol: "zł ", rate: num(process.env.NEXT_PUBLIC_FX_PLN, 0.124), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_PL, 2), payment: "stripe", shipping: ship("PL", 19.99, 199, "8–14") },
  th: { code: "th", dial: "+66", prefix: "/th", locale: "th", lang: "th-TH", country: "TH", countryName: "ประเทศไทย", currency: "THB", symbol: "฿", rate: num(process.env.NEXT_PUBLIC_FX_THB, 1.06), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_TH, 1.5), payment: "stripe", shipping: ship("TH", 150, 1500, "6–12") },
  ph: { code: "ph", dial: "+63", prefix: "/ph", locale: "en", lang: "en-PH", country: "PH", countryName: "Philippines", currency: "PHP", symbol: "₱", rate: num(process.env.NEXT_PUBLIC_FX_PHP, 1.8), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_PH, 1.5), payment: "stripe", shipping: ship("PH", 199, 1999, "7–14") },
  id: { code: "id", dial: "+62", prefix: "/id", locale: "id", lang: "id-ID", country: "ID", countryName: "Indonesia", currency: "IDR", symbol: "Rp ", rate: num(process.env.NEXT_PUBLIC_FX_IDR, 510), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_ID, 1.5), payment: "stripe", shipping: ship("ID", 49000, 499000, "7–14") },
  vn: { code: "vn", dial: "+84", prefix: "/vn", locale: "vi", lang: "vi-VN", country: "VN", countryName: "Việt Nam", currency: "VND", symbol: "₫", rate: num(process.env.NEXT_PUBLIC_FX_VND, 800), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_VN, 1.5), payment: "stripe", shipping: ship("VN", 99000, 999000, "6–12") },
  sa: { code: "sa", dial: "+966", prefix: "/sa", locale: "en", lang: "en-SA", country: "SA", countryName: "Saudi Arabia", currency: "SAR", symbol: "SAR ", rate: num(process.env.NEXT_PUBLIC_FX_SAR, 0.117), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_SA, 1.5), payment: "stripe", shipping: ship("SA", 29, 249, "8–14") },
  za: { code: "za", dial: "+27", prefix: "/za", locale: "en", lang: "en-ZA", country: "ZA", countryName: "South Africa", currency: "ZAR", symbol: "R", rate: num(process.env.NEXT_PUBLIC_FX_ZAR, 0.56), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_ZA, 1.8), payment: "stripe", shipping: ship("ZA", 149, 1199, "10–20") },
  in: { code: "in", dial: "+91", prefix: "/in", locale: "en", lang: "en-IN", country: "IN", countryName: "India", currency: "INR", symbol: "₹", rate: num(process.env.NEXT_PUBLIC_FX_INR, 2.65), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_IN, 1.5), payment: "stripe", shipping: ship("IN", 399, 2999, "8–15") },
  cl: { code: "cl", dial: "+56", prefix: "/cl", locale: "es-419", lang: "es-CL", country: "CL", countryName: "Chile", currency: "CLP", symbol: "CLP$", rate: num(process.env.NEXT_PUBLIC_FX_CLP, 29.5), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_CL, 1.8), payment: "stripe", shipping: ship("CL", 5990, 49990, "12–25") },
  // 2026-12 第二批新增 20 國：語言沿用現有翻譯（德、荷、法、英、繁中、拉美西語）
  at: { code: "at", dial: "+43", prefix: "/at", locale: "de", lang: "de-AT", country: "AT", countryName: "Österreich", currency: "EUR", symbol: "€", rate: num(process.env.NEXT_PUBLIC_FX_EUR, 0.0288), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_AT, 2.3), payment: "stripe", shipping: ship("AT", 4.95, 49, "8–14") },
  be: { code: "be", dial: "+32", prefix: "/be", locale: "nl", lang: "nl-BE", country: "BE", countryName: "België", currency: "EUR", symbol: "€", rate: num(process.env.NEXT_PUBLIC_FX_EUR, 0.0288), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_BE, 2.3), payment: "stripe", shipping: ship("BE", 4.95, 45, "8–14") },
  lu: { code: "lu", dial: "+352", prefix: "/lu", locale: "fr", lang: "fr-LU", country: "LU", countryName: "Luxembourg", currency: "EUR", symbol: "€", rate: num(process.env.NEXT_PUBLIC_FX_EUR, 0.0288), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_LU, 2.3), payment: "stripe", shipping: ship("LU", 5.95, 49, "8–14") },
  cy: { code: "cy", dial: "+357", prefix: "/cy", locale: "en", lang: "en-CY", country: "CY", countryName: "Cyprus", currency: "EUR", symbol: "€", rate: num(process.env.NEXT_PUBLIC_FX_EUR, 0.0288), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_CY, 2.3), payment: "stripe", shipping: ship("CY", 6.95, 59, "10–16") },
  mt: { code: "mt", dial: "+356", prefix: "/mt", locale: "en", lang: "en-MT", country: "MT", countryName: "Malta", currency: "EUR", symbol: "€", rate: num(process.env.NEXT_PUBLIC_FX_EUR, 0.0288), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_MT, 2.3), payment: "stripe", shipping: ship("MT", 6.95, 59, "10–16") },
  mo: { code: "mo", dial: "+853", prefix: "/mo", locale: "zh-TW", lang: "zh-MO", country: "MO", countryName: "澳門", currency: "MOP", symbol: "MOP ", rate: num(process.env.NEXT_PUBLIC_FX_MOP, 0.252), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_MO, 1.5), payment: "stripe", shipping: ship("MO", 49, 399, "4–8") },
  bn: { code: "bn", dial: "+673", prefix: "/bn", locale: "en", lang: "en-BN", country: "BN", countryName: "Brunei", currency: "BND", symbol: "B$", rate: num(process.env.NEXT_PUBLIC_FX_BND, 0.041), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_BN, 1.5), payment: "stripe", shipping: ship("BN", 9.9, 89, "7–12") },
  ar: { code: "ar", dial: "+54", prefix: "/ar", locale: "es-419", lang: "es-AR", country: "AR", countryName: "Argentina", currency: "ARS", symbol: "AR$", rate: num(process.env.NEXT_PUBLIC_FX_ARS, 46), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_AR, 1.8), payment: "stripe", shipping: ship("AR", 19990, 169990, "12–25") },
  co: { code: "co", dial: "+57", prefix: "/co", locale: "es-419", lang: "es-CO", country: "CO", countryName: "Colombia", currency: "COP", symbol: "COL$", rate: num(process.env.NEXT_PUBLIC_FX_COP, 122), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_CO, 1.8), payment: "stripe", shipping: ship("CO", 49900, 449900, "12–25") },
  pe: { code: "pe", dial: "+51", prefix: "/pe", locale: "es-419", lang: "es-PE", country: "PE", countryName: "Perú", currency: "PEN", symbol: "S/ ", rate: num(process.env.NEXT_PUBLIC_FX_PEN, 0.108), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_PE, 1.8), payment: "stripe", shipping: ship("PE", 45, 399, "12–25") },
  uy: { code: "uy", dial: "+598", prefix: "/uy", locale: "es-419", lang: "es-UY", country: "UY", countryName: "Uruguay", currency: "UYU", symbol: "$U ", rate: num(process.env.NEXT_PUBLIC_FX_UYU, 1.25), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_UY, 1.8), payment: "stripe", shipping: ship("UY", 549, 4990, "12–25") },
  cr: { code: "cr", dial: "+506", prefix: "/cr", locale: "es-419", lang: "es-CR", country: "CR", countryName: "Costa Rica", currency: "CRC", symbol: "₡", rate: num(process.env.NEXT_PUBLIC_FX_CRC, 15.8), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_CR, 1.8), payment: "stripe", shipping: ship("CR", 6990, 59990, "12–25") },
  pa: { code: "pa", dial: "+507", prefix: "/pa", locale: "es-419", lang: "es-PA", country: "PA", countryName: "Panamá", currency: "USD", symbol: "US$", rate: num(process.env.NEXT_PUBLIC_FX_USD, 0.0313), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_PA, 1.8), payment: "stripe", shipping: ship("PA", 12.99, 119, "12–25") },
  ec: { code: "ec", dial: "+593", prefix: "/ec", locale: "es-419", lang: "es-EC", country: "EC", countryName: "Ecuador", currency: "USD", symbol: "US$", rate: num(process.env.NEXT_PUBLIC_FX_USD, 0.0313), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_EC, 1.8), payment: "stripe", shipping: ship("EC", 12.99, 119, "12–25") },
  qa: { code: "qa", dial: "+974", prefix: "/qa", locale: "en", lang: "en-QA", country: "QA", countryName: "Qatar", currency: "QAR", symbol: "QAR ", rate: num(process.env.NEXT_PUBLIC_FX_QAR, 0.114), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_QA, 1.5), payment: "stripe", shipping: ship("QA", 29, 249, "8–14") },
  il: { code: "il", dial: "+972", prefix: "/il", locale: "en", lang: "en-IL", country: "IL", countryName: "Israel", currency: "ILS", symbol: "₪", rate: num(process.env.NEXT_PUBLIC_FX_ILS, 0.103), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_IL, 1.5), payment: "stripe", shipping: ship("IL", 39, 349, "8–14") },
  ke: { code: "ke", dial: "+254", prefix: "/ke", locale: "en", lang: "en-KE", country: "KE", countryName: "Kenya", currency: "KES", symbol: "KSh ", rate: num(process.env.NEXT_PUBLIC_FX_KES, 4.04), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_KE, 1.8), payment: "stripe", shipping: ship("KE", 1690, 14990, "10–20") },
  ng: { code: "ng", dial: "+234", prefix: "/ng", locale: "en", lang: "en-NG", country: "NG", countryName: "Nigeria", currency: "NGN", symbol: "₦", rate: num(process.env.NEXT_PUBLIC_FX_NGN, 47), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_NG, 1.8), payment: "stripe", shipping: ship("NG", 19900, 179900, "10–20") },
  ma: { code: "ma", dial: "+212", prefix: "/ma", locale: "fr", lang: "fr-MA", country: "MA", countryName: "Maroc", currency: "MAD", symbol: "MAD ", rate: num(process.env.NEXT_PUBLIC_FX_MAD, 0.288), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_MA, 1.8), payment: "stripe", shipping: ship("MA", 129, 1190, "10–20") },
  pk: { code: "pk", dial: "+92", prefix: "/pk", locale: "en", lang: "en-PK", country: "PK", countryName: "Pakistan", currency: "PKR", symbol: "Rs ", rate: num(process.env.NEXT_PUBLIC_FX_PKR, 8.83), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_PK, 1.5), payment: "stripe", shipping: ship("PK", 3690, 33990, "10–20") },
  uk: { code: "uk", dial: "+44", prefix: "/uk", locale: "en", lang: "en-GB", country: "GB", countryName: "United Kingdom", currency: "GBP", symbol: "£", rate: num(process.env.NEXT_PUBLIC_FX_GBP, 0.0238), priceFactor: num(process.env.NEXT_PUBLIC_PRICE_GB, 1.5), payment: "stripe", shipping: ship("GB", 4.99, 45, "8–14") },
};
export const marketList = Object.values(markets);
export const marketOf = (code: string | null | undefined): Market => markets[(code ?? "tw") as MarketCode] ?? markets.tw;

/** 從網址路徑判斷市場，並回傳去掉前綴後的路徑 */
export function splitPath(pathname: string): { market: Market; path: string } {
  const m = /^\/([a-z]{2})(?=\/|$)/.exec(pathname);
  const market = m && m[1] !== "tw" ? markets[m[1] as MarketCode] : undefined;
  return market ? { market, path: pathname.slice(3) || "/" } : { market: markets.tw, path: pathname };
}

/** 這些路徑不分市場（後台、API、檔案） */
const GLOBAL = /^\/(admin|api|files|_next|d\/|samples|eg|draco)(\/|$)/;
/** 把站內路徑加上市場前綴 */
export function localize(href: string, m: Market): string {
  if (!m.prefix || !href.startsWith("/") || href.startsWith("//") || GLOBAL.test(href)) return href;
  if (splitPath(href).market.code !== "tw") return href;
  return href === "/" ? m.prefix : `${m.prefix}${href}`;
}

/** 新台幣金額換成當地幣別，並套用該市場的價格倍率（四捨五入到小數兩位） */
export const toLocal = (twd: number, m: Market) => {
  if (m.rate === 1 && m.priceFactor === 1) return twd;
  const f = 10 ** digitsOf(m.currency);
  return Math.round((twd * m.rate * m.priceFactor + Number.EPSILON) * f) / f;
};

/** 歐元、巴西幣用當地寫法（12,50 €、R$ 12,50）；其他幣別維持「符號＋數字」 */
const LOCAL_MONEY: Record<string, string> = { EUR: "fr-FR", BRL: "pt-BR", SEK: "sv-SE", DKK: "da-DK", NOK: "nb-NO", PLN: "pl-PL", CHF: "de-CH", VND: "vi-VN", IDR: "id-ID" };
export function moneyFmt(m: Pick<Market, "symbol" | "currency"> & { lang?: string }) {
  const loc = LOCAL_MONEY[m.currency] ? (m.lang && /^(fr|es|it|de|pt|nl|sv|da|nb|pl|vi|id)/.test(m.lang) ? m.lang : LOCAL_MONEY[m.currency]) : null;
  if (loc) { const d = digitsOf(m.currency), cf = new Intl.NumberFormat(loc, { style: "currency", currency: m.currency, minimumFractionDigits: d, maximumFractionDigits: d }); return (n: number) => cf.format(n).replace(/\u202f|\u00a0/g, " "); }
  const nf = new Intl.NumberFormat("en-US", { minimumFractionDigits: digitsOf(m.currency), maximumFractionDigits: digitsOf(m.currency) });
  return (n: number) => `${m.symbol}${nf.format(n)}`;
}
/** 依幣別代碼取得格式（訂單用下單當時的幣別顯示） */
export const moneyFmtOf = (currency: string | null | undefined) => moneyFmt(marketList.find((x) => x.currency === currency) ?? markets.tw);
export const fmtNum = (n: number) => new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(n);

/** 結帳時可選的電話國碼：各國站的國碼排前面，其餘是常見國家 */
export const DIAL_CODES: [string, string][] = [
  ["+886", "TW"], ["+1", "US/CA"], ["+65", "SG"], ["+60", "MY"], ["+61", "AU"], ["+971", "AE"], ["+44", "UK"], ["+55", "BR"], ["+41", "CH"], ["+351", "PT"], ["+46", "SE"], ["+45", "DK"], ["+47", "NO"], ["+48", "PL"], ["+52", "MX"], ["+56", "CL"], ["+27", "ZA"],
  ["+852", "HK"], ["+853", "MO"], ["+86", "CN"], ["+81", "JP"], ["+82", "KR"], ["+66", "TH"], ["+84", "VN"], ["+63", "PH"], ["+62", "ID"], ["+91", "IN"],
  ["+43", "AT"], ["+32", "BE"], ["+352", "LU"], ["+357", "CY"], ["+356", "MT"], ["+673", "BN"], ["+54", "AR"], ["+57", "CO"], ["+51", "PE"], ["+598", "UY"], ["+506", "CR"], ["+507", "PA"], ["+593", "EC"], ["+972", "IL"], ["+254", "KE"], ["+234", "NG"], ["+212", "MA"], ["+92", "PK"],
  ["+64", "NZ"], ["+966", "SA"], ["+974", "QA"], ["+965", "KW"], ["+973", "BH"], ["+968", "OM"], ["+353", "IE"], ["+33", "FR"], ["+49", "DE"], ["+34", "ES"], ["+39", "IT"], ["+31", "NL"],
];
/** 把「國碼 + 號碼」組成國際格式；號碼開頭的 0 會去掉（0912… → +886 912…） */
export function intlPhone(code: string, number: string): string {
  const digits = number.replace(/[^0-9]/g, "").replace(/^0+/, "");
  return digits ? `${code} ${digits}` : "";
}
/** 國際格式轉回該國的本地寫法（+886 912345678 → 0912345678），給只收本地號碼的系統用 */
export function localPhone(phone: string, dial: string): string {
  const p = phone.replace(/[\s-]/g, "");
  return p.startsWith(dial) ? `0${p.slice(dial.length)}` : p;
}

/**
 * 暫時不顯示商品評價的站台（逗號分隔的站台代碼）。預設隱藏台灣站；
 * 要重新顯示就把環境變數 NEXT_PUBLIC_HIDE_REVIEWS 設成空字串。評價資料本身不會被刪除。
 */
const HIDE_REVIEWS = new Set((process.env.NEXT_PUBLIC_HIDE_REVIEWS ?? "tw").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean));
export const reviewsHidden = (marketCode: string) => HIDE_REVIEWS.has(marketCode.toLowerCase());

/** 大量訂購／企業採購：導到各國以泰禮品官網 */
export const BULK_URLS: Record<string, string> = {
  tw: "https://ethergifts.com.tw",
  sg: "https://ethergifts.com.sg",
  my: "https://ethergifts.com.my",
  uk: "https://ethergifts.co.uk",
  us: "https://www.ethergifts8.com",
  au: "https://ethercustom.com",
  ae: "https://etherdesigns.ae",
};
/** 沒有當地企業採購網站的國家（法、西、義、德、巴西及之後新增的站）一律導到 ethergifts8.com */
export const BULK_DEFAULT = "https://www.ethergifts8.com";
export const bulkUrl = (code: string) => BULK_URLS[code] ?? BULK_DEFAULT;
