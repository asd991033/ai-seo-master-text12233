/**
 * PayPal 結帳（Orders v2 REST API，不裝 SDK）。客戶在付款頁可以選 PayPal 或原本的付款方式。
 * 環境變數：PAYPAL_CLIENT_ID、PAYPAL_CLIENT_SECRET（PayPal 開發者後台 → Apps & Credentials 的 Live 應用程式），
 * 測試時設 PAYPAL_MODE=sandbox 並換成 Sandbox 的金鑰。
 */
export const paypalConfig = () => {
  const id = process.env.PAYPAL_CLIENT_ID?.trim(), secret = process.env.PAYPAL_CLIENT_SECRET?.trim();
  if (!id || !secret) return null;
  const sandbox = (process.env.PAYPAL_MODE ?? "").trim().toLowerCase() === "sandbox";
  return { id, secret, base: sandbox ? "https://api-m.sandbox.paypal.com" : "https://api-m.paypal.com" };
};

/**
 * PayPal 能收款的幣別（巴西幣、馬幣、印度盧比只限當地帳戶，所以不列；AED、SAR、KRW、IDR、VND、ZAR、CLP PayPal 不支援）。
 * 日圓、新台幣、匈牙利幣沒有小數。
 */
const CURRENCIES = ["USD", "EUR", "GBP", "AUD", "CAD", "NZD", "SGD", "HKD", "JPY", "TWD", "CHF", "SEK", "DKK", "NOK", "PLN", "CZK", "HUF", "ILS", "MXN", "PHP", "THB"];
const ZERO_DECIMAL = ["JPY", "TWD", "HUF"];
export const paypalSupports = (currency: string) => CURRENCIES.includes(currency.toUpperCase());
export const paypalEnabled = (currency: string) => !!paypalConfig() && paypalSupports(currency);
/** 金額字串：沒有小數的幣別四捨五入成整數，其他固定兩位小數 */
export const paypalValue = (amount: number, currency: string) => (ZERO_DECIMAL.includes(currency.toUpperCase()) ? String(Math.round(amount)) : amount.toFixed(2));
/** PayPal 回傳的金額是否等於訂單金額。比數值而不是字串：無小數幣別 PayPal 會回「349.00」，我們送的是「349」 */
export const paypalAmountMatches = (value: string, amount: number, currency: string) => {
  const got = Number(value), want = Number(paypalValue(amount, currency));
  return Number.isFinite(got) && Math.abs(got - want) < 0.005;
};

let cached: { token: string; exp: number } | null = null;
async function token(): Promise<string> {
  const cfg = paypalConfig();
  if (!cfg) throw new Error("PayPal is not configured");
  if (cached && cached.exp > Date.now() + 60_000) return cached.token;
  const res = await fetch(`${cfg.base}/v1/oauth2/token`, {
    method: "POST",
    headers: { Authorization: `Basic ${Buffer.from(`${cfg.id}:${cfg.secret}`).toString("base64")}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials",
  });
  const json = (await res.json()) as { access_token?: string; expires_in?: number; error_description?: string };
  if (!res.ok || !json.access_token) throw new Error(json.error_description ?? `PayPal auth HTTP ${res.status}`);
  cached = { token: json.access_token, exp: Date.now() + (json.expires_in ?? 300) * 1000 };
  return json.access_token;
}

export async function paypalApi<T>(method: "GET" | "POST", path: string, body?: unknown, idem?: string): Promise<T> {
  const cfg = paypalConfig();
  if (!cfg) throw new Error("PayPal is not configured");
  const res = await fetch(`${cfg.base}${path}`, {
    method,
    headers: { Authorization: `Bearer ${await token()}`, "Content-Type": "application/json", ...(idem ? { "PayPal-Request-Id": idem } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({}))) as T & { message?: string; details?: { issue?: string; description?: string }[] };
  if (!res.ok) {
    const err = new Error(json.details?.[0]?.description ?? json.message ?? `PayPal HTTP ${res.status}`) as Error & { issue?: string };
    err.issue = json.details?.[0]?.issue;
    throw err;
  }
  return json;
}

export type PaypalOrder = {
  id: string; status: string;
  links?: { rel: string; href: string }[];
  purchase_units?: { reference_id?: string; custom_id?: string; amount?: { currency_code: string; value: string }; payments?: { captures?: { id: string; status: string; amount: { currency_code: string; value: string } }[] } }[];
};

export type PaypalInput = { orderNo: string; total: number; currency: string; returnUrl: string; cancelUrl: string; description: string };

/** 建立 PayPal 訂單（整張訂單一筆金額，與本站訂單總額一致），回傳 PayPal 訂單編號與付款頁網址 */
export async function createPaypalOrder(o: PaypalInput): Promise<{ id: string; url: string }> {
  const body = {
    intent: "CAPTURE",
    purchase_units: [{
      reference_id: o.orderNo, custom_id: o.orderNo, invoice_id: o.orderNo,
      description: o.description.slice(0, 127) || `Order ${o.orderNo}`,
      amount: { currency_code: o.currency.toUpperCase(), value: paypalValue(o.total, o.currency) },
    }],
    payment_source: {
      paypal: {
        experience_context: {
          brand_name: "Kindmark", user_action: "PAY_NOW", shipping_preference: "NO_SHIPPING",
          return_url: o.returnUrl, cancel_url: o.cancelUrl, // 語言由 PayPal 依客戶瀏覽器自動判斷
        },
      },
    },
  };
  const r = await paypalApi<PaypalOrder>("POST", "/v2/checkout/orders", body, `${o.orderNo}-${paypalValue(o.total, o.currency)}-${Math.floor(Date.now() / 600000)}`);
  const url = r.links?.find((l) => l.rel === "payer-action" || l.rel === "approve")?.href;
  if (!url) throw new Error("PayPal did not return an approval link");
  return { id: r.id, url };
}

export const getPaypalOrder = (id: string) => paypalApi<PaypalOrder>("GET", `/v2/checkout/orders/${encodeURIComponent(id)}`);
export const capturePaypalOrder = (id: string) => paypalApi<PaypalOrder>("POST", `/v2/checkout/orders/${encodeURIComponent(id)}/capture`, {}, `capture-${id}`);
