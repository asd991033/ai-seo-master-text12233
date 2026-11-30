import { NextResponse } from "next/server";
import { getSession, staffMessagesAfter } from "@/lib/chat-session";

export const dynamic = "force-dynamic";

/** 客服視窗定時同步：目前是 AI 還是真人客服，以及新的真人客服訊息 */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const id = u.searchParams.get("sessionId") ?? "";
  if (!/^[\w-]{8,64}$/.test(id)) return NextResponse.json({ mode: "ai", needsHuman: false, messages: [] });
  const after = Math.max(0, Math.floor(Number(u.searchParams.get("after")) || 0));
  const s = await getSession(id);
  if (!s) return NextResponse.json({ mode: "ai", needsHuman: false, messages: [] });
  return NextResponse.json({ mode: s.mode === "human" && s.lastStaffAt ? "human" : "ai", needsHuman: s.needsHuman, messages: await staffMessagesAfter(id, after) }, { headers: { "Cache-Control": "no-store" } });
}
