import Link from "@/components/Link";
import { fitDesc, fitTitle, noEndPunct } from "@/lib/meta-fit";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { currentMarket, initMarket } from "@/market/server";
import { t } from "@/i18n";
import { abs, alts, baseUrl, breadcrumbLd, returnPolicyLd, shippingLd } from "@/lib/seo";
import { fmtMoney } from "@/lib/format";
import { site } from "@/config/site";
import { JsonLd } from "@/components/JsonLd";
import { Gallery } from "@/components/Gallery";
import { DesignBuy } from "@/components/DesignBuy";
import { DesignCard } from "@/components/DesignCard";
import { MetaEvent } from "@/components/MetaPageView";
import { getDesignProduct, listDesignProducts } from "@/lib/design-products";
import { occasionByKey, occasionName } from "@/config/occasions";
import { characterByKey } from "@/config/characters";
import { sizeTable } from "@/lib/size-table";
import { unitFor } from "@/lib/units";
import { fmtNum } from "@/config/markets";
import { tr } from "@/lib/tr";
import { currentMarket as __cm } from "@/market/server";
/** 法、西、義、德、巴西站：英文文案翻成當地語言 */
const T = (s: string) => tr(s, __cm().locale);

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await initMarket();
  const d = await getDesignProduct((await params).slug);
  if (!d) return {};
  const ch = characterByKey(d.character), en = currentMarket().locale !== "zh-TW";
  // 角色 IP 周邊不開放修改，說明不寫「可線上修改」
  const description = (ch && d.kind === "gift"
    ? (en ? `${d.title}: ${T(`a ${ch.name} gift by Kindmark`)}${d.fromPrice != null ? `, ${fmtMoney(d.fromPrice)}` : ""}. ${T("Add your own names and message; the original character artwork stays as is.")}` : `${d.title}：Kindmark 原創角色 ${ch.name} 送禮款${d.fromPrice != null ? `，${fmtMoney(d.fromPrice)}` : ""}。名字和祝福語都能改成你的，角色圖案為原創不可修改。`)
    : ch
    ? (en ? `${d.title}: ${T(`official ${ch.name} merch by Kindmark`)}${d.fromPrice != null ? `, ${fmtMoney(d.fromPrice)}` : ""}. ${T("An original designer-toy character, printed to order.")}` : `${d.title}：Kindmark 原創角色 ${ch.name} 官方周邊${d.fromPrice != null ? `，${fmtMoney(d.fromPrice)}` : ""}。潮玩風原創角色，下單後印製。`)
    : t.designs.metaDesc(d.title, d.productName, d.fromPrice != null ? fmtMoney(d.fromPrice) : null));
  return { title: fitTitle(d.title, t.designs.metaTitle(d.title, d.productName)), description: fitDesc(description), alternates: alts(`/designs/${d.slug}`), openGraph: { title: d.title, description, type: "website", images: d.images.slice(0, 1) } };
}

/** 設計款單品頁：獨立商品頁，直接下單或打開排版修改 */
export default async function DesignPage({ params }: Props) {
  await initMarket();
  const mkt = currentMarket();
  const d = await getDesignProduct((await params).slug);
  if (!d) notFound();
  const p = d.product;
  // 角色 IP 周邊：固定價、不開放修改、不連到原本的商品頁，推薦同角色的其他周邊
  const ch = characterByKey(d.character);
  const en = mkt.locale !== "zh-TW";
  // 尺寸規格：原商品的尺碼表（說明已依市場換成 cm／英吋）
  const size = sizeTable(p.description);
  const sizeLine = p.sizeText && !/單一尺碼|one size|free size/i.test(p.sizeText) ? p.sizeText : "";
  const imperial = unitFor(mkt.code) === "in";
  const weight = p.unitWeightG ? (imperial ? `${fmtNum(Math.round((p.unitWeightG / 28.35) * 10) / 10)} oz` : `${fmtNum(p.unitWeightG)} g`) : "";
  const more = ch
    ? (await listDesignProducts()).filter((x) => x.character === ch.key && x.slug !== d.slug).slice(0, 8)
    : (await listDesignProducts({ productId: p.id, limit: 13 })).filter((x) => x.slug !== d.slug).slice(0, 8);
  const ld = {
    "@context": "https://schema.org", "@type": "Product", name: `${d.title}｜${p.name}`, sku: `${p.sku}-${d.slug}`, description: d.description || d.title,
    image: d.images.slice(0, 4).map((u) => abs(u)), brand: { "@type": "Brand", name: site.brand }, url: abs(`/designs/${d.slug}`),
    ...(d.fromPrice != null ? { offers: { "@type": "Offer", priceCurrency: mkt.currency, price: d.fromPrice, availability: "https://schema.org/InStock", url: abs(`/designs/${d.slug}`), itemCondition: "https://schema.org/NewCondition", seller: { "@id": `${baseUrl()}/#org` }, shippingDetails: shippingLd(), hasMerchantReturnPolicy: returnPolicyLd() } } : {}),
  };
  return (
    <>
      <div className="container-x pt-6 pb-14">
        <JsonLd data={ld} />
        <JsonLd data={breadcrumbLd([[t.blog.home, "/"], [t.designs.title, "/designs"], [d.title, `/designs/${d.slug}`]])} />
        <MetaEvent event="ViewContent" params={{ content_ids: [p.sku], content_type: "product", content_name: d.title, currency: mkt.currency, ...(d.fromPrice != null ? { value: d.fromPrice } : {}) }} />
        <div hidden data-chat-product data-sku={p.sku} data-name={`${d.title}｜${p.name}`} />
        <nav className="mb-6 text-xs text-mute">
          <Link href="/designs" className="hover:text-ink">{t.designs.title}</Link> / {ch ? <Link href={`/characters/${ch.key}`} className="hover:text-ink">{ch.name}</Link> : d.kind === "gift" ? <Link href="/designs?type=gift" className="hover:text-ink">{t.designs.gift}</Link> : <Link href={`/designs?type=art&product=${p.id}`} className="hover:text-ink">{t.designs.art}</Link>}
        </nav>
        <div className="grid gap-10 lg:grid-cols-[1fr_minmax(0,440px)]">
          <div className="min-w-0"><div className="lg:sticky lg:top-32"><Gallery images={d.images} alt={t.designs.alt(d.title, p.name)} /></div></div>
          <div className="min-w-0">
            {d.style && <div className="eyebrow">{t.designs.style}・{d.style}</div>}
            <h1 className="mt-2 text-[28px] leading-[1.2] md:text-[32px]">{d.title}</h1>
            {ch ? (
              <Link href={`/characters/${ch.key}`} className="mt-3 inline-flex items-center gap-2 rounded-full px-3 py-1 text-[12px] font-black" style={{ background: ch.theme.bg, color: ch.theme.ink }}>{ch.name} {en ? T(ch.nick.en) : ch.nick.zh} →</Link>
            ) : (
              <div className="mt-2 text-[13px] text-mute">{t.designs.by("")}<Link href={`/products/${p.slug}`} className="underline underline-offset-4 hover:text-ink">{p.name}</Link></div>
            )}
            {d.fromPrice != null && <div className="mt-3 flex items-baseline gap-2"><span className="text-[20px] font-medium">{fmtMoney(d.fromPrice)}</span><span className="text-[13px] text-mute">{ch ? t.product.perPiece : `${t.designs.from}・${t.product.perPiece}`}</span></div>}
            {d.description && <p className="mt-4 text-[13.5px] leading-relaxed text-mute">{d.description}</p>}
            {d.occasions.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {d.occasions.map((k) => occasionByKey(k)).filter((o) => !!o).map((o) => <Link key={o!.key} href={`/designs?for=${o!.key}`} className="rounded-full bg-sand px-2.5 py-1 text-[11.5px] hover:bg-line">{((mkt.locale !== "zh-TW") ? T(occasionName(o!, true)) : occasionName(o!, false))}</Link>)}
              </div>
            )}
            <ul className="mt-4 list-disc space-y-1 pl-5 text-[12.5px] text-mute">
              {p.material && <li>{t.product.material}：{p.material}</li>}
              {p.methods.length > 0 && <li>{t.product.method}：{p.methods.map((m) => m.name).join("、")}</li>}
              <li>{t.product.leadDays}：{p.leadDays} {t.product.days}</li>
            </ul>
            {(size || sizeLine || weight) && (
              <div className="mt-5 rounded-xl border border-line p-4" data-testid="size-spec">
                <div className="text-[12px] font-semibold tracking-wide">{en ? T("Size & specs") : "尺寸規格"}</div>
                {size && size.rows.length > 0 && (
                  <div className="mt-2 overflow-x-auto">
                    <table className="w-full text-[12.5px] tabular-nums">
                      <thead><tr className="text-left text-mute">{size.head.map((h, i) => <th key={i} className="whitespace-nowrap py-1 pr-3 font-normal">{h}</th>)}</tr></thead>
                      <tbody>{size.rows.map((r, i) => <tr key={i} className="border-t border-line">{r.map((c, j) => <td key={j} className="whitespace-nowrap py-1.5 pr-3">{c}</td>)}</tr>)}</tbody>
                    </table>
                  </div>
                )}
                {!size?.rows.length && sizeLine && <div className="mt-2 text-[12.5px]">{sizeLine}</div>}
                {size?.notes.map((n) => <div key={n} className="mt-2 text-[12.5px]">{n}</div>)}
                {weight && <div className="mt-2 text-[12px] text-mute">{t.product.weight}：{weight}</div>}
                <div className="mt-2 text-[11px] text-mute">{en ? T("Measured by hand; allow a small tolerance.") : "手工測量，可能有些微誤差。"}</div>
              </div>
            )}
            <div className="mt-6">
              <DesignBuy d={{
                title: d.title, kind: d.kind, slug: d.slug, ...(ch ? { ip: true } : {}), designId: d.designId, previewUrl: d.images.find((u) => u.startsWith("/files/")) ?? d.image, colorName: d.colorName, faceNames: d.faceNames, prints: d.prints,
                product: { id: p.id, slug: p.slug, sku: p.sku, name: p.name, sizes: p.sizes, pricing: p.pricing },
              }} />
            </div>
          </div>
        </div>
      </div>
      {more.length > 0 && (
        <section className="bg-sand">
          <div className="container-x py-16">
            <div className="flex items-end justify-between gap-4">
              <div><div className="eyebrow">{ch ? (en ? T("Same character") : "同角色周邊") : t.designs.sliderEyebrow}</div><h2 className="mt-3 text-[24px] md:text-[30px]">{ch ? (en ? T(`${ch.name} collection`) : `${ch.name} 周邊`) : p.name}</h2></div>
              <Link href={ch ? `/characters/${ch.key}` : d.kind === "gift" ? "/designs?type=gift" : `/designs?type=art&product=${p.id}`} className="shrink-0 text-xs font-semibold underline underline-offset-4">{t.designs.sliderAll}</Link>
            </div>
            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 lg:gap-5">{more.map((x) => <DesignCard key={x.slug} d={x} />)}</div>
          </div>
        </section>
      )}
    </>
  );
}
