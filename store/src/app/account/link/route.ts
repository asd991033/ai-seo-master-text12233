import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { localize } from "@/config/markets";
import { withMarket } from "@/market/server";
import { claimGuestOrders, consumeToken } from "@/lib/account-tokens";
import { createSession } from "@/lib/auth";

/** 確認信的連結：Email 是本人的 → 把之前沒登入下的訂單加入帳號，並登入 */
export async function GET(req: Request) {
  return withMarket(req, async (m) => {
    const token = new URL(req.url).searchParams.get("token") ?? "";
    const userId = await consumeToken(token, "link");
    const [user] = userId ? await db.select().from(schema.users).where(eq(schema.users.id, userId)) : [];
    const base = (process.env.SITE_URL ?? new URL(req.url).origin).replace(/\/$/, "");
    if (!user) return NextResponse.redirect(`${base}${localize("/account", m)}?linked=bad`);
    const n = await claimGuestOrders(user.id, user.email);
    await createSession(user.id);
    return NextResponse.redirect(`${base}${localize("/account", m)}?linked=${n}`);
  });
}
