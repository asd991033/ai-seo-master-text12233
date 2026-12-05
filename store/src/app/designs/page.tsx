import Link from "@/components/Link";
import { fitDesc, fitTitle, noEndPunct } from "@/lib/meta-fit";
import type { Metadata } from "next";
import { currentMarket, initMarket } from "@/market/server";
import { t } from "@/i18n";
import { alts, breadcrumbLd, faqLd, itemListLd } from "@/lib/seo";
import { OCCASION_GUIDES } from "@/config/occasion-guides";
import { responsive } from "@/lib/img";
import { JsonLd } from "@/components/JsonLd";
import { listDesignProducts, type DesignCard as Card } from "@/lib/design-products";
import { DesignCard } from "@/components/DesignCard";
import { Slider } from "@/components/Slider";
import { CHARACTERS, LINE_LABEL } from "@/config/characters";
import { OCCASIONS, SERIES_PHOTO, occasionByKey, occasionName, occasionTag } from "@/config/occasions";
import { tr } from "@/lib/tr";
import { currentMarket as __cm } from "@/market/server";
/** 法、西、義、德、巴西站：英文文案翻成當地語言 */
const T = (s: string) => tr(s, __cm().locale);
/** 送禮建議：法、西…站用英文版翻譯（範例文字是印在商品上的英文，不翻） */
function guideOf(key: string, en: boolean) {
  const g = OCCASION_GUIDES[key]?.[en ? "en" : "zh"];
  if (!g || !en) return g;
  return { ...g, title: T(g.title), intro: g.intro.map(T), tips: g.tips.map(T), faq: g.faq.map((f) => ({ q: T(f.q), a: T(f.a) })) };
}

export const dynamic = "force-dynamic";

type SP = { product?: string; for?: string; type?: string; character?: string };

export async function generateMetadata({ searchParams }: { searchParams: Promise<SP> }): Promise<Metadata> {
  await initMarket();
  const sp = await searchParams, en = currentMarket().locale !== "zh-TW";
  const o = occasionByKey(sp.for);
  if (o) {
    const g = guideOf(o.key, en);
    return { title: g ? `${g.title}｜${((en) ? T(occasionName(o, true)) : occasionName(o, false))}` : `${((en) ? T(occasionName(o, true)) : occasionName(o, false))}｜${t.designs.gift}`, description: fitDesc(g?.intro[0] ?? `${(en ? T(occasionTag(o, true)) : occasionTag(o, false))}。${t.designs.giftLead}`), alternates: alts(`/designs?for=${o.key}`) };
  }
  if (sp.type === "gift") return { title: `${t.designs.gift}｜${t.designs.title}`, description: fitDesc(t.designs.giftLead), alternates: alts("/designs?type=gift") };
  if (sp.type === "art") return { title: `${t.designs.art}｜${t.designs.title}`, description: fitDesc(t.designs.artLead), alternates: alts("/designs?type=art") };
  return { title: t.designs.zoneMetaTitle, description: fitDesc(t.designs.zoneMetaDesc), alternates: alts("/designs") };
}

const Grid = ({ list }: { list: Card[] }) => (
  list.length ? <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 lg:gap-5">{list.map((d) => <DesignCard key={d.slug} d={d} />)}</div> : <p className="mt-10 text-sm text-mute">{t.designs.empty}</p>
);

const Row = ({ title, sub, href, list, testId }: { title: string; sub?: string; href: string; list: Card[]; testId?: string }) => (
  <section className="mt-10" data-testid={testId}>
    <div className="mb-4 flex items-end justify-between gap-4">
      <div><h3 className="text-[20px] md:text-[24px]">{title}</h3>{sub && <p className="mt-1 text-[12.5px] text-mute">{sub}</p>}</div>
      <Link href={href} className="shrink-0 text-xs font-semibold underline underline-offset-4">{t.home.viewAll}（{list.length}）</Link>
    </div>
    <Slider>{list.map((d) => <DesignCard key={d.slug} d={d} compact />)}</Slider>
  </section>
);

/**
 * 設計款專區，分兩大類：
 * - 送禮客製（gift）：依送禮對象分區，名字與祝福語可以改
 * - 設計師系列（art）：純設計的滿版作品，依商品分
 */
export default async function DesignsPage({ searchParams }: { searchParams: Promise<SP> }) {
  await initMarket();
  const en = currentMarket().locale !== "zh-TW";
  const sp = await searchParams;
  const all = await listDesignProducts();
  const gifts = all.filter((d) => d.kind === "gift"), arts = all.filter((d) => d.kind === "art");
  const occ = occasionByKey(sp.for);
  const sections = OCCASIONS.map((o) => ({ o, list: gifts.filter((d) => d.occasions.includes(o.key)) })).filter((x) => x.list.length > 0);
  // 原創角色周邊依角色分組
  const artGroups = CHARACTERS.filter((c) => arts.some((d) => d.character === c.key)).map((c) => [c.key, c.name] as const);
  const pid = sp.character ?? "";
  const guide = occ ? guideOf(occ.key, en) ?? null : null;
  const view = occ ? "occasion" : sp.type === "gift" ? "gift" : sp.type === "art" ? "art" : "home";

  const crumbs: [string, string][] = [[t.blog.home, "/"], [t.designs.title, "/designs"]];
  if (view === "gift" || view === "occasion") crumbs.push([t.designs.gift, "/designs?type=gift"]);
  if (occ) crumbs.push([((en) ? T(occasionName(occ, true)) : occasionName(occ, false)), `/designs?for=${occ.key}`]);
  if (view === "art") crumbs.push([t.designs.art, "/designs?type=art"]);
  const listed = occ ? gifts.filter((d) => d.occasions.includes(occ.key)) : view === "gift" ? gifts : view === "art" ? (artGroups.some(([id]) => id === pid) ? arts.filter((d) => d.character === pid) : arts) : all;

  const occasionChips = (
    <div className="-mx-4 mt-6 flex gap-2 overflow-x-auto px-4 pb-1">
      <Link href="/designs?type=gift" className={`shrink-0 ${occ ? "chip" : "chip-on"}`}>{t.designs.all}</Link>
      {sections.map(({ o }) => <Link key={o.key} href={`/designs?for=${o.key}`} className={`shrink-0 ${occ?.key === o.key ? "chip-on" : "chip"}`}>{((en) ? T(occasionName(o, true)) : occasionName(o, false))}</Link>)}
    </div>
  );
  const occasionTiles = (
    <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5" data-testid="occasion-tiles">
      {sections.map(({ o, list: l }) => (
        <Link key={o.key} href={`/designs?for=${o.key}`} className="group relative aspect-[4/3] overflow-hidden rounded-[14px] bg-sand">
          {(SERIES_PHOTO[o.key] ?? l[0]?.image) && (
            // eslint-disable-next-line @next/next/no-img-element
            <img {...responsive(SERIES_PHOTO[o.key] ?? l[0].image!, [256, 384], 384)} sizes="(min-width: 1024px) 240px, 45vw" alt={((en) ? T(occasionName(o, true)) : occasionName(o, false))} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.05]" />
          )}
          <span className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/10 to-transparent" />
          <span className="absolute inset-x-3 bottom-2.5 text-white">
            <span className="block text-[15px] leading-tight font-bold">{((en) ? T(occasionName(o, true)) : occasionName(o, false))}</span>
            <span className="block text-[11px] opacity-85">{t.designs.count(l.length)}</span>
          </span>
        </Link>
      ))}
    </div>
  );

  const entry = (href: string, title: string, lead: string, img: string | null | undefined, testId: string) => (
    <Link href={href} className="group relative flex min-h-[190px] overflow-hidden rounded-[18px] bg-ink text-white" data-testid={testId}>
      {img && (
        // eslint-disable-next-line @next/next/no-img-element
        <img {...responsive(img, [640, 1080], 1080)} sizes="(min-width: 768px) 50vw, 100vw" alt={title} className={`absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-[1.04] ${String(href).includes("type=art") ? "object-[72%_25%] opacity-95 group-hover:opacity-90" : "object-[50%_68%] opacity-70 group-hover:opacity-60"}`} />
      )}
      <span className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
      <span className="relative mt-auto p-5 md:p-6">
        <span className="block text-[22px] font-bold md:text-[26px]">{title} →</span>
        <span className="mt-1 block max-w-md text-[12.5px] leading-relaxed opacity-90">{lead}</span>
      </span>
    </Link>
  );

  return (
    <div className="container-x pt-8 pb-20">
      <JsonLd data={breadcrumbLd(crumbs)} />
      {guide && <JsonLd data={faqLd(guide.faq)} />}
      <JsonLd data={itemListLd(crumbs[crumbs.length - 1][0], listed.slice(0, 50).map((d) => ({ name: d.title, path: `/designs/${d.slug}`, image: d.image ?? undefined })))} />
      {crumbs.length > 2 && <nav className="mb-4 text-xs text-mute">{crumbs.slice(1).map(([n, h], i) => <span key={h}>{i > 0 && " / "}<Link href={h} className="hover:text-ink">{n}</Link></span>)}</nav>}
      <div className="eyebrow">{t.designs.eyebrow}</div>
      <h1 className="mt-3 text-[32px] md:text-[40px]">{occ ? ((en) ? T(occasionName(occ, true)) : occasionName(occ, false)) : view === "gift" ? t.designs.gift : view === "art" ? t.designs.art : t.designs.title}</h1>
      <p className="mt-3 max-w-2xl text-[13.5px] leading-relaxed text-mute">{occ ? (en ? T(occasionTag(occ, true)) : occasionTag(occ, false)) : view === "gift" ? t.designs.giftLead : view === "art" ? t.designs.artLead : t.designs.lead}</p>

      {view === "home" && (
        <>
          <div className="mt-8 grid gap-3 md:grid-cols-2">
            {gifts.length > 0 && entry("/designs?type=gift", t.designs.gift, t.designs.giftLead, SERIES_PHOTO.gift, "entry-gift")}
            {arts.length > 0 && entry("/designs?type=art", t.designs.art, t.designs.artLead, SERIES_PHOTO.art, "entry-art")}
          </div>
          {/* 原創角色 */}
          <h2 className="mt-14 text-[24px] md:text-[30px]">{en ? T("Original characters") : "原創角色"}</h2>
          <p className="mt-1 text-[12.5px] text-mute">{en ? T("Meet the Kindmark characters and their collections.") : "認識 Kindmark 的原創角色和它們的系列商品。"}</p>
          <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-5" data-testid="character-tiles">
            {CHARACTERS.map((c, i) => (
              <Link key={c.key} href={`/characters/${c.key}`} className="group block rounded-[26px] p-3 transition duration-300 hover:-translate-y-1.5 hover:shadow-[0_24px_40px_-24px_rgba(0,0,0,.45)]" style={{ background: c.theme.bg }}>
                <span className="relative block">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img {...responsive(c.images.hero, [256, 384, 640], 384)} sizes="(min-width: 1024px) 280px, 50vw" alt={c.name} loading="lazy" className="aspect-square w-full rounded-[20px] object-cover" />
                  <span className="absolute top-3 left-3 rounded-full px-2.5 py-1 text-[10px] font-black tracking-[.12em] text-white" style={{ background: c.theme.ink }}>IP No.{String(i + 1).padStart(2, "0")}</span>
                </span>
                <span className="block px-2 pt-3 pb-1" style={{ color: c.theme.ink }}>
                  <span className="block text-[24px] leading-none font-black">{c.name}</span>
                  <span className="mt-1 block text-[12px] font-bold" style={{ color: c.theme.accent }}>{en ? T(c.nick.en) : c.nick.zh}</span>
                  <span className="mt-2 inline-block rounded-full bg-white/80 px-2 py-0.5 text-[10.5px] font-black">{en ? LINE_LABEL[c.line].en : LINE_LABEL[c.line].zh}</span>
                  <span className="mt-2 block text-[12px] font-black underline underline-offset-4">{en ? T("Shop merch") : "看周邊"} →</span>
                </span>
              </Link>
            ))}
          </div>
          {sections.length > 0 && (
            <>
              <h2 className="mt-14 text-[24px] md:text-[30px]">{t.designs.gift}</h2>
              <p className="mt-1 text-[12.5px] text-mute">{t.designs.giftLead}</p>
              {occasionTiles}
              {sections.map(({ o, list: l }) => <Row key={o.key} title={((en) ? T(occasionName(o, true)) : occasionName(o, false))} sub={(en ? T(occasionTag(o, true)) : occasionTag(o, false))} href={`/designs?for=${o.key}`} list={l} testId={`occasion-${o.key}`} />)}
            </>
          )}
          {arts.length > 0 && (
            <>
              <h2 className="mt-16 text-[24px] md:text-[30px]">{en ? T("Character merch") : "角色周邊"}</h2>
              {artGroups.map(([id, name]) => <Row key={id} title={en ? T(`${name} merch`) : `${name} 周邊`} href={`/characters/${id}`} list={arts.filter((d) => d.character === id)} testId={`art-${id}`} />)}
            </>
          )}
          {!all.length && <p className="mt-10 text-sm text-mute">{t.designs.empty}</p>}
        </>
      )}

      {(view === "gift" || view === "occasion") && (
        <>
          {view === "gift" ? occasionTiles : occasionChips}
          <div className="mt-8 text-[12.5px] text-mute">{t.designs.count(listed.length)}</div>
          <Grid list={listed} />
          {guide && (
            // 送禮建議：怎麼挑、寫什麼字、常見問題（給客人參考，也讓搜尋引擎與 AI 理解這一頁）
            <section className="mt-16 grid gap-10 border-t border-line pt-10 lg:grid-cols-[1.4fr_1fr]" data-testid="occasion-guide">
              <div>
                <h2 className="text-[22px] md:text-[26px]">{guide.title}</h2>
                {guide.intro.map((p, i) => <p key={i} className="mt-3 text-[14px] leading-[1.9] text-ink/85">{p}</p>)}
                <h3 className="mt-7 text-[16px] font-semibold">{en ? T("Which product to choose") : "怎麼挑商品"}</h3>
                <ul className="mt-2 space-y-1.5 text-[14px] leading-relaxed">{guide.tips.map((x) => <li key={x} className="flex gap-2"><span className="text-mute">・</span>{x}</li>)}</ul>
                <h3 className="mt-7 text-[16px] font-semibold">{en ? T("What to write") : "可以寫什麼字"}</h3>
                <div className="mt-3 flex flex-wrap gap-2">{guide.wording.map((x) => <span key={x} className="rounded-full bg-sand px-3 py-1.5 text-[13px]">{x}</span>)}</div>
              </div>
              <div>
                <h3 className="text-[16px] font-semibold">{en ? T("FAQ") : "常見問題"}</h3>
                <div className="mt-3 divide-y divide-line rounded-[14px] border border-line bg-white">
                  {guide.faq.map((f) => (
                    <details key={f.q} className="group px-4 py-3.5" open>
                      <summary className="cursor-pointer list-none text-[14px] font-semibold">{f.q}</summary>
                      <p className="mt-2 text-[13.5px] leading-relaxed text-mute">{f.a}</p>
                    </details>
                  ))}
                </div>
              </div>
            </section>
          )}
        </>
      )}

      {view === "art" && (
        <>
          {artGroups.length > 1 && (
            <div className="-mx-4 mt-6 flex gap-2 overflow-x-auto px-4 pb-1">
              <Link href="/designs?type=art" className={`shrink-0 ${artGroups.some(([id]) => id === pid) ? "chip" : "chip-on"}`}>{t.designs.all}</Link>
              {artGroups.map(([id, name]) => <Link key={id} href={`/designs?type=art&character=${id}`} className={`shrink-0 ${id === pid ? "chip-on" : "chip"}`}>{name}</Link>)}
            </div>
          )}
          <div className="mt-6 text-[12.5px] text-mute">{t.designs.count(listed.length)}</div>
          <Grid list={listed} />
        </>
      )}
    </div>
  );
}
