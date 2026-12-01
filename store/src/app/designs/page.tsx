import Link from "@/components/Link";
import type { Metadata } from "next";
import { initMarket } from "@/market/server";
import { t } from "@/i18n";
import { alts, breadcrumbLd, itemListLd } from "@/lib/seo";
import { JsonLd } from "@/components/JsonLd";
import { listDesignProducts } from "@/lib/design-products";
import { DesignCard } from "@/components/DesignCard";

export const dynamic = "force-dynamic";

type SP = { product?: string };

export async function generateMetadata(): Promise<Metadata> {
  await initMarket();
  return { title: t.designs.zoneMetaTitle, description: t.designs.zoneMetaDesc, alternates: alts("/designs") };
}

/** 設計款專區：所有現成設計，可依商品篩選 */
export default async function DesignsPage({ searchParams }: { searchParams: Promise<SP> }) {
  await initMarket();
  const sp = await searchParams;
  const all = await listDesignProducts();
  const groups = [...new Map(all.map((d) => [d.productId, d.productName])).entries()];
  const pid = Number(sp.product);
  const list = groups.some(([id]) => id === pid) ? all.filter((d) => d.productId === pid) : all;
  return (
    <div className="container-x pt-8 pb-20">
      <JsonLd data={breadcrumbLd([[t.blog.home, "/"], [t.designs.title, "/designs"]])} />
      <JsonLd data={itemListLd(t.designs.title, list.slice(0, 50).map((d) => ({ name: d.title, path: `/designs/${d.slug}`, image: d.image ?? undefined })))} />
      <div className="eyebrow">{t.designs.eyebrow}</div>
      <h1 className="mt-3 text-[32px] md:text-[40px]">{t.designs.title}</h1>
      <p className="mt-3 max-w-2xl text-[13.5px] leading-relaxed text-mute">{t.designs.lead}</p>
      {groups.length > 1 && (
        <div className="-mx-4 mt-8 flex gap-2 overflow-x-auto px-4 pb-1">
          <Link href="/designs" className={`shrink-0 ${list === all ? "chip-on" : "chip"}`}>{t.designs.all}</Link>
          {groups.map(([id, name]) => <Link key={id} href={`/designs?product=${id}`} className={`shrink-0 ${id === pid ? "chip-on" : "chip"}`}>{name}</Link>)}
        </div>
      )}
      <div className="mt-6 text-[12.5px] text-mute">{t.designs.count(list.length)}</div>
      {list.length ? (
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 lg:gap-5">
          {list.map((d) => <DesignCard key={d.slug} d={d} />)}
        </div>
      ) : <p className="mt-10 text-sm text-mute">{t.designs.empty}</p>}
    </div>
  );
}
