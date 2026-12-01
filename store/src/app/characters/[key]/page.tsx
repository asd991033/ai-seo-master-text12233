import Link from "@/components/Link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { currentMarket, initMarket } from "@/market/server";
import { t } from "@/i18n";
import { abs, alts, breadcrumbLd } from "@/lib/seo";
import { responsive } from "@/lib/img";
import { JsonLd } from "@/components/JsonLd";
import { DesignCard } from "@/components/DesignCard";
import { listDesignProducts } from "@/lib/design-products";
import { CHARACTERS, characterByKey } from "@/config/characters";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ key: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await initMarket();
  const c = characterByKey((await params).key);
  if (!c) return {};
  const en = currentMarket().locale === "en";
  const title = `${c.name} ${en ? c.nick.en : c.nick.zh}｜${en ? "Kindmark Original Characters" : "Kindmark 原創角色"}`;
  const description = (en ? c.tagline.en : c.tagline.zh) + (en ? " Mugs, totes, cushions and wall art featuring " : " 馬克杯、帆布袋、抱枕與掛畫，") + c.name + (en ? "." : " 系列一件起訂。");
  return { title, description: description.slice(0, 155), alternates: alts(`/characters/${c.key}`), openGraph: { title, description, type: "website", images: [c.images.hero] } };
}

/** 原創角色專區：角色故事、設定稿（三視圖、表情、動作、色票）與角色商品 */
export default async function CharacterPage({ params }: Props) {
  await initMarket();
  const c = characterByKey((await params).key);
  if (!c) notFound();
  const en = currentMarket().locale === "en";
  const L = (x: { zh: string; en: string }) => (en ? x.en : x.zh);
  const products = (await listDesignProducts()).filter((d) => d.character === c.key);
  const friends = CHARACTERS.filter((x) => x.key !== c.key);
  const sheet: [string, string, string][] = [
    [en ? "Turnaround" : "三視圖", en ? "Front, three-quarter, side and back" : "正面、斜側、側面、背面", c.images.turnaround],
    [en ? "Expressions" : "表情", en ? "Six signature expressions" : "六種招牌表情", c.images.expressions],
    [en ? "Poses" : "動作", en ? "Everyday poses" : "日常動作", c.images.poses],
    [en ? "Details" : "細節", en ? "Face, accessories and materials up close" : "五官、配件與材質細節", c.images.details],
  ];

  return (
    <div style={{ ["--c-bg" as string]: c.theme.bg, ["--c-accent" as string]: c.theme.accent, ["--c-ink" as string]: c.theme.ink }}>
      <JsonLd data={breadcrumbLd([[t.blog.home, "/"], [t.designs.title, "/designs"], [c.name, `/characters/${c.key}`]])} />
      <JsonLd data={{ "@context": "https://schema.org", "@type": "CreativeWork", name: c.name, alternateName: L(c.nick), description: L(c.tagline), image: abs(c.images.hero), url: abs(`/characters/${c.key}`), creator: { "@type": "Organization", name: "Kindmark" } }} />

      {/* 主視覺 */}
      <section className="bg-[var(--c-bg)]" data-testid="character-hero">
        <div className="container-x grid items-center gap-8 pt-10 pb-12 md:grid-cols-2">
          <div className="order-2 md:order-1">
            <nav className="mb-4 text-xs text-[var(--c-ink)]/70"><Link href="/designs" className="hover:underline">{t.designs.title}</Link> / {en ? "Original characters" : "原創角色"}</nav>
            <div className="eyebrow text-[var(--c-ink)]/70">{en ? "Kindmark original character" : "Kindmark 原創角色"}</div>
            <h1 className="mt-2 text-[44px] leading-none font-bold text-[var(--c-ink)] md:text-[64px]">{c.name}</h1>
            <div className="mt-2 text-[18px] font-semibold text-[var(--c-accent)]">{L(c.nick)}</div>
            <p className="mt-4 max-w-md text-[15px] leading-relaxed text-[var(--c-ink)]/85">{L(c.tagline)}</p>
            {products.length > 0 && <a href="#shop" className="mt-6 inline-block rounded-full bg-[var(--c-ink)] px-6 py-3 text-[14px] font-bold text-white">{en ? `Shop ${c.name}` : `逛 ${c.name} 系列`} →</a>}
          </div>
          <div className="order-1 md:order-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img {...responsive(c.images.hero, [384, 640, 1080], 640)} sizes="(min-width: 768px) 50vw, 100vw" alt={`${c.name} ${L(c.nick)}`} className="mx-auto aspect-square w-full max-w-[520px] rounded-[28px] object-cover shadow-[0_30px_60px_-30px_rgba(0,0,0,.35)]" />
          </div>
        </div>
      </section>

      {/* 角色故事 */}
      <section className="container-x grid gap-10 py-14 md:grid-cols-[1.3fr_1fr]">
        <div>
          <h2 className="text-[26px] md:text-[32px]">{en ? `Meet ${c.name}` : `認識 ${c.name}`}</h2>
          {c.story.map((p, i) => <p key={i} className="mt-4 text-[15px] leading-[1.9] text-ink/85">{L(p)}</p>)}
        </div>
        <dl className="h-fit divide-y divide-line rounded-[18px] border border-line bg-white">
          {c.traits.map((x) => (
            <div key={x.label.en} className="flex gap-4 px-5 py-4 text-[14px]">
              <dt className="w-20 shrink-0 text-mute">{L(x.label)}</dt>
              <dd className="font-medium">{L(x.value)}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* 角色商品 */}
      <section id="shop" className="container-x scroll-mt-28 pb-6" data-testid="character-products">
        <h2 className="text-[26px] md:text-[32px]">{en ? `${c.name} collection` : `${c.name} 系列商品`}</h2>
        <p className="mt-1 text-[13px] text-mute">{en ? "Printed to order, from a single piece." : "每件都是接單印製，一件起訂。"}</p>
        {products.length
          ? <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 lg:gap-5">{products.map((d) => <DesignCard key={d.slug} d={d} />)}</div>
          : <p className="mt-6 text-sm text-mute">{en ? "Coming soon." : "即將推出。"}</p>}
      </section>

      {/* 設定稿 */}
      <section className="container-x py-14" data-testid="character-sheet">
        <h2 className="text-[26px] md:text-[32px]">{en ? "Character sheet" : "角色設定稿"}</h2>
        <div className="mt-6 grid gap-6 md:grid-cols-2">
          {sheet.map(([title, sub, src]) => (
            <figure key={title} className="overflow-hidden rounded-[18px] border border-line bg-white">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img {...responsive(src, [640, 1080], 1080)} sizes="(min-width: 768px) 50vw, 100vw" alt={`${c.name} ${title}`} loading="lazy" className="w-full" />
              <figcaption className="px-5 py-4"><div className="text-[15px] font-semibold">{title}</div><div className="text-[12.5px] text-mute">{sub}</div></figcaption>
            </figure>
          ))}
        </div>
        <h3 className="mt-10 text-[18px] font-semibold">{en ? "Colour palette" : "色票"}</h3>
        <div className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-6">
          {c.palette.map((p) => (
            <div key={p.hex} className="overflow-hidden rounded-[14px] border border-line bg-white">
              <div className="h-16" style={{ background: p.hex }} />
              <div className="px-3 py-2 text-[12px]"><div className="font-medium">{L(p.name)}</div><div className="text-mute">{p.hex}</div></div>
            </div>
          ))}
        </div>
      </section>

      {/* 其他角色 */}
      {friends.length > 0 && (
        <section className="container-x pb-20">
          <h2 className="text-[22px] md:text-[26px]">{en ? "Friends" : "好朋友們"}</h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            {friends.map((f) => (
              <Link key={f.key} href={`/characters/${f.key}`} className="group flex items-center gap-5 rounded-[18px] p-4 transition hover:shadow-[0_10px_30px_-14px_rgba(0,0,0,.35)]" style={{ background: f.theme.bg }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img {...responsive(f.images.hero, [256, 384], 256)} sizes="128px" alt={f.name} loading="lazy" className="h-28 w-28 rounded-[14px] object-cover" />
                <div><div className="text-[22px] font-bold" style={{ color: f.theme.ink }}>{f.name}</div><div className="text-[13px]" style={{ color: f.theme.ink }}>{L(f.nick)}</div><div className="mt-1 text-[12px] font-semibold underline underline-offset-4" style={{ color: f.theme.ink }}>{en ? "Meet" : "去看看"} →</div></div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
