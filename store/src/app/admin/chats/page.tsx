import { desc, eq, gte } from "drizzle-orm";
import { db } from "@/db";
import { chatLogs } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

const fmt = (sec: number) => new Date(sec * 1000).toLocaleString("zh-TW", { timeZone: "Asia/Taipei", hour12: false });

/** AI 客服對話紀錄：看客戶最近問了什麼、AI 怎麼回答 */
export default async function AdminChats({ searchParams }: { searchParams: Promise<{ s?: string }> }) {
  await requireAdmin();
  const { s } = await searchParams;
  if (s) {
    const rows = await db.select().from(chatLogs).where(eq(chatLogs.sessionId, s)).orderBy(chatLogs.createdAt, chatLogs.id);
    return (
      <>
        <a href="/admin/chats" className="text-sm text-mute hover:text-ink">← 所有對話</a>
        <h1 className="mt-2 mb-6 text-2xl font-bold">對話內容</h1>
        <div className="space-y-3">
          {rows.map((r) => {
            let meta: { tools?: string[]; products?: number; images?: number } = {};
            try { meta = JSON.parse(r.meta ?? "{}"); } catch { /* 舊資料 */ }
            return (
              <div key={r.id} className={`card max-w-3xl p-4 text-sm ${r.role === "user" ? "ml-auto bg-sand" : ""}`}>
                <div className="mb-1 text-xs text-mute">{r.role === "user" ? "客戶" : "AI"}・{fmt(r.createdAt)}{r.page ? `・${r.page}` : ""}{meta.tools?.length ? `・工具：${meta.tools.join(", ")}` : ""}</div>
                <div className="whitespace-pre-wrap">{r.text}</div>
              </div>
            );
          })}
        </div>
      </>
    );
  }
  const since = Math.floor(Date.now() / 1000) - 30 * 86400;
  const recent = await db.select().from(chatLogs).where(gte(chatLogs.createdAt, since)).orderBy(desc(chatLogs.createdAt)).limit(2000);
  const sessions = new Map<string, { last: number; market: string; first: string; count: number }>();
  for (const r of recent) {
    const x = sessions.get(r.sessionId) ?? { last: r.createdAt, market: r.market, first: "", count: 0 };
    x.count++;
    if (r.role === "user") x.first = r.text; // 由新到舊，最後留下的是第一句
    sessions.set(r.sessionId, x);
  }
  const list = [...sessions.entries()].slice(0, 200);
  return (
    <>
      <h1 className="mb-2 text-2xl font-bold">AI 客服對話</h1>
      <p className="mb-6 text-sm text-mute">最近 30 天客戶和 AI 客服的對話（共 {sessions.size} 段）。點進去可看完整內容。</p>
      {list.length === 0 ? <p className="text-sm text-mute">目前還沒有對話。</p> : (
        <div className="card divide-y divide-line">
          {list.map(([id, x]) => (
            <a key={id} href={`/admin/chats?s=${encodeURIComponent(id)}`} className="flex items-center gap-4 p-4 text-sm hover:bg-sand/50">
              <span className="w-36 shrink-0 text-xs text-mute">{fmt(x.last)}</span>
              <span className="w-10 shrink-0 text-xs uppercase text-mute">{x.market}</span>
              <span className="min-w-0 flex-1 truncate">{x.first.replace(/\n?\[photo: [^\]]+\]/, " 📷")}</span>
              <span className="shrink-0 text-xs text-mute">{x.count} 則</span>
            </a>
          ))}
        </div>
      )}
    </>
  );
}
