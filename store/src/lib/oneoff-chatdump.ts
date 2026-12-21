import "server-only";
import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";

/** 一次性：把所有客服對話印到伺服器紀錄，用來分析客戶遇到的問題（Email、電話遮蔽）。
 *  每行有流水號，讀紀錄時可以檢查有沒有被紀錄服務丟掉；印得很慢，避免被丟 */
const K = "oneoff_chatdump_1221_all";
const mask = (s: string) =>
  s.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[email]").replace(/\+?\d[\d\s-]{7,}\d/g, "[phone]").replace(/\b[A-Z][12]\d{8}\b/g, "[id]").replace(/\s+/g, " ");

export async function oneoffChatDump() {
  const [done] = await db.select().from(schema.settings).where(eq(schema.settings.key, K));
  if (done) return;
  await db.insert(schema.settings).values({ key: K, value: "run" }).onConflictDoNothing();
  const sessions = await db.select().from(schema.chatSessions);
  const info = new Map(sessions.map((s) => [s.id, s]));
  const rows = await db.select().from(schema.chatLogs).orderBy(asc(schema.chatLogs.sessionId), asc(schema.chatLogs.id));
  let seq = 0;
  const out = async (line: string) => {
    console.log(`[cd2 ${++seq}] ${line}`);
    if (seq % 10 === 0) await new Promise((ok) => setTimeout(ok, 400));
  };
  await out(`START sessions=${sessions.length} messages=${rows.length}`);
  let last = "";
  for (const r of rows) {
    if (r.sessionId !== last) {
      last = r.sessionId;
      const s = info.get(r.sessionId);
      await out(`=== ${r.sessionId.slice(0, 8)} ${r.market} mode=${s?.mode ?? "-"} human=${s?.needsHuman ? 1 : 0} reason=${s?.reason ? mask(s.reason).slice(0, 200) : "-"} page=${r.page ?? "-"}`);
    }
    const t = new Date((r.createdAt + 8 * 3600) * 1000).toISOString().slice(2, 16).replace("T", " ");
    // 客人與客服人員的話全文（最多 600 字），AI 的回覆前 300 字就夠判斷
    await out(`${r.sessionId.slice(0, 8)} ${t} ${r.role}: ${mask(r.text).slice(0, r.role === "assistant" ? 300 : 600)}`);
  }
  await out(`END total=${seq + 1}`);
  await db.update(schema.settings).set({ value: "ok" }).where(eq(schema.settings.key, K));
}
