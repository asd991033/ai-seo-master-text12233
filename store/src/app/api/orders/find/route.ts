import { NextResponse } from "next/server";
import { withMarket } from "@/market/server";
import { sendOrderLinks } from "@/lib/order-notify";

/**
 * 「找不到訂單」：把這個 Email 下過的訂單連結寄到該信箱。
 * 不論有沒有訂單都回一樣的結果，不透露某個 Email 是否下過單。
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { email?: unknown; market?: unknown } | null;
  const email = typeof body?.email === "string" ? body.email : "";
  return withMarket(typeof body?.market === "string" ? body.market : null, async (m) => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return NextResponse.json({ ok: false }, { status: 400 });
    await sendOrderLinks(email, m);
    return NextResponse.json({ ok: true });
  });
}
