import { SITEMAP_HEADERS, sitemapFile } from "@/lib/sitemaps";

export const dynamic = "force-dynamic";

/** 單一國家站的 sitemap：/sitemaps/us.xml（過大時 /sitemaps/us-1.xml…） */
export async function GET(_: Request, { params }: { params: Promise<{ file: string }> }) {
  const m = /^([a-z]{2}(?:-\d+)?)\.xml$/.exec((await params).file);
  const xml = m ? await sitemapFile(m[1]) : null;
  if (!xml) return new Response("Not found", { status: 404 });
  return new Response(xml, { headers: SITEMAP_HEADERS });
}
