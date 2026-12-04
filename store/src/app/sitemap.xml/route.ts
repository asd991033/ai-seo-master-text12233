import { SITEMAP_HEADERS, sitemapIndex } from "@/lib/sitemaps";

export const dynamic = "force-dynamic";

/** Sitemap 索引：列出各國家站的 sitemap */
export async function GET() {
  return new Response(await sitemapIndex(), { headers: SITEMAP_HEADERS });
}
