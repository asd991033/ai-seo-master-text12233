// 後台營業額：依付款時間（台灣時間）切每日／每週／每月，各幣別都換算成台幣
import { marketList } from "@/config/markets";

export type Period = "day" | "week" | "month";
export type RevenueRow = { total: number; refundedAmount: number | null; currency: string; paidAt: number | null; createdAt: number };
export type Bucket = { key: string; label: string; twd: number; orders: number };

/** 各幣別對台幣的匯率（1 台幣 = rate 外幣），用網站各國站設定的匯率；同一幣別多個站時取第一個 */
const RATE = new Map<string, number>();
for (const m of marketList) if (!RATE.has(m.currency) && m.rate > 0) RATE.set(m.currency, m.rate);
RATE.set("TWD", 1);

/** 金額換算成台幣（不認得的幣別回傳 null，不要亂算） */
export function toTwd(amount: number, currency: string): number | null {
  const r = RATE.get(currency.toUpperCase());
  return r ? amount / r : null;
}

const TW = 8 * 3600;
const ymd = (d: Date) => d.toISOString().slice(0, 10);
/** 台灣時間的日期（UTC 的 Date，代表台灣當天 00:00） */
const twDay = (ts: number) => new Date(Math.floor((ts + TW) / 86400) * 86400 * 1000);
/** 這筆時間落在哪一個區間：日（2026-12-20）、週（那週的週一 2026-12-14）、月（2026-12） */
export function bucketKey(ts: number, period: Period): string {
  const d = twDay(ts);
  if (period === "day") return ymd(d);
  if (period === "month") return ymd(d).slice(0, 7);
  const dow = (d.getUTCDay() + 6) % 7; // 週一 = 0
  return ymd(new Date(d.getTime() - dow * 86400_000));
}

function label(key: string, period: Period): string {
  const [y, m, d] = key.split("-");
  if (period === "month") return `${y}/${m}`;
  if (period === "day") return `${Number(m)}/${Number(d)}`;
  const end = new Date(Date.parse(`${key}T00:00:00Z`) + 6 * 86400_000);
  return `${Number(m)}/${Number(d)}–${end.getUTCMonth() + 1}/${end.getUTCDate()}`;
}

/** 最近 count 個區間（含沒有營收的區間），由舊到新 */
export function revenueSeries(rows: RevenueRow[], period: Period, nowSec: number, count: number): Bucket[] {
  const keys: string[] = [];
  let k = bucketKey(nowSec, period);
  for (let i = 0; i < count; i++) {
    keys.unshift(k);
    const t = Date.parse(`${period === "month" ? `${k}-01` : k}T00:00:00Z`) / 1000 - TW - 1; // 前一個區間的最後一秒
    k = bucketKey(t, period);
  }
  const map = new Map(keys.map((key) => [key, { key, label: label(key, period), twd: 0, orders: 0 }]));
  for (const r of rows) {
    const b = map.get(bucketKey(r.paidAt ?? r.createdAt, period));
    const twd = toTwd(r.total - (r.refundedAmount ?? 0), r.currency);
    if (!b || twd == null) continue;
    b.twd += twd;
    b.orders++;
  }
  return [...map.values()];
}
