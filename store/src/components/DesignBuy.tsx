"use client";
import { convertDims, unitFor } from "@/lib/units";
import { useMemo, useState } from "react";
import { metaTrack, track } from "@/lib/track";
import { useMarket, useMoney, useNav, useT } from "@/market/client";
import { flatQuote, quoteLine, QuoteError, variantKey, type PrintSelection, type ProductPricing } from "@/lib/pricing";
import { saveDraft, useCart } from "@/lib/cart";
import { digitsOf } from "@/config/markets";

export type DesignBuyProps = {
  title: string;
  kind: "art" | "gift";
  /** 角色 IP 周邊：固定單價（一件售價加 20%），不開放修改設計；角色送禮款（kind gift）只開放改文字 */
  ip?: boolean;
  slug: string;
  designId: string;
  previewUrl: string | null;
  colorName: string | null;
  faceNames: string[];
  prints: PrintSelection[];
  product: { id: number; slug: string; sku: string; name: string; sizes: string[]; pricing: ProductPricing };
};

/** 設計款的購買區：選尺寸與數量、看單價，加入購物車／直接購買，或打開線上排版修改這份設計 */
export function DesignBuy({ d }: { d: DesignBuyProps }) {
  const t = useT(), fmt = useMoney(), market = useMarket(), nav = useNav();
  const add = useCart((s) => s.add);
  const p = d.product;
  const [size, setSize] = useState(p.sizes[0] ?? null);
  const [qtyText, setQtyText] = useState(String(d.ip ? Math.max(1, p.pricing.moq) : p.pricing.moq));
  const qty = Number(qtyText);
  const variant = variantKey(d.colorName, size);
  const { quote, error } = useMemo(() => {
    try { return { quote: d.ip ? flatQuote(p.pricing, qty, d.prints, variant, digitsOf(market.currency)) : quoteLine(p.pricing, qty, d.prints, variant), error: null }; }
    catch (e) { return { quote: null, error: e instanceof QuoteError ? t.errors.quote[e.code] ?? e.message : String(e) }; }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qty, variant]);

  const name = `${d.title}｜${p.name}`;
  function buy(next: "/cart" | "/checkout") {
    if (!quote) return;
    add({ productId: p.id, slug: p.slug, sku: p.sku, name: d.ip ? d.title : name, image: d.previewUrl, colorName: d.colorName, sizeName: size, qty, prints: d.prints, designId: d.designId, designSlug: d.slug, ...(d.ip ? { ip: true } : {}), previewUrl: d.previewUrl ?? undefined });
    track("add_to_cart", { currency: market.currency, value: quote.total, items: [{ item_id: p.sku, item_name: name, quantity: qty, price: quote.unitAllIn }] });
    metaTrack("AddToCart", { content_ids: [p.sku], content_type: "product", contents: [{ id: p.sku, quantity: qty }], value: quote.total, currency: market.currency });
    nav.push(next);
  }
  /** 打開線上排版並載入這份設計（存檔後會變成客戶自己的新設計，原本的設計款不受影響） */
  function edit() {
    try {
      saveDraft({ slug: p.slug, qty: Number.isInteger(qty) && qty >= p.pricing.moq ? qty : p.pricing.moq, colorName: d.colorName, sizeName: size, prints: d.prints });
      sessionStorage.setItem(`design-load:${p.slug}`, d.designId);
      // 角色送禮款：排版器只開放改文字，存檔後照角色 IP 價格計算
      if (d.ip) sessionStorage.setItem(`design-ip:${p.slug}`, JSON.stringify({ parent: d.designId, slug: d.slug, title: d.title }));
      else sessionStorage.removeItem(`design-ip:${p.slug}`);
    } catch { /* 無法暫存時仍可進設計器 */ }
    nav.push(`/design/${p.slug}`);
  }

  const step = (n: number) => setQtyText(String(Math.max(p.pricing.moq, (Number.isInteger(qty) ? qty : p.pricing.moq) + n)));
  return (
    <div className="rounded-[14px] border border-line bg-white p-5" data-testid="design-buy">
      {d.colorName && <div className="mb-3 text-[13px]"><span className="text-mute">{t.designs.color}：</span>{d.colorName}</div>}
      {p.sizes.length > 1 && (
        <div className="mb-4">
          <div className="mb-2 text-[13px] text-mute">{t.designs.size}</div>
          <div className="flex flex-wrap gap-2">
            {p.sizes.map((s) => <button key={s} type="button" onClick={() => setSize(s)} className={`rounded-full border px-3.5 py-1.5 text-[13px] ${s === size ? "border-ink bg-ink text-white" : "border-line hover:border-ink"}`}>{convertDims(s, unitFor(market.code))}</button>)}
          </div>
        </div>
      )}
      <div className="mb-4">
        <div className="mb-2 text-[13px] text-mute">{t.designs.qty}</div>
        <div className="flex w-fit items-center rounded-full border border-line">
          <button type="button" aria-label="-" onClick={() => step(-1)} className="h-10 w-10 text-lg">−</button>
          <input value={qtyText} onChange={(e) => setQtyText(e.target.value.replace(/\D/g, "").slice(0, 5))} inputMode="numeric" aria-label={t.designs.qty} className="h-10 w-14 bg-transparent text-center text-[15px] outline-none" data-testid="design-qty" />
          <button type="button" aria-label="+" onClick={() => step(1)} className="h-10 w-10 text-lg">＋</button>
        </div>
      </div>
      {d.faceNames.length > 0 && <div className="mb-4 text-[12.5px] text-mute">{t.designs.faces}：{d.faceNames.join("、")}・{t.designs.included}</div>}
      {quote ? (
        <div className="mb-4 flex items-baseline justify-between border-t border-line pt-4">
          <span className="text-[13px] text-mute">{t.designs.unit} {fmt(quote.unitAllIn)}</span>
          <span className="text-[13px]">{t.designs.subtotal} <b className="text-[18px]" data-testid="design-total">{fmt(quote.total)}</b></span>
        </div>
      ) : error && <div className="mb-4 rounded-[10px] bg-danger/10 p-3 text-[13px] text-danger">{error}</div>}
      {d.kind === "gift" ? (
        // 送禮客製：主要動作是改成自己的名字與祝福語；也能直接用範例文字下單
        <>
          <button type="button" onClick={edit} className="btn-primary w-full py-3.5 text-[15px] font-bold" data-testid="design-edit">✎ {t.designs.editPrimary}</button>
          <p className="mt-2 mb-3 text-center text-[11.5px] text-mute">{d.ip ? t.designs.ipGiftHint : t.designs.giftHint}</p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" disabled={!quote} onClick={() => buy("/cart")} className="btn-outline py-3 text-[13.5px]" data-testid="design-add">{t.designs.addCart}</button>
            <button type="button" disabled={!quote} onClick={() => buy("/checkout")} className="btn-outline py-3 text-[13.5px]" data-testid="design-buy-now">{t.designs.buyNow}</button>
          </div>
        </>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" disabled={!quote} onClick={() => buy("/cart")} className="btn-outline py-3 text-[14px]" data-testid="design-add">{t.designs.addCart}</button>
            <button type="button" disabled={!quote} onClick={() => buy("/checkout")} className="btn-primary py-3 text-[14px] font-bold" data-testid="design-buy-now">{t.designs.buyNow}</button>
          </div>
          {!d.ip && (
            <>
              <button type="button" onClick={edit} className="mt-3 w-full rounded-full border border-dashed border-ink/40 py-3 text-[13.5px] hover:border-ink" data-testid="design-edit">✎ {t.designs.edit}</button>
              <p className="mt-2 text-center text-[11.5px] text-mute">{t.designs.editHint}</p>
            </>
          )}
        </>
      )}
    </div>
  );
}
