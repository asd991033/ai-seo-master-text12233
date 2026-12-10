import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { guestUserId } from "@/lib/order-access";

/**
 * 會員帳號的一次性連結：
 *   reset：忘記密碼，1 小時內有效
 *   link：確認 Email 是本人的，把之前沒登入時用這個 Email 下的訂單加入帳號，7 天內有效
 * 資料庫只存 token 的 sha256，用過就刪掉。
 */
export type TokenKind = "reset" | "link";
const TTL: Record<TokenKind, number> = { reset: 3600, link: 7 * 86400 };
const hash = (t: string) => createHash("sha256").update(t).digest("hex");
const now = () => Math.floor(Date.now() / 1000);

/** 同一個帳號、同一種連結，2 分鐘內不重複寄（避免被拿來灌信） */
export async function recentlySent(userId: number, kind: TokenKind, seconds = 120) {
  const [row] = await db.select({ id: schema.authTokens.id }).from(schema.authTokens)
    .where(and(eq(schema.authTokens.userId, userId), eq(schema.authTokens.kind, kind), gt(schema.authTokens.createdAt, now() - seconds))).limit(1);
  return !!row;
}

export async function createToken(userId: number, kind: TokenKind): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  // 順便清掉過期的連結
  await db.delete(schema.authTokens).where(sql`${schema.authTokens.expiresAt} < ${now()}`);
  await db.insert(schema.authTokens).values({ id: hash(token), userId, kind, expiresAt: now() + TTL[kind], createdAt: now() });
  return token;
}

/** 確認連結有效（不刪除），回傳帳號編號 */
export async function peekToken(token: string, kind: TokenKind): Promise<number | null> {
  if (!/^[\w-]{20,80}$/.test(token)) return null;
  const [row] = await db.select().from(schema.authTokens).where(and(eq(schema.authTokens.id, hash(token)), eq(schema.authTokens.kind, kind), gt(schema.authTokens.expiresAt, now())));
  return row?.userId ?? null;
}

/** 使用連結：有效就刪掉（只能用一次），回傳帳號編號 */
export async function consumeToken(token: string, kind: TokenKind): Promise<number | null> {
  if (!/^[\w-]{20,80}$/.test(token)) return null;
  const [row] = await db.delete(schema.authTokens).where(and(eq(schema.authTokens.id, hash(token)), eq(schema.authTokens.kind, kind), gt(schema.authTokens.expiresAt, now()))).returning();
  if (row && kind === "reset") await db.delete(schema.authTokens).where(and(eq(schema.authTokens.userId, row.userId), eq(schema.authTokens.kind, "reset")));
  return row?.userId ?? null;
}

const sameEmail = (email: string) => sql`lower(trim(${schema.orders.contactEmail})) = ${email.trim().toLowerCase()}`;

/** 之前沒登入、用這個 Email 下的訂單有幾筆（還掛在訪客帳號底下） */
export async function guestOrderCount(email: string): Promise<number> {
  const guest = await guestUserId();
  const [r] = await db.select({ n: sql<number>`count(*)` }).from(schema.orders).where(and(eq(schema.orders.userId, guest), sameEmail(email)));
  return Number(r?.n ?? 0);
}

/** 把之前沒登入下的訂單加入帳號（只在確認過 Email 是本人之後呼叫）。回傳加入幾筆 */
export async function claimGuestOrders(userId: number, email: string): Promise<number> {
  const guest = await guestUserId();
  if (guest === userId) return 0;
  const rows = await db.update(schema.orders).set({ userId }).where(and(eq(schema.orders.userId, guest), sameEmail(email))).returning({ id: schema.orders.id });
  if (rows.length) console.log(`[account] user ${userId}: linked ${rows.length} guest order(s)`);
  return rows.length;
}
