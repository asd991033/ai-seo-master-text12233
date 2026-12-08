import { desc, eq, gte, inArray } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { chatLogs, chatSessions, designs } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { setMode, staffReply } from "@/lib/chat-session";
import { AutoRefresh } from "@/components/admin/AutoRefresh";

export const dynamic = "force-dynamic";

const fmt = (sec: number) => new Date(sec * 1000).toLocaleString("zh-TW", { timeZone: "Asia/Taipei", hour12: false });
const PHOTO = /\n?\[photo: (\/files\/uploads\/[\w-]+\.(?:png|jpe?g|webp))\]/;
const DESIGN = /\n?\[design: ([\w-]+)\]/;
const PREVIEW = /\n?\[preview: [\w-]+\]/;
const okId = (v: unknown) => (typeof v === "string" && /^[\w-]{8,64}$/.test(v) ? v : null);

async function reply(fd: FormData) {
  "use server";
  await requireAdmin();
  const id = okId(fd.get("s")), text = String(fd.get("text") ?? "").trim();
  if (id && text) await staffReply(id, text);
  redirect(`/admin/chats?s=${encodeURIComponent(id ?? "")}`);
}

async function changeMode(fd: FormData) {
  "use server";
  await requireAdmin();
  const id = okId(fd.get("s")), action = fd.get("action");
  if (id) {
    if (action === "take") await setMode(id, "human", { needsHuman: false, staff: true });
    else if (action === "ai") await setMode(id, "ai", { needsHuman: false });
    else if (action === "done") {
      const [s] = await db.select().from(chatSessions).where(eq(chatSessions.id, id));
      await setMode(id, s?.mode ?? "ai", { needsHuman: false });
    }
  }
  redirect(`/admin/chats?s=${encodeURIComponent(id ?? "")}`);
}

function Badge({ s }: { s?: { mode: string; needsHuman: boolean } | null }) {
  if (s?.needsHuman) return <span className="rounded-full bg-danger px-2 py-0.5 text-[11px] font-bold text-white">待真人回覆</span>;
  if (s?.mode === "human") return <span className="rounded-full bg-ink px-2 py-0.5 text-[11px] font-bold text-white">真人接手中</span>;
  return <span className="rounded-full bg-sand px-2 py-0.5 text-[11px] text-mute">AI</span>;
}

/** 線上客服：所有對話（AI 與真人），可以直接回覆客戶、接手或交還 AI */
export default async function AdminChats({ searchParams }: { searchParams: Promise<{ s?: string }> }) {
  await requireAdmin();
  const { s } = await searchParams;
  const id = okId(s);

  if (id) {
    const [rows, [sess]] = await Promise.all([
      db.select().from(chatLogs).where(eq(chatLogs.sessionId, id)).orderBy(chatLogs.createdAt, chatLogs.id),
      db.select().from(chatSessions).where(eq(chatSessions.id, id)),
    ]);
    type Meta = { tools?: string[]; images?: string[]; actions?: string[]; layouts?: { designId?: string; sku?: string; failed?: string }[] };
    const metaOf = (m: string | null): Meta => { try { return JSON.parse(m ?? "{}"); } catch { return {}; } };
    // AI 排版的設計稿：從設計資料讀示意圖（每一面）
    const ids = [...new Set(rows.flatMap((r) => [...(metaOf(r.meta).layouts ?? []).map((l) => l.designId), DESIGN.exec(r.text)?.[1]]).filter((x): x is string => !!x))];
    const dRows = ids.length ? await db.select({ id: designs.id, previewUrl: designs.previewUrl, data: designs.data }).from(designs).where(inArray(designs.id, ids.slice(0, 200))) : [];
    const shots = new Map(dRows.map((d) => {
      const faces = Object.values(d.data ?? {}).map((x) => x.mockupUrl).filter((u): u is string => !!u);
      return [d.id, faces.length ? faces : d.previewUrl ? [d.previewUrl] : []];
    }));
    const DesignShots = ({ id: did, label }: { id: string; label: string }) => (
      <div className="mb-2">
        <div className="mb-1 text-xs font-bold">{label}（設計 {did}）</div>
        <div className="flex flex-wrap gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {(shots.get(did) ?? []).map((u) => <a key={u} href={u} target="_blank" rel="noopener noreferrer"><img src={u} alt="" className="h-40 rounded-lg border border-line bg-white object-contain" /></a>)}
          {!shots.get(did)?.length && <span className="text-xs text-mute">（找不到示意圖）</span>}
        </div>
      </div>
    );
    return (
      <>
        <AutoRefresh seconds={6} />
        <a href="/admin/chats" className="text-sm text-mute hover:text-ink">← 所有對話</a>
        <div className="mt-2 mb-4 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold">對話內容</h1>
          <Badge s={sess} />
          {sess?.reason && <span className="text-sm text-mute">原因：{sess.reason}</span>}
        </div>

        <form action={changeMode} className="mb-6 flex flex-wrap gap-2">
          <input type="hidden" name="s" value={id} />
          {sess?.mode !== "human" && <button name="action" value="take" className="btn-primary px-4 py-2 text-sm">接手對話（AI 暫停）</button>}
          {sess?.mode === "human" && <button name="action" value="ai" className="btn-outline px-4 py-2 text-sm">交還 AI 客服</button>}
          {sess?.needsHuman && <button name="action" value="done" className="btn-outline px-4 py-2 text-sm">標記已處理</button>}
        </form>

        <div className="max-w-3xl space-y-3">
          {rows.map((r) => {
            const meta = metaOf(r.meta);
            const photo = PHOTO.exec(r.text)?.[1];
            const design = DESIGN.exec(r.text)?.[1];
            const text = r.text.replace(PHOTO, "").replace(DESIGN, "").replace(PREVIEW, "").trim();
            const who = r.role === "user" ? "客戶" : r.role === "staff" ? "客服人員（你）" : "AI";
            const tone = r.role === "user" ? "ml-auto bg-sand" : r.role === "staff" ? "border-ink bg-ink text-white" : "bg-white";
            return (
              <div key={r.id} className={`card max-w-[85%] p-4 text-sm ${tone}`}>
                <div className={`mb-1 text-xs ${r.role === "staff" ? "text-white/70" : "text-mute"}`}>{who}・{fmt(r.createdAt)}{r.page ? `・${r.page}` : ""}{meta.tools?.length ? `・工具：${meta.tools.join(", ")}` : ""}</div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {photo && <a href={photo} target="_blank" rel="noopener noreferrer"><img src={photo} alt="" className="mb-2 max-h-48 rounded-lg border border-line" /></a>}
                {meta.layouts?.map((l, k) => l.designId
                  ? <DesignShots key={k} id={l.designId} label={`AI 排版示意圖${l.sku ? `・${l.sku}` : ""}`} />
                  : <div key={k} className="mb-2 text-xs text-danger">排版失敗{l.sku ? `（${l.sku}）` : ""}：{l.failed}</div>)}
                {design && <DesignShots id={design} label="✓ 客戶已確認排版" />}
                <div className="whitespace-pre-wrap">{text.replace(/\*\*(.+?)\*\*/g, "$1").replace(/^#{1,6}\s+/gm, "")}</div>
                {!!meta.images?.length && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {meta.images.map((u) => <a key={u} href={u} target="_blank" rel="noopener noreferrer"><img src={u} alt="" className="h-28 rounded-lg border border-line bg-white object-contain" /></a>)}
                  </div>
                )}
                {!!meta.actions?.length && <div className="mt-2 space-y-0.5 text-xs text-mute">{meta.actions.map((u) => <div key={u} className="truncate">按鈕：{u}</div>)}</div>}
              </div>
            );
          })}
        </div>

        <form action={reply} className="card sticky bottom-4 mt-6 max-w-3xl space-y-2 p-4">
          <input type="hidden" name="s" value={id} />
          <label className="label" htmlFor="reply">回覆客戶（送出後 AI 會暫停，客戶幾秒內就會在視窗看到）</label>
          <textarea id="reply" name="text" rows={3} required maxLength={2000} className="input" placeholder="輸入要回覆客戶的內容…" />
          <button className="btn-primary px-5 py-2 text-sm">送出回覆</button>
        </form>
      </>
    );
  }

  const since = Math.floor(Date.now() / 1000) - 30 * 86400;
  const recent = await db.select().from(chatLogs).where(gte(chatLogs.createdAt, since)).orderBy(desc(chatLogs.createdAt)).limit(3000);
  const sessions = new Map<string, { last: number; market: string; first: string; lastText: string; count: number }>();
  for (const r of recent) {
    const x = sessions.get(r.sessionId) ?? { last: r.createdAt, market: r.market, first: "", lastText: "", count: 0 };
    x.count++;
    if (r.role === "user") { x.first = r.text; if (!x.lastText) x.lastText = r.text; } // 由新到舊：first 最後留下第一句，lastText 是最新一句
    sessions.set(r.sessionId, x);
  }
  // 等待真人回覆、但最近沒有文字紀錄的對話（例如客戶只按了「找真人客服」）也要列出
  const pending = await db.select().from(chatSessions).where(eq(chatSessions.needsHuman, true));
  for (const p of pending) if (!sessions.has(p.id)) sessions.set(p.id, { last: p.updatedAt, market: p.market, first: "（客戶按了「找真人客服」）", lastText: "", count: 0 });
  const ids = [...sessions.keys()];
  const states = ids.length ? await db.select().from(chatSessions).where(inArray(chatSessions.id, ids.slice(0, 900))) : [];
  const stateOf = new Map(states.map((x) => [x.id, x]));
  // 待真人回覆的排最前面，其次是真人接手中，再來依時間
  const rank = (k: string) => (stateOf.get(k)?.needsHuman ? 0 : stateOf.get(k)?.mode === "human" ? 1 : 2);
  const list = ids.sort((a, b) => rank(a) - rank(b) || sessions.get(b)!.last - sessions.get(a)!.last).slice(0, 200);
  const waiting = states.filter((x) => x.needsHuman).length;
  const clean = (t: string) => t.replace(PHOTO, " 📷").replace(DESIGN, " ✓排版").replace(PREVIEW, "");
  return (
    <>
      <AutoRefresh seconds={10} />
      <h1 className="mb-2 text-2xl font-bold">線上客服</h1>
      <p className="mb-6 text-sm text-mute">
        最近 30 天的客服對話（共 {sessions.size} 段）。{waiting > 0 ? <b className="text-danger">有 {waiting} 段等待真人回覆。</b> : "目前沒有等待真人回覆的對話。"}
        點進去可以看完整內容、直接回覆客戶，或接手 / 交還 AI。AI 轉接時也會寄信通知。
      </p>
      {list.length === 0 ? <p className="text-sm text-mute">目前還沒有對話。</p> : (
        <div className="card divide-y divide-line">
          {list.map((k) => {
            const x = sessions.get(k)!, st = stateOf.get(k);
            return (
              <a key={k} href={`/admin/chats?s=${encodeURIComponent(k)}`} className={`flex items-center gap-4 p-4 text-sm hover:bg-sand/50 ${st?.needsHuman ? "bg-danger/5" : ""}`}>
                <span className="w-36 shrink-0 text-xs text-mute">{fmt(x.last)}</span>
                <span className="w-10 shrink-0 text-xs text-mute uppercase">{x.market}</span>
                <span className="w-24 shrink-0"><Badge s={st} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{clean(x.first)}</span>
                  {st?.needsHuman && st.reason && <span className="block truncate text-xs text-danger">{st.reason}</span>}
                  {x.lastText && x.lastText !== x.first && <span className="block truncate text-xs text-mute">最新：{clean(x.lastText)}</span>}
                </span>
                <span className="shrink-0 text-xs text-mute">{x.count} 則</span>
              </a>
            );
          })}
        </div>
      )}
    </>
  );
}
