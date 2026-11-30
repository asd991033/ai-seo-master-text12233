import { NextResponse } from "next/server";
import { ensureSession, escalate, setMode } from "@/lib/chat-session";

/** 客戶在視窗裡切換：human 找真人客服、ai 改回 AI 客服 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { sessionId?: unknown; mode?: unknown; market?: unknown } | null;
  const id = typeof body?.sessionId === "string" && /^[\w-]{8,64}$/.test(body.sessionId) ? body.sessionId : null;
  if (!id) return NextResponse.json({ error: "bad session" }, { status: 400 });
  const market = typeof body?.market === "string" ? body.market.slice(0, 4) : "tw";
  await ensureSession(id, market);
  if (body?.mode === "human") await escalate(id, market, "客戶按了「找真人客服」", "");
  else await setMode(id, "ai", { needsHuman: false });
  return NextResponse.json({ ok: true, mode: body?.mode === "human" ? "human" : "ai" });
}
