import "server-only";
import { asc, eq, gte } from "drizzle-orm";
import { db, schema } from "@/db";

/** 一次性：把最近 10 天的客服對話印到伺服器紀錄，用來檢查客戶反映的問題（Email、電話遮蔽） */
const K = "oneoff_chatdump_1210_v2";
/** 第一次印太快被紀錄服務丟掉一半：這次跳過已經讀到的對話，並放慢速度 */
const SEEN = new Set("03ce9753,06568719,08b259c7,0b8d23aa,121734ed,15463d69,16c297c8,17147b38,186274b6,1b1d3cdb,1b89563b,1c887202,1e3029e3,20ca3361,217d2d95,2182b20b,244c3e30,24ba1f58,26727e6f,2b183592,2fd2e1b9,332a1b42,34489481,35883edd,366c4683,383ba9e3,395d8348,3cacc12a,3cf38d55,3d22a92a,3ef8cb00,3f6ca408,3ff749c2,40af6509,40b730a1,41e57ccc,424ac707,425770fb,429ed391,43b4300b,468fc962,4c28aa69,4c68f3b1,4e85bac0,510d208f,51a8214b,560a1397,61d6c2db,65bb2375,67850949,6d3f10ea,6f93a21b,778fcf82,7c56eeee,85fdd838,8994cfa0,98d45d9a,9e978556,a07fe7cc,a96be35d,b2c13126,d2ad3dc9,ef93fd79,f286b11e".split(","));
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
  let n = 0;
  for (const r of rows.slice(0, 3000)) {
    if (SEEN.has(r.sessionId.slice(0, 8))) continue;
    if (++n % 20 === 0) await new Promise((ok) => setTimeout(ok, 150));
    if (r.sessionId !== last) {
      last = r.sessionId;
      const s = info.get(r.sessionId);
      console.log(`[chatdump] === ${r.sessionId.slice(0, 8)} ${r.market} mode=${s?.mode ?? "-"} needsHuman=${s?.needsHuman ?? "-"} reason=${s?.reason ? mask(s.reason) : "-"} page=${r.page ?? "-"}`);
    }
    const t = new Date(r.createdAt * 1000).toISOString().slice(5, 16);
    console.log(`[chatdump] ${r.sessionId.slice(0, 8)} ${t} ${r.role}: ${mask(r.text)}`);
  }
  await db.update(schema.settings).set({ value: "ok" }).where(eq(schema.settings.key, K));
}
