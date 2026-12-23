import { unitFor } from "@/lib/units";
import { shareImageFor } from "@/lib/covers";
import { fitDesc, fitTitle, noEndPunct } from "@/lib/meta-fit";
import Link from "@/components/Link";
import { currentMarket, initMarket } from "@/market/server";
import { JsonLd } from "@/components/JsonLd";
import { alts, abs, baseUrl, breadcrumbLd, faqLd, returnPolicyLd, shippingLd } from "@/lib/seo";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { t } from "@/i18n";
import { fmtNum } from "@/lib/format";
import { getProductBySlug, listProducts, listZones } from "@/lib/catalog";
import { ProductCard } from "@/components/ProductCard";
import { Faq } from "@/components/home/Sections";
import { RichDescription } from "@/components/RichDescription";
import { fmtMoney } from "@/lib/format";
import { priceRange } from "@/lib/pricing";
import { site } from "@/config/site";
import { IconBrush, IconLayers, IconTag, IconTruck } from "@/components/Icons";
import { Configurator } from "@/components/Configurator";
import { Gallery } from "@/components/Gallery";
import { Stars } from "@/components/Stars";
import { ProductReviews } from "@/components/Reviews";
import { photoLabels } from "@/i18n/photo-labels";
import { productReviews } from "@/lib/reviews";
import { reviewsHidden } from "@/config/markets";
import { MetaEvent } from "@/components/MetaPageView";
import { listDesignProducts } from "@/lib/design-products";
import { DesignCard } from "@/components/DesignCard";
import { Slider } from "@/components/Slider";
import { productFacts } from "@/i18n/product-facts";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await initMarket();
  const p = await getProductBySlug((await params).slug);
  if (!p) return {};
  const range = priceRange(p.pricing.tiers);
  const one = [...p.pricing.tiers].sort((a, b) => a.minQty - b.minQty)[0]?.unitPrice;
  // 說明帶入價格、起訂量與運送資訊，搜尋結果與 AI 摘要才有具體內容可引用
  const description = fitDesc(t.meta.productDesc(noEndPunct(p.summary || p.name), one != null ? fmtMoney(one) : null, p.pricing.moq));
  return { title: fitTitle(p.name, t.meta.productTitle(p.name, p.pricing.moq)), description, alternates: alts(`/products/${p.slug}`), openGraph: { title: p.name, description, type: "website", images: [shareImageFor(p.sku, p.sampleImage) ?? p.images[0]].filter(Boolean) as string[] } };
}

export default async function ProductPage({ params }: Props) {
  await initMarket();
  const mkt = currentMarket();
  const [p, zones] = await Promise.all([getProductBySlug((await params).slug), mkt.code === "tw" ? listZones() : [{ code: mkt.country, name: mkt.countryName, rates: [] }]]);
  if (!p) notFound();
  // 圖片順序：印上圖案的成品範例放第一張，接著才是標示可印範圍的商品照
  const gallery = p.sampleImage ? [p.sampleImage, ...p.images] : p.images;
  const [related, designs] = await Promise.all([p.categorySlug ? listProducts({ category: p.categorySlug, exclude: p.id, limit: 4 }) : [], listDesignProducts({ productId: p.id, limit: 24 }).then(async (own) => ({ own: own.length > 0, list: own.length ? own : (await listDesignProducts({ limit: 40 })).slice(0, 12) }))]);
  const range = priceRange(p.pricing.tiers);
  // 標價用最少件數的單價（與 Google 商品 feed、結構化資料一致，避免 Merchant Center 判定價格不符）；大量優惠價列在重點資訊
  const onePrice = [...p.pricing.tiers].sort((a, b) => a.minQty - b.minQty)[0]?.unitPrice ?? range?.min ?? 0;
  // 這件商品的重點與專屬問答（起訂量、級距價、製作與運送天數、運費），各語系都有具體數字可被搜尋與 AI 摘要引用
  const pf = productFacts({
    locale: mkt.locale, country: mkt.country, countryName: mkt.countryName, name: p.name, category: p.categoryName ?? null, moq: p.pricing.moq, leadDays: p.leadDays,
    tiers: [...p.pricing.tiers].sort((a, b) => a.minQty - b.minQty).map((x) => [x.minQty, fmtMoney(x.unitPrice), x.unitPrice]),
    fee: mkt.shipping.fee >= 0 ? fmtMoney(mkt.shipping.fee) : null, free: mkt.shipping.fee >= 0 && mkt.shipping.freeOver > 0 ? fmtMoney(mkt.shipping.freeOver) : null, days: mkt.shipping.days,
  });
  const colon = /^(zh|ja)/.test(mkt.locale) ? "：" : mkt.locale === "fr" ? " : " : ": ";
  const faqItems = [...pf.faq, ...t.product.faq];
  // 隱藏評價的站台：星等、評價列表與評價的結構化資料都不輸出
  const reviews = reviewsHidden(mkt.code) ? { count: 0, average: 0, list: [] } : await productReviews(p.id);
  const jsonLd = {
    "@context": "https://schema.org", "@type": "Product", name: p.name, sku: p.sku, description: p.summary || p.name, image: gallery.slice(0, 4).map((u) => abs(u)),
    ...(p.categoryName ? { category: p.parentCategory ? `${p.parentCategory.name} > ${p.categoryName}` : p.categoryName } : {}), brand: { "@type": "Brand", name: site.brand },
    ...(range ? { offers: { "@type": "Offer", priceCurrency: currentMarket().currency, price: [...p.pricing.tiers].sort((a, b) => a.minQty - b.minQty)[0].unitPrice, availability: "https://schema.org/InStock", url: abs(`/products/${p.slug}`), itemCondition: "https://schema.org/NewCondition", seller: { "@id": `${baseUrl()}/#org` }, shippingDetails: shippingLd(), hasMerchantReturnPolicy: returnPolicyLd() } } : {}),
    url: abs(`/products/${p.slug}`), ...(p.material ? { material: p.material } : {}),
    // 有公開評價時才輸出評分
    ...(reviews.count ? {
      aggregateRating: { "@type": "AggregateRating", ratingValue: reviews.average, reviewCount: reviews.count, bestRating: 5, worstRating: 1 },
      review: reviews.list.slice(0, 5).map((r) => ({ "@type": "Review", author: { "@type": "Person", name: r.authorName }, datePublished: new Date(r.createdAt * 1000).toISOString().slice(0, 10), reviewRating: { "@type": "Rating", ratingValue: r.rating, bestRating: 5, worstRating: 1 }, ...(r.title ? { name: r.title } : {}), reviewBody: r.body })),
    } : {}),
  };
  const points = [[IconLayers, t.home.promise[0].t], [IconTag, t.home.promise[1].t], [IconBrush, t.home.promise[2].t], [IconTruck, t.home.promise[3].t]] as const;
  const imperial = unitFor(mkt.code) === "in";
  const specs: [string, string][] = [
    [t.product.sku, p.sku],
    [t.product.material, p.material],
    [t.product.size, p.sizeText],
    [t.product.leadDays, `${p.leadDays} ${t.product.days}`],
    [t.product.weight, p.unitWeightG ? (imperial ? `${fmtNum(Math.round((p.unitWeightG / 28.35) * 10) / 10)} oz` : `${fmtNum(p.unitWeightG)} g`) : ""],
    [t.product.packing, p.cartonQty ? (imperial
      // 美國站：外箱尺寸換英吋、重量換磅
      ? t.product.packingValue(p.cartonQty, ...([p.cartonLengthCm, p.cartonWidthCm, p.cartonHeightCm].map((v) => Math.round((v / 2.54) * 10) / 10) as [number, number, number]), Math.round(p.cartonWeightKg * 2.2046 * 10) / 10).replace(" cm,", " in,").replace(" kg", " lb")
      : t.product.packingValue(p.cartonQty, p.cartonLengthCm, p.cartonWidthCm, p.cartonHeightCm, p.cartonWeightKg)) : ""],
  ];
  return (
    <>
    <div id="top" className="container-x pt-6 pb-14">
      <nav className="mb-6 text-xs text-mute">
        <Link href="/products" className="hover:text-ink">{t.nav.products}</Link>
        {p.parentCategory && <> / <Link href={`/products?category=${encodeURIComponent(p.parentCategory.slug)}`} className="hover:text-ink">{p.parentCategory.name}</Link></>}
        {p.categoryName && <> / <Link href={`/products?category=${encodeURIComponent(p.categorySlug ?? "")}`} className="hover:text-ink">{p.categoryName}</Link></>}
      </nav>
      <div className="grid gap-10 lg:grid-cols-[1fr_minmax(0,460px)]">
        <div className="min-w-0">
          <div className="lg:sticky lg:top-32">
            <MetaEvent event="ViewContent" params={{ content_ids: [p.sku], content_type: "product", content_name: p.name, currency: mkt.currency, ...(range ? { value: range.min } : {}) }} />
            <div hidden data-chat-product data-sku={p.sku} data-name={p.name} />
            <Gallery images={gallery} alt={pf.alt} firstAlt={p.sampleAlt ?? (p.sampleImage ? t.meta.sampleAlt(p.name) : undefined)} />
          </div>
        </div>
        <div className="min-w-0">
          <h1 className="text-[26px] leading-[1.2] md:text-[30px]">{p.name}</h1>
          {reviews.count > 0 && <a href="#reviews" className="mt-2 flex items-center gap-2 text-[12.5px] text-mute hover:text-ink"><Stars value={reviews.average} label={t.reviews.stars(reviews.average)} /><span>{reviews.average.toFixed(1)}・{t.reviews.count(reviews.count)}</span></a>}
          {range && <div className="mt-3 flex items-baseline gap-2"><span className="text-[19px] font-medium">{fmtMoney(onePrice)}</span><span className="text-[13px] text-mute">{t.products.from}・{t.product.perPiece}</span></div>}
          <ul className="mt-4 list-disc space-y-1 pl-5 text-[12.5px] text-mute">
            {p.summary && <li>{p.summary}</li>}
            {p.material && <li>{t.product.material}：{p.material}</li>}
            {p.methods.length > 0 && <li>{t.product.method}：{p.methods.map((m) => m.name).join("、")}</li>}
          </ul>
          <dl className="mt-3 grid grid-cols-1 gap-x-4 gap-y-1 text-[12.5px] sm:grid-cols-2" data-testid="product-facts">
            {pf.facts.map(([k, v]) => <div key={k} className="min-w-0"><dt className="inline text-mute">{k}{colon}</dt><dd className="inline">{v}</dd></div>)}
          </dl>
          <div className="mt-6">
            <Configurator
              p={{
                id: p.id, slug: p.slug, sku: p.sku, name: p.name, image: p.images[0] ?? null, colors: p.colors, sizes: p.sizes, pricing: p.pricing,
                fullPrint: p.colors.length <= 1 && p.positions.length > 0 && p.methods.some((m) => m.code === "transfer" || m.code === "sublimation"),
                positions: p.positions.map((x) => ({ code: x.code, name: x.name, areas: x.areas.map((a) => ({ code: a.code, name: a.name })) })),
                ship: { unitWeightG: p.unitWeightG, cartonQty: p.cartonQty, cartonLengthCm: p.cartonLengthCm, cartonWidthCm: p.cartonWidthCm, cartonHeightCm: p.cartonHeightCm, cartonWeightKg: p.cartonWeightKg },
                zones,
              }}
            />
          </div>
        </div>
      </div>
    </div>

    {/* 找設計：這件商品的設計款；沒有的話列出熱門設計款 */}
    {designs.list.length > 0 && (
      <section className="container-x pb-14" data-testid="product-designs">
        <div className="mb-5 flex items-end justify-between gap-4">
          <div><div className="eyebrow">{t.designs.findEyebrow}</div><h2 className="mt-2 text-[22px] md:text-[28px]">{t.designs.find}</h2><p className="mt-1 text-[12.5px] text-mute">{designs.own ? t.designs.findLead : t.designs.findLeadAll}</p></div>
          <Link href="/designs" className="shrink-0 text-xs font-semibold underline underline-offset-4">{t.designs.sliderAll} →</Link>
        </div>
        <Slider testId="design-slider">{designs.list.map((d) => <DesignCard key={d.slug} d={d} compact />)}</Slider>
      </section>
    )}

    {/* 保證條 */}
    <section className="container-x">
      <div className="grid overflow-hidden rounded-[14px] border border-line bg-white sm:grid-cols-2 lg:grid-cols-4">
        {t.product.brief.map((x, i) => {
          const Icon = points[i][0];
          return (
            <div key={x.t} className="flex gap-3 border-line p-5 max-lg:border-b lg:border-r lg:last:border-r-0">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-line"><Icon className="h-[18px] w-[18px]" /></span>
              <div>
                <div className="text-[13px] font-bold tracking-tight">{x.t}</div>
                <p className="mt-1 text-[12px] leading-relaxed text-mute">{x.d}</p>
              </div>
            </div>
          );
        })}
      </div>
    </section>

    {/* 商品說明與規格 */}
    <section className="container-x grid gap-12 py-16 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div>
        <div className="eyebrow">{t.product.desc}</div>
        <h2 className="mt-3 mb-7 text-[26px] md:text-[30px]">{p.name}</h2>
        <RichDescription text={p.description} />
      </div>
      <div>
        <div className="eyebrow">{t.product.specs}</div>
        <dl className="mt-5 divide-y divide-line rounded-[14px] border border-line bg-white px-5 text-[13px]">
          {specs.filter(([, v]) => v).map(([k, v]) => (
            <div key={k} className="flex gap-5 py-3.5">
              <dt className="w-20 shrink-0 text-mute">{k}</dt>
              <dd className="min-w-0 break-words">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>

    {!!p.realPhotos?.length && (
      <section className="container-x py-12" data-testid="real-photos">
        <h2 className="text-[24px] md:text-[28px]">{photoLabels(mkt.locale).real}</h2>
        <p className="mt-2 text-[13px] text-mute">{photoLabels(mkt.locale).realLead}</p>
        <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {p.realPhotos.map((u) => <a key={u} href={u} target="_blank" rel="noopener"><img src={u} alt={`${p.name} – ${photoLabels(mkt.locale).real}`} loading="lazy" className="aspect-square w-full rounded-[14px] border border-line object-cover" /></a>)}
        </div>
      </section>
    )}

    <ProductReviews data={reviews} />


    {/* 流程 */}
    <section className="bg-sand">
      <div className="container-x pb-16">
        <div className="flex items-end justify-between gap-4 border-t border-ink/10 pt-14">
          <div>
            <div className="eyebrow">{t.product.orderEyebrow}</div>
            <h2 className="mt-3 text-[26px] md:text-[32px]">{t.product.orderTitle}</h2>
          </div>
          <Link href="/guide" className="shrink-0 text-xs font-semibold underline underline-offset-4">{t.product.orderAll}</Link>
        </div>
        <ol className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-5">
          {t.product.orderSteps.map((x, i) => (
            <li key={x.t}>
              <span className="grid h-8 w-8 place-items-center rounded-full bg-ink text-xs font-bold text-white">{i + 1}</span>
              <div className="mt-4 text-[14px] font-bold tracking-tight">{x.t}</div>
              <p className="mt-1.5 text-[12px] leading-relaxed text-mute">{x.d}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>

    {/* 注意事項 */}
    <section className="bg-sand">
      <div className="container-x pb-16">
        <div className="eyebrow">{t.product.notesEyebrow}</div>
        <h2 className="mt-3 text-[26px] md:text-[32px]">{t.product.notesTitle}</h2>
        <div className="mt-8 grid overflow-hidden rounded-[14px] bg-white md:grid-cols-3">
          {t.product.notes.map((x) => (
            <div key={x.t} className="border-line p-7 max-md:border-b md:border-r md:last:border-r-0">
              <div className="text-[14px] font-bold tracking-tight">{x.t}</div>
              <p className="mt-3 text-[12.5px] leading-relaxed text-mute">{x.d}</p>
            </div>
          ))}
        </div>
      </div>
    </section>

    {related.length > 0 && (
      <section className="bg-sand">
        <div className="container-x pb-20">
          <div className="flex items-end justify-between gap-4">
            <div>
              <div className="eyebrow">{t.products.relatedEyebrow}</div>
              <h2 className="mt-3 text-[26px] md:text-[32px]">{t.products.related}</h2>
            </div>
            {p.categorySlug && <Link href={`/products?category=${encodeURIComponent(p.categorySlug)}`} className="shrink-0 text-xs font-semibold underline underline-offset-4">{t.home.viewAll}</Link>}
          </div>
          <div className="mt-8 grid grid-cols-2 gap-2.5 md:grid-cols-4">{related.map((r) => <ProductCard key={r.id} p={r} />)}</div>
        </div>
      </section>
    )}

    <Faq eyebrow={t.product.faqEyebrow} title={t.product.faqTitle} cta={t.home.faqCta} href="#top" items={faqItems} />
      <JsonLd data={jsonLd} />
      <JsonLd data={breadcrumbLd([[t.blog.home, "/"], [t.nav.products, "/products"], ...(p.parentCategory ? [[p.parentCategory.name, `/products?category=${encodeURIComponent(p.parentCategory.slug)}`] as [string, string]] : []), ...(p.categoryName && p.categorySlug ? [[p.categoryName, `/products?category=${encodeURIComponent(p.categorySlug)}`] as [string, string]] : []), [p.name, `/products/${p.slug}`]])} />
      <JsonLd data={faqLd(faqItems)} />
      <div className="h-20 bg-[#111] lg:hidden" />
    </>
  );
}
