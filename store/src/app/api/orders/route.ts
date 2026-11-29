import { NextResponse } from "next/server";
import { trackingFromCookies } from "@/lib/ga-server";
import { metaFromRequest } from "@/lib/meta-track";
import { placeOrder } from "@/lib/place-order";
import { withMarket } from "@/market/server";

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  return withMarket(typeof body?.market === "string" ? body.market : null, async (m) => {
    const r = await placeOrder(body, m, { ...trackingFromCookies(req.headers.get("cookie")), ...metaFromRequest(req.headers) });
    return NextResponse.json(r.body, { status: r.status });
  });
}
