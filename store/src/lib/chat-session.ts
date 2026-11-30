import "server-only";
import { and, eq, gt } from "drizzle-orm";
import { db, schema } from "@/db";
import { sendMail } from "@/lib/mail";
import { site } from "@/config/site";
import { baseUrl } from "@/lib/seo";

const nowSec = () => Math.floor(Date.now() / 1000);
export type ChatSession = typeof schema.chatSessions.$inferSelect;

/** 取得對話狀態（沒有就建立一筆） */
export async function ensureSession(id: string, market: string): Promise<ChatSession> {
  const [hit] = await db.select().from(schema.chatSessions).where(eq(schema.chatSessions.id, id));
  if (hit) return hit;
  const [row] = await db.insert(schema.chatSessions).values({ id, market }).onConflictDoNothing().returning();
  return row ?? (await db.select().from(schema.chatSessions).where(eq(schema.chatSessions.id, id)))[0];
}

export async function getSession(id: string): Promise<ChatSession | null> {
  const [hit] = await db.select().from(schema.chatSessions).where(eq(schema.chatSessions.id, id));
  return hit ?? null;
}

export async function touchUser(id: string) {
  await db.update(schema.chatSessions).set({ lastUserAt: nowSec(), updatedAt: nowSec() }).where(eq(schema.chatSessions.id, id));
}

export async function setMode(id: string, mode: "ai" | "human", opts: { needsHuman?: boolean; reason?: string | null; staff?: boolean } = {}) {
  await db.update(schema.chatSessions)
    .set({ mode, updatedAt: nowSec(), ...(opts.staff ? { lastStaffAt: nowSec() } : {}), ...(opts.needsHuman !== undefined ? { needsHuman: opts.needsHuman } : {}), ...(opts.reason !== undefined ? { reason: opts.reason } : {}) })
    .where(eq(schema.chatSessions.id, id));
}

/** 轉真人客服：標記待處理並寄信通知店家。AI 不暫停（在真人回覆或按「接手」前繼續協助客戶，避免客戶卡住） */
export async function escalate(id: string, market: string, reason: string, lastText: string) {
  await ensureSession(id, market);
  const s = await getSession(id);
  await setMode(id, s?.mode ?? "ai", { needsHuman: true, reason: reason.slice(0, 300) });
  if (s?.needsHuman) return; // 已經通知過，不重複寄信
  const to = process.env.CHAT_NOTIFY_EMAIL?.trim() || site.contactEmail;
  const link = `${baseUrl()}/admin/chats?s=${encodeURIComponent(id)}`;
  const esc = (x: string) => x.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  await sendMail({
    to,
    subject: `【線上客服】需要真人協助：${reason.slice(0, 40)}`,
    text: `有客戶需要真人客服協助。\n原因：${reason}\n客戶最後的訊息：${lastText}\n\n到後台回覆：${link}`,
    html: `<p>有客戶需要真人客服協助。</p><p><b>原因：</b>${esc(reason)}</p><p><b>客戶最後的訊息：</b>${esc(lastText)}</p><p><a href="${link}">到後台回覆</a></p>`,
  }).catch((e) => console.error("[chat] notify mail failed", (e as Error).message));
}

/** 客戶端同步：某個訊息編號之後的真人客服訊息 */
export async function staffMessagesAfter(id: string, after: number) {
  return db.select({ id: schema.chatLogs.id, text: schema.chatLogs.text, createdAt: schema.chatLogs.createdAt })
    .from(schema.chatLogs)
    .where(and(eq(schema.chatLogs.sessionId, id), eq(schema.chatLogs.role, "staff"), gt(schema.chatLogs.id, after)))
    .orderBy(schema.chatLogs.id)
    .limit(50);
}

/** 後台回覆 */
export async function staffReply(id: string, text: string) {
  const s = await getSession(id);
  await db.insert(schema.chatLogs).values({ sessionId: id, market: s?.market ?? "tw", role: "staff", text: text.slice(0, 2000) });
  await db.update(schema.chatSessions).set({ mode: "human", needsHuman: false, lastStaffAt: nowSec(), updatedAt: nowSec() }).where(eq(schema.chatSessions.id, id));
}
