/**
 * Google Merchant Center 自動同步：每個國家站都在 Merchant Center 建一個「每天抓取」的商品資料來源，
 * 指向該站的 /feed/google.xml（價格、運費、送達天數都在 feed 裡）。已經有的（含手動建立的）會略過，
 * 之後新增國家站也會自動補上。Google 之後每天自己抓 feed，商品與價格因此保持同步。
 *
 * 環境變數（在 Railway 設定）：
 *   GMC_MERCHANT_ID       Merchant Center 帳戶 ID（數字）
 *   GMC_SERVICE_ACCOUNT   Google Cloud 服務帳戶的 JSON 金鑰（整份 JSON，或 base64）
 *   GMC_DEVELOPER_EMAIL   選填：第一次使用 Merchant API 時登記的開發者 email（接收 API 通知）
 * 服務帳戶的 email 要先在 Merchant Center「人員與存取權」加為管理員。
 */
import { createSign } from "node:crypto";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { marketList } from "@/config/markets";
import { marketReady } from "@/lib/market-ready";
import { setSetting } from "@/lib/settings";
import { planFeeds, sourceBody, type DataSource } from "@/lib/gmc-plan";

const API = "https://merchantapi.googleapis.com";
type SA = { client_email: string; private_key: string; token_uri?: string };

export function gmcConfig(): { merchantId: string; sa: SA } | null {
  const merchantId = process.env.GMC_MERCHANT_ID?.trim().replace(/^accounts\//, "");
  const raw = process.env.GMC_SERVICE_ACCOUNT?.trim();
  if (!merchantId || !raw) return null;
  try {
    const sa = JSON.parse(raw.startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8")) as SA;
    return sa.client_email && sa.private_key ? { merchantId, sa } : null;
  } catch {
    console.error("[gmc] GMC_SERVICE_ACCOUNT is not valid JSON");
    return null;
  }
}

let token: { value: string; exp: number } | null = null;
async function accessToken(sa: SA): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (token && token.exp - 60 > now) return token.value;
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const aud = sa.token_uri || "https://oauth2.googleapis.com/token";
  const unsigned = `${b64({ alg: "RS256", typ: "JWT" })}.${b64({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/content", aud, iat: now, exp: now + 3600 })}`;
  const sig = createSign("RSA-SHA256").update(unsigned).sign(sa.private_key, "base64url");
  const r = await fetch(aud, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${sig}` }) });
  const j = (await r.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error_description?: string; error?: string };
  if (!r.ok || !j.access_token) throw new Error(`token ${r.status}: ${j.error_description ?? j.error ?? "no token"}`);
  token = { value: j.access_token, exp: now + (j.expires_in ?? 3600) };
  return token.value;
}

async function call<T>(sa: SA, method: string, path: string, body?: unknown): Promise<T> {
  const r = await fetch(`${API}${path}`, { method, headers: { Authorization: `Bearer ${await accessToken(sa)}`, "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await r.text();
  if (!r.ok) throw new Error(`${method} ${path.split("?")[0]} ${r.status}: ${text.slice(0, 300)}`);
  return (text ? JSON.parse(text) : {}) as T;
}

async function listSources(sa: SA, merchantId: string): Promise<DataSource[]> {
  const out: DataSource[] = [];
  let page = "";
  do {
    const r = await call<{ dataSources?: DataSource[]; nextPageToken?: string }>(sa, "GET", `/datasources/v1/accounts/${merchantId}/dataSources?pageSize=1000${page ? `&pageToken=${encodeURIComponent(page)}` : ""}`);
    out.push(...(r.dataSources ?? []));
    page = r.nextPageToken ?? "";
  } while (page);
  return out;
}

/** Merchant API 要求呼叫的 Google Cloud 專案先登記到商家帳戶（只做一次；開發者 email 選填，用來收 API 通知） */
async function registerOnce(sa: SA, merchantId: string) {
  const email = process.env.GMC_DEVELOPER_EMAIL?.trim();
  const [row] = await db.select().from(schema.settings).where(eq(schema.settings.key, "gmc_registered"));
  if (row) return;
  try {
    await call(sa, "POST", `/accounts/v1/accounts/${merchantId}/developerRegistration:registerGcp`, email ? { developerEmail: email } : {});
    await setSetting("gmc_registered", String(Math.floor(Date.now() / 1000)));
    console.log("[gmc] registered the Google Cloud project with Merchant Center");
  } catch (e) {
    console.error("[gmc] developer registration failed", e instanceof Error ? e.message : e);
  }
}

export type GmcResult = { at: number; created: string[]; existing: string[]; failed: { code: string; error: string }[]; error?: string };

/** 幫還沒有資料來源的國家站建立 feed，並立即抓取一次。沒設定環境變數時不做事（回傳 null） */
export async function syncGmcFeeds(): Promise<GmcResult | null> {
  const cfg = gmcConfig();
  if (!cfg) return null;
  const origin = (process.env.SITE_URL ?? (process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}` : "")).replace(/\/$/, "");
  const res: GmcResult = { at: Math.floor(Date.now() / 1000), created: [], existing: [], failed: [] };
  if (!/^https:\/\//.test(origin)) { res.error = "SITE_URL must be the public https address"; await save(res); return res; }
  try {
    await registerOnce(cfg.sa, cfg.merchantId);
    // 翻譯還沒完成的語系站先不送（跟 sitemap 一致）
    const markets = marketList.filter((m) => marketReady(m));
    const sources = await listSources(cfg.sa, cfg.merchantId);
    const todo = planFeeds(markets, sources, origin);
    res.existing = markets.filter((m) => !todo.includes(m)).map((m) => m.code);
    for (const m of todo) {
      try {
        const ds = await call<DataSource>(cfg.sa, "POST", `/datasources/v1/accounts/${cfg.merchantId}/dataSources`, sourceBody(origin, m));
        res.created.push(m.code);
        // 建好後立刻抓一次，不用等到隔天
        await call(cfg.sa, "POST", `/datasources/v1/${ds.name}:fetch`, {}).catch((e) => console.error(`[gmc] fetch ${m.code} failed`, e instanceof Error ? e.message : e));
      } catch (e) {
        res.failed.push({ code: m.code, error: e instanceof Error ? e.message : String(e) });
      }
    }
  } catch (e) {
    res.error = e instanceof Error ? e.message : String(e);
  }
  await save(res);
  return res;
}

async function save(r: GmcResult) {
  await setSetting("gmc_last_sync", JSON.stringify(r)).catch(() => {});
}
