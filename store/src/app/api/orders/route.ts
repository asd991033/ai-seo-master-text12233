import { NextResponse } from "next/server";
import { trackingFromCookies } from "@/lib/ga-server";
import { metaFromRequest } from "@/lib/meta-track";
import { attributionFromRequest } from "@/lib/attribution";
import { placeOrder } from "@/lib/place-order";
import { withMarket } from "@/market/server";

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  return withMarket(typeof body?.market === "string" ? body.market : null, async (m) => {
    const ga = trackingFromCookies(req.headers.get("cookie")), attr = attributionFromRequest(req.headers);
    const r = await placeOrder(body, m, { ...attr, ...ga, gclid: ga.gclid ?? attr.gclid ?? null, ...metaFromRequest(req.headers) });
    return NextResponse.json(r.body, { status: r.status });
  });
}
