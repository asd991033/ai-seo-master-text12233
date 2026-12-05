import Link from "@/components/Link";
import { fitDesc, fitTitle, noEndPunct } from "@/lib/meta-fit";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { currentMarket, initMarket } from "@/market/server";
import { t } from "@/i18n";
import { abs, alts, breadcrumbLd } from "@/lib/seo";
import { responsive } from "@/lib/img";
import { fmtMoney } from "@/lib/format";
import { JsonLd } from "@/components/JsonLd";
import { listDesignProducts } from "@/lib/design-products";
import { CHARACTERS, LINE_LABEL, characterByKey, type Character } from "@/config/characters";
import { tr } from "@/lib/tr";
import { currentMarket as __cm } from "@/market/server";
/** 法、西、義、德、巴西站：英文文案翻成當地語言 */
const T = (s: string) => tr(s, __cm().locale);

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ key: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await initMarket();
  const c = characterByKey((await params).key);
  if (!c) return {};
  const en = currentMarket().locale !== "zh-TW";
  const title = `${c.name} ${en ? T(c.nick.en) : c.nick.zh}｜${en ? T("Kindmark Original Characters") : "Kindmark 原創角色"}`;
  const description = (en ? T(c.tagline.en) : c.tagline.zh) + (en ? T(" Mugs, totes, cushions and wall art featuring ") + c.name + "." : ` ${c.name} 系列馬克杯、帆布袋、抱枕與掛畫，一件起訂。`);
  return { title: fitTitle(title), description: fitDesc(description), alternates: alts(`/characters/${c.key}`), openGraph: { title, description, type: "website", images: [c.images.hero] } };
}

/** 角色名字跑馬燈（潮玩品牌常見的大字橫幅） */
function Marquee({ c, en }: { c: Character; en: boolean }) {
  const word = `${c.name.toUpperCase()} ✦ ${en ? T(c.nick.en).toUpperCase() : c.nick.zh} ✦ `;
  return (
    <div className="overflow-hidden py-3" style={{ background: c.theme.ink }} aria-hidden>
      <div className="km-marquee whitespace-nowrap text-[15px] font-black tracking-[.18em]" style={{ color: c.theme.bg }}>
        {Array.from({ length: 12 }, (_, i) => <span key={i} className="pr-2">{word}</span>)}
      </div>
    </div>
  );
}

/** 原創角色專區：潮玩風格的角色頁——主視覺、周邊商品、表情動作、角色故事與設定稿 */
export default async function CharacterPage({ params }: Props) {
  await initMarket();
  const c = characterByKey((await params).key);
  if (!c) notFound();
  const en = currentMarket().locale !== "zh-TW";
  const L = (x: { zh: string; en: string }) => (en ? T(x.en) : x.zh);
  const products = (await listDesignProducts()).filter((d) => d.character === c.key);
  const friends = CHARACTERS.filter((x) => x.key !== c.key);
  const idx = CHARACTERS.findIndex((x) => x.key === c.key) + 1;
  const ink = { color: c.theme.ink };

  return (
    <div className="-mt-[70px]" style={{ background: c.theme.bg }}>
      <JsonLd data={breadcrumbLd([[t.blog.home, "/"], [t.designs.title, "/designs"], [c.name, `/characters/${c.key}`]])} />
      <JsonLd data={{ "@context": "https://schema.org", "@type": "CreativeWork", name: c.name, alternateName: L(c.nick), description: L(c.tagline), image: abs(c.images.hero), url: abs(`/characters/${c.key}`), creator: { "@type": "Organization", name: "Kindmark" } }} />

      {/* 主視覺：大字角色名＋公仔主圖 */}
      <section className="relative overflow-hidden pt-[96px]" data-testid="character-hero">
        <div className="pointer-events-none absolute -top-40 -right-40 h-[520px] w-[520px] rounded-full opacity-60 blur-3xl" style={{ background: c.theme.accent }} />
        <div className="pointer-events-none absolute -bottom-32 -left-32 h-[380px] w-[380px] rounded-full bg-white/60 blur-3xl" />
        <div className="container-x relative grid items-center gap-6 pb-12 md:grid-cols-[1.05fr_1fr] md:pb-16">
          <div className="order-2 md:order-1" style={ink}>
            <nav className="mb-5 text-[12px] font-medium opacity-70"><Link href="/designs" className="hover:underline">{t.designs.title}</Link> / {en ? T("Original characters") : "原創角色"}</nav>
            <div className="flex flex-wrap gap-2">
              <span className="rounded-full px-3 py-1 text-[11px] font-black tracking-[.15em] text-white" style={{ background: c.theme.ink }}>KINDMARK ORIGINAL</span>
              <span className="rounded-full border-2 px-3 py-0.5 text-[11px] font-black tracking-[.15em]" style={{ borderColor: c.theme.ink }}>IP No.{String(idx).padStart(2, "0")}</span>
              <span className="rounded-full bg-white/80 px-3 py-1 text-[11px] font-black">{L(LINE_LABEL[c.line])}</span>
            </div>
            <h1 className="mt-4 text-[64px] leading-[.9] font-black tracking-tight md:text-[104px]">{c.name}</h1>
            <div className="mt-3 inline-block -rotate-2 rounded-xl px-3 py-1 text-[18px] font-black text-white shadow-[0_6px_0_rgba(0,0,0,.12)]" style={{ background: c.theme.accent }}>{L(c.nick)}</div>
            <p className="mt-5 max-w-md text-[15px] leading-relaxed opacity-85">{L(c.tagline)}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <a href="#merch" className="rounded-full px-6 py-3 text-[14px] font-black text-white shadow-[0_6px_0_rgba(0,0,0,.18)] transition hover:translate-y-0.5 hover:shadow-[0_3px_0_rgba(0,0,0,.18)]" style={{ background: c.theme.ink }}>{en ? T(`Shop ${c.name} merch`) : `逛 ${c.name} 周邊`} →</a>
              <a href="#story" className="rounded-full border-2 px-6 py-[10px] text-[14px] font-black" style={{ borderColor: c.theme.ink }}>{en ? T("Meet the character") : "認識角色"}</a>
            </div>
          </div>
          <div className="relative order-1 md:order-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img {...responsive(c.images.hero, [384, 640, 1080], 640)} sizes="(min-width: 768px) 50vw, 100vw" alt={`${c.name} ${L(c.nick)}`} className="relative mx-auto aspect-square w-full max-w-[560px] rounded-[36px] object-cover shadow-[0_40px_80px_-40px_rgba(0,0,0,.45)] ring-8 ring-white/70" />
            <span className="absolute top-4 right-4 rotate-6 rounded-2xl bg-white px-3 py-2 text-[12px] font-black shadow-lg md:top-8 md:right-2" style={ink}>{products.length} {en ? T("items") : "款周邊"}</span>
          </div>
        </div>
      </section>

      <Marquee c={c} en={en} />

      {/* 周邊商品：點進角色頁第一眼就看到 */}
      <section id="merch" className="scroll-mt-24 bg-white" data-testid="character-products">
        <div className="container-x py-14">
          <div className="flex items-end justify-between gap-4" style={ink}>
            <div>
              <div className="text-[12px] font-black tracking-[.2em] opacity-60">MERCH</div>
              <h2 className="mt-1 text-[30px] font-black md:text-[40px]">{en ? T(`${c.name} collection`) : `${c.name} 周邊`}</h2>
            </div>
            <p className="hidden text-[13px] opacity-70 md:block">{en ? T("Printed to order · from 1 piece") : "接單印製・一件起訂"}</p>
          </div>
          {products.length ? (
            <div className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4 lg:gap-6">
              {products.map((d, i) => (
                <Link key={d.slug} href={`/designs/${d.slug}`} className="group block" data-testid="character-product">
                  <div className="relative aspect-square overflow-hidden rounded-[28px] p-3 transition duration-300 group-hover:-translate-y-1.5 group-hover:shadow-[0_24px_40px_-24px_rgba(0,0,0,.45)]" style={{ background: c.theme.bg }}>
                    {d.image && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img {...responsive(d.image, [256, 384, 640], 384)} sizes="(min-width: 1024px) 300px, 50vw" alt={d.title} loading="lazy" className="h-full w-full rounded-[20px] bg-white object-cover transition duration-500 group-hover:scale-[1.03]" />
                    )}
                    <span className="absolute top-5 left-5 rounded-full px-2.5 py-1 text-[10px] font-black tracking-[.12em] text-white" style={{ background: c.theme.ink }}>{c.name.toUpperCase()}</span>
                    <span className="absolute right-5 bottom-5 rounded-full bg-white px-2.5 py-1 text-[10px] font-black" style={ink}>No.{String(i + 1).padStart(2, "0")}</span>
                  </div>
                  <div className="px-1 pt-3" style={ink}>
                    <h3 className="line-clamp-1 text-[15px] font-black">{d.title}</h3>
                    <div className="mt-0.5 line-clamp-1 text-[12px] opacity-60">{d.productName}</div>
                    {d.fromPrice != null && <div className="mt-1.5 text-[15px] font-black">{fmtMoney(d.fromPrice)}</div>}
                  </div>
                </Link>
              ))}
            </div>
          ) : <p className="mt-8 text-sm opacity-60">{en ? T("Coming soon.") : "即將推出。"}</p>}
        </div>
      </section>

      {/* 表情與動作 */}
      <section className="container-x py-14" style={ink}>
        <div className="text-[12px] font-black tracking-[.2em] opacity-60">MOODS & MOVES</div>
        <h2 className="mt-1 text-[30px] font-black md:text-[40px]">{en ? T("Expressions & poses") : "表情與動作"}</h2>
        <div className="mt-8 grid gap-5 md:grid-cols-2">
          {[c.images.expressions, c.images.poses].map((src, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={src} {...responsive(src, [640, 1080], 1080)} sizes="(min-width: 768px) 50vw, 100vw" alt={`${c.name} ${i ? (en ? T("poses") : "動作") : (en ? T("expressions") : "表情")}`} loading="lazy" className="w-full rounded-[28px] shadow-[0_24px_50px_-30px_rgba(0,0,0,.4)] ring-4 ring-white/70" />
          ))}
        </div>
      </section>

      {/* 角色故事 */}
      <section id="story" className="scroll-mt-24 bg-white/70">
        <div className="container-x grid gap-10 py-14 md:grid-cols-[1.3fr_1fr]" style={ink}>
          <div>
            <div className="text-[12px] font-black tracking-[.2em] opacity-60">STORY</div>
            <h2 className="mt-1 text-[30px] font-black md:text-[40px]">{en ? T(`Meet ${c.name}`) : `認識 ${c.name}`}</h2>
            {c.story.map((p, i) => <p key={i} className="mt-4 text-[15px] leading-[1.9] opacity-85">{L(p)}</p>)}
          </div>
          <div className="grid h-fit gap-3">
            {c.traits.map((x, i) => (
              <div key={x.label.en} className={`rounded-[20px] bg-white px-5 py-4 shadow-[0_6px_0_rgba(0,0,0,.06)] ${i % 2 ? "rotate-1" : "-rotate-1"}`}>
                <div className="text-[11px] font-black tracking-[.15em]" style={{ color: c.theme.accent }}>{L(x.label)}</div>
                <div className="mt-1 text-[15px] font-bold">{L(x.value)}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 設定稿 */}
      <section className="container-x py-14" data-testid="character-sheet" style={ink}>
        <div className="text-[12px] font-black tracking-[.2em] opacity-60">CHARACTER SHEET</div>
        <h2 className="mt-1 text-[30px] font-black md:text-[40px]">{en ? T("Character sheet") : "角色設定稿"}</h2>
        <div className="mt-8 grid gap-5 md:grid-cols-2">
          {([[en ? T("Turnaround") : "三視圖", c.images.turnaround], [en ? T("Details") : "細節", c.images.details]] as const).map(([label, src]) => (
            <figure key={src} className="overflow-hidden rounded-[28px] bg-white shadow-[0_24px_50px_-30px_rgba(0,0,0,.35)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img {...responsive(src, [640, 1080], 1080)} sizes="(min-width: 768px) 50vw, 100vw" alt={`${c.name} ${label}`} loading="lazy" className="w-full" />
              <figcaption className="px-5 py-3 text-[14px] font-black">{label}</figcaption>
            </figure>
          ))}
        </div>
        <div className="mt-10 text-[13px] font-black tracking-[.15em] opacity-70">{en ? T("COLOUR PALETTE") : "色票"}</div>
        <div className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-6">
          {c.palette.map((p) => (
            <div key={p.hex} className="overflow-hidden rounded-[18px] bg-white shadow-[0_6px_0_rgba(0,0,0,.06)]">
              <div className="h-16" style={{ background: p.hex }} />
              <div className="px-3 py-2 text-[12px]"><div className="font-bold">{L(p.name)}</div><div className="opacity-60">{p.hex}</div></div>
            </div>
          ))}
        </div>
      </section>

      {/* 其他角色 */}
      {friends.length > 0 && (
        <section className="bg-white">
          <div className="container-x py-14" style={ink}>
            <div className="text-[12px] font-black tracking-[.2em] opacity-60">FRIENDS</div>
            <h2 className="mt-1 text-[26px] font-black md:text-[32px]">{en ? T("More Kindmark characters") : "更多 Kindmark 角色"}</h2>
            <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
              {friends.map((f) => (
                <Link key={f.key} href={`/characters/${f.key}`} className="group block overflow-hidden rounded-[28px] p-3 transition hover:-translate-y-1" style={{ background: f.theme.bg }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img {...responsive(f.images.hero, [256, 384], 384)} sizes="(min-width: 1024px) 280px, 50vw" alt={f.name} loading="lazy" className="aspect-square w-full rounded-[20px] object-cover" />
                  <div className="px-2 pt-3 pb-1" style={{ color: f.theme.ink }}><div className="text-[20px] font-black">{f.name}</div><div className="text-[12px] font-bold opacity-70">{L(f.nick)}</div></div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
