import "server-only";
import { asc, eq, gte } from "drizzle-orm";
import { db, schema } from "@/db";

/** 一次性：把最近 10 天的客服對話印到伺服器紀錄，用來檢查客戶反映的問題（Email、電話遮蔽） */
const K = "oneoff_chatdump_1210_v1";
const mask = (s: string) =>
  s.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[email]").replace(/\+?\d[\d\s-]{7,}\d/g, "[phone]").replace(/\s+/g, " ").slice(0, 400);

export async function oneoffChatDump() {
  const [done] = await db.select().from(schema.settings).where(eq(schema.settings.key, K));
  if (done) return;
  await db.insert(schema.settings).values({ key: K, value: "run" }).onConflictDoNothing();
  const since = Math.floor(Date.now() / 1000) - 10 * 86400;
  const sessions = await db.select().from(schema.chatSessions).where(gte(schema.chatSessions.updatedAt, since));
  const info = new Map(sessions.map((s) => [s.id, s]));
  const rows = await db.select().from(schema.chatLogs).where(gte(schema.chatLogs.createdAt, since)).orderBy(asc(schema.chatLogs.sessionId), asc(schema.chatLogs.id));
  console.log(`[chatdump] sessions=${sessions.length} messages=${rows.length}`);
  let last = "";
  for (const r of rows.slice(0, 3000)) {
    if (r.sessionId !== last) {
      last = r.sessionId;
      const s = info.get(r.sessionId);
      console.log(`[chatdump] === ${r.sessionId.slice(0, 8)} ${r.market} mode=${s?.mode ?? "-"} needsHuman=${s?.needsHuman ?? "-"} reason=${s?.reason ?? "-"} page=${r.page ?? "-"}`);
    }
    const t = new Date(r.createdAt * 1000).toISOString().slice(5, 16);
    console.log(`[chatdump] ${r.sessionId.slice(0, 8)} ${t} ${r.role}: ${mask(r.text)}`);
  }
  await db.update(schema.settings).set({ value: "ok" }).where(eq(schema.settings.key, K));
}
