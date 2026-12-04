import { site } from "@/config/site";
import { NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { getUser } from "@/lib/auth";
import { aiConfig, whoOf } from "@/lib/ai-image";
import { AI_STYLES } from "@/lib/ai-styles";
import { withMarket } from "@/market/server";
import { categoryCounts } from "@/lib/catalog";
import { systemPrompt } from "@/lib/assistant/knowledge";
import { chat, type ChatTurn } from "@/lib/assistant/gemini";
import { trackingFromCookies } from "@/lib/ga-server";
import { attributionFromRequest } from "@/lib/attribution";
import { metaFromRequest } from "@/lib/meta-track";
import { ensureSession, escalate, touchUser } from "@/lib/chat-session";

export const maxDuration = 300;

/**
 * 線上客服（AI）。用量上限（環境變數可調）：CHAT_LIMIT_GUEST／CHAT_LIMIT_MEMBER 每人每天幾則（預設都是 200，一般下單對話約 15–30 則），
 * CHAT_DAILY_CAP 全站每天幾則（預設 8000）；管理員不受個人上限限制。沒有 AI_IMAGE_API_KEY 時整個功能關閉。
 */
const num = (v: string | undefined, d: number) => (v?.trim() && Number.isFinite(Number(v)) ? Math.max(0, Math.floor(Number(v))) : d);
const limits = () => ({ guest: num(process.env.CHAT_LIMIT_GUEST, 200), member: num(process.env.CHAT_LIMIT_MEMBER, 200), cap: num(process.env.CHAT_DAILY_CAP, 8000) });
const today = () => new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
const ipOf = (req: Request) => (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || req.headers.get("x-real-ip") || "unknown";

async function used(who: string) {
  const [r] = await db.select({ n: schema.aiUsage.count }).from(schema.aiUsage).where(and(eq(schema.aiUsage.who, who), eq(schema.aiUsage.day, today())));
  return r?.n ?? 0;
}
async function bump(who: string) {
  await db.insert(schema.aiUsage).values({ who, day: today(), count: 1 }).onConflictDoUpdate({ target: [schema.aiUsage.who, schema.aiUsage.day], set: { count: sql`${schema.aiUsage.count} + 1` } });
}

/** 前端開啟時查詢：功能有沒有開 */
export async function GET() {
  return NextResponse.json({ enabled: !!aiConfig(), styles: AI_STYLES.map(({ id, zh, en }) => ({ id, zh, en })) });
}

export async function POST(req: Request) {
  const cfg = aiConfig();
  if (!cfg) return NextResponse.json({ error: "線上客服尚未開放" }, { status: 404 });
  const body = (await req.json().catch(() => null)) as { images?: unknown; messages?: unknown; market?: unknown; sessionId?: unknown; page?: { path?: unknown; sku?: unknown; name?: unknown } } | null;
  const raw = Array.isArray(body?.messages) ? body!.messages : [];
  // 只取最近 16 則，每則最多 1500 字；最後一則必須是客戶的訊息
  const history: ChatTurn[] = raw.slice(-16).flatMap((x) => {
    const r = x as { role?: unknown; text?: unknown };
    const text = typeof r.text === "string" ? r.text.trim().slice(0, 1500) : "";
    // 真人客服的訊息也給 AI 看（標上客服人員），交還 AI 時才接得上
    if (text && r.role === "staff") return [{ role: "assistant" as const, text: `（客服人員）${text}` }];
    return text && (r.role === "user" || r.role === "assistant") ? [{ role: r.role, text }] : [];
  });
  while (history.length && history[0].role !== "user") history.shift();
  const last = history[history.length - 1];
  if (!last || last.role !== "user") return NextResponse.json({ error: "請輸入訊息" }, { status: 400 });
  const sessionId = typeof body?.sessionId === "string" && /^[\w-]{8,64}$/.test(body.sessionId) ? body.sessionId : "anon";
  const page = { path: typeof body?.page?.path === "string" ? body.page.path.slice(0, 200) : "/", productSku: typeof body?.page?.sku === "string" ? body.page.sku.slice(0, 30) : null, productName: typeof body?.page?.name === "string" ? body.page.name.slice(0, 120) : null };

  return withMarket(typeof body?.market === "string" ? body.market : null, async (m) => {
    const en = m.locale !== "zh-TW";
    // 已轉真人客服：AI 暫停，只記錄客戶訊息，等後台回覆
    const sess = sessionId !== "anon" ? await ensureSession(sessionId, m.code) : null;
    if (sess) await touchUser(sessionId);
    // 真人真的接手（回覆過或按了接手）才暫停 AI；舊版只轉接、沒人回覆的對話照常由 AI 回答
    if (sess?.mode === "human" && sess.lastStaffAt) {
      await db.insert(schema.chatLogs).values({ sessionId, market: m.code, role: "user", text: last.text, page: page.path }).catch((e) => console.error("[chat] log failed", e));
      return NextResponse.json({ human: true, text: null });
    }
    const user = await getUser();
    // 這段對話出現過的圖片：模型只能用這些網址
    const imgs = (Array.isArray(body?.images) ? body!.images : []).filter((u): u is string => typeof u === "string" && /^\/files\/uploads\/[\w-]+\.(?:png|jpe?g|webp)$/.test(u)).slice(-30);
    const imagesNote = imgs.length ? `\n\nIMAGES IN THIS CHAT (oldest first; the customer's uploads and images you created). Use only these exact URLs:\n${imgs.join("\n")}` : "";
    const who = whoOf(user?.id ?? null, ipOf(req));
    const L = limits();
    const [mine, all] = await Promise.all([used(`chat:${who}`), used("chat:all")]);
    if (all >= L.cap) return NextResponse.json({ error: en ? "Our assistant is very busy today. Please email us and we will help." : "今天的線上客服使用量已滿，請來信，我們會盡快協助。" }, { status: 429 });
    if (user?.role !== "admin" && mine >= (user ? L.member : L.guest)) return NextResponse.json({ error: en ? "You have reached today's message limit. Please email us for more help." : "今天的對話次數已用完，有問題請來信，我們會盡快回覆。" }, { status: 429 });
    await Promise.all([bump(`chat:${who}`), bump("chat:all")]);

    try {
      const cats = await categoryCounts(m);
      const out = await chat({ key: cfg.key, base: cfg.base, system: systemPrompt(m, cats, page, !!user) + imagesNote, history, m, who, isMember: !!user, user: user ? { id: user.id, email: user.email } : null, tracking: trackingOf(req.headers) });
      await db.insert(schema.chatLogs).values([
        { sessionId, market: m.code, role: "user", text: last.text, page: page.path },
        { sessionId, market: m.code, role: "assistant", text: out.text, page: page.path, meta: JSON.stringify({ tools: out.tools, model: out.model, products: out.ui.products.map((p) => p.sku), images: out.ui.images, actions: out.ui.actions.map((a) => a.url) }) },
      ]).catch((e) => console.error("[chat] log failed", e));
      if (out.ui.handoff && sess) await escalate(sessionId, m.code, out.ui.handoff, last.text);
      return NextResponse.json({ text: out.text, ...out.ui });
    } catch (e) {
      const msg = (e as Error).message;
      console.error("[chat] failed", msg);
      // AI 服務額度用完或暫時無法使用：直接轉真人客服（寄信通知店家），客人留在對話裡等回覆，不要只顯示錯誤
      if (sessionId !== "anon") {
        try {
          const text = en
            ? `Our assistant is temporarily unavailable, so I have passed your message to our team. We will reply here as soon as possible. For anything urgent, email ${site.contactEmail}.`
            : `AI 客服暫時無法使用，已幫你轉給真人客服，我們會盡快在這裡回覆你。急件請來信 ${site.contactEmail}。`;
          await db.insert(schema.chatLogs).values([
            { sessionId, market: m.code, role: "user", text: last.text, page: page.path },
            { sessionId, market: m.code, role: "assistant", text, page: page.path },
          ]).catch(() => {});
          await escalate(sessionId, m.code, `AI 客服無法回覆（${/402|credits|spending cap|quota/i.test(msg) ? "Google AI 額度用完" : "AI 服務錯誤"}）`, last.text);
          return NextResponse.json({ text, handoff: "ai_unavailable", products: [], images: [], actions: [] });
        } catch (e2) { console.error("[chat] handoff failed", (e2 as Error).message); }
      }
      return NextResponse.json({ error: en ? "Sorry, I could not answer just now. Please try again, or email us." : "抱歉，剛剛沒辦法回覆，請再試一次，或來信讓我們協助。" }, { status: 502 });
    }
  });
}

/** 客服代下單時跟著訂單存的追蹤資料（和結帳頁相同） */
function trackingOf(headers: Headers) {
  const ga = trackingFromCookies(headers.get("cookie")), attr = attributionFromRequest(headers);
  return { ...attr, ...ga, gclid: ga.gclid ?? attr.gclid ?? null, ...metaFromRequest(headers) };
}
