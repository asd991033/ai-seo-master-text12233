"use client";
import { convertDims, unitFor } from "@/lib/units";
import Link from "@/components/Link";
import { useEffect, useRef, useState } from "react";
import { useMarket, useMoney, useT } from "@/market/client";
import { fmtNum } from "@/config/markets";
import { useCart, type CartItem } from "@/lib/cart";
import { computeTotals, type LineQuote, type Totals } from "@/lib/pricing";
import type { Pack, ShipQuote } from "@/lib/shipping";

type QuoteLineRes = { id: string; ok: true; quote: LineQuote; labels: string[] } | { id: string; ok: false; error: string };
export type QuoteRes = { lines: QuoteLineRes[]; pack: Pack; zones: { code: string; name: string }[]; zoneCode: string | null; shipping: ShipQuote[] };

/** 向伺服器取得整車報價（含空運 / 海運運費） */
export function useCartQuote() {
  const market = useMarket();
  const items = useCart((s) => s.items);
  const zoneCode = useCart((s) => s.zoneCode) ?? market.country;
  const mode = useCart((s) => s.mode);
  const [hydrated, setHydrated] = useState(false);
  const [data, setData] = useState<QuoteRes | null>(null);
  const [loading, setLoading] = useState(false);
  const seq = useRef(0);
  useEffect(() => setHydrated(true), []);

  const key = JSON.stringify([items.map((i) => [i.id, i.productId, i.qty, i.prints]), zoneCode]);
  useEffect(() => {
    if (!hydrated) return;
    if (!items.length) return setData(null);
    const mine = ++seq.current;
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/quote", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items, zoneCode, market: market.code }) });
        const json = await res.json();
        if (mine === seq.current && res.ok) setData(json);
      } finally {
        if (mine === seq.current) setLoading(false);
      }
    }, 250);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, hydrated]);

  const okLines = data?.lines.flatMap((l) => (l.ok ? [l.quote] : [])) ?? [];
  const allOk = !!data && data.lines.length === items.length && data.lines.every((l) => l.ok);
  const ship = data?.shipping.find((s) => s.mode === mode) ?? data?.shipping.find((s) => s.flat) ?? null;
  const totals: Totals | null = data && ship ? computeTotals(okLines, ship.fee, 0) : null;
  return { items, hydrated, data, loading, zoneCode, mode, ship, totals, allOk };
}

export function ItemThumb({ item }: { item: Pick<CartItem, "previewUrl" | "image" | "name"> }) {
  const src = item.previewUrl ?? item.image;
  return (
    <div className="h-24 w-24 shrink-0 overflow-hidden rounded-xl border border-line bg-sand">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src && <img src={src} alt={item.name} className="h-full w-full object-cover" />}
    </div>
  );
}

/** 寄到站台以外國家時的運費說明（金額、免運門檻、天數） */
function shipNote(locale: string, s: { freeOver?: number; daysMin: number; daysMax: number }, money: (n: number) => string) {
  const free = s.freeOver ? money(s.freeOver) : "", d = s.daysMin ? `${s.daysMin}–${s.daysMax}` : "";
  const T: Record<string, [string, string, string]> = {
    "zh-TW": ["國際運費", `，商品金額滿 ${free} 免運`, `。出貨後約 ${d} 個工作天送達，當地海關若收取進口稅費由收件人支付。`],
    fr: ["Livraison internationale", `, offerte dès ${free}`, `. Livraison en ${d} jours ouvrés environ après expédition ; d’éventuels droits ou taxes d’importation sont à la charge du destinataire.`],
    es: ["Envío internacional", `, gratis a partir de ${free}`, `. Entrega en unos ${d} días laborables tras el envío; los posibles aranceles o impuestos de importación corren a cargo del destinatario.`],
    it: ["Spedizione internazionale", `, gratuita da ${free}`, `. Consegna in circa ${d} giorni lavorativi dalla spedizione; eventuali dazi o tasse di importazione sono a carico del destinatario.`],
    de: ["Internationaler Versand", `, kostenlos ab ${free}`, `. Lieferung ca. ${d} Werktage nach Versand; eventuelle Einfuhrzölle oder -steuern trägt der Empfänger.`],
    "pt-BR": ["Frete internacional", `, grátis acima de ${free}`, `. Entrega em cerca de ${d} dias úteis após o envio; eventuais impostos de importação são pagos pelo destinatário.`],
    "pt-PT": ["Envio internacional", `, grátis a partir de ${free}`, `. Entrega em cerca de ${d} dias úteis após a expedição; eventuais direitos ou impostos de importação são pagos pelo destinatário.`],
    "es-419": ["Envío internacional", `, gratis a partir de ${free}`, `. Entrega en unos ${d} días hábiles después del envío; los posibles aranceles o impuestos de importación corren por cuenta del destinatario.`],
    ja: ["海外配送", `、${free}以上で送料無料`, `。発送後およそ${d}営業日でお届けします。現地の税関で輸入関税・税金が課される場合はお客様のご負担となります。`],
    ko: ["해외 배송", `, ${free} 이상 무료배송`, `. 발송 후 약 ${d}영업일 내 도착하며, 현지 세관에서 부과되는 관세·세금은 수령인 부담입니다.`],
    nl: ["Internationale verzending", `, gratis vanaf ${free}`, `. Levering ongeveer ${d} werkdagen na verzending; eventuele invoerrechten of belastingen zijn voor rekening van de ontvanger.`],
    sv: ["Internationell frakt", `, fri frakt från ${free}`, `. Leverans cirka ${d} arbetsdagar efter avsändning; eventuella importtullar eller skatter betalas av mottagaren.`],
    da: ["International levering", `, gratis fra ${free}`, `. Levering ca. ${d} hverdage efter afsendelse; eventuel told eller importafgift betales af modtageren.`],
    nb: ["Internasjonal frakt", `, gratis frakt fra ${free}`, `. Levering ca. ${d} virkedager etter forsendelse; eventuell toll og importavgift betales av mottakeren.`],
    pl: ["Wysyłka międzynarodowa", `, darmowa od ${free}`, `. Dostawa ok. ${d} dni roboczych od nadania; ewentualne cło lub podatki importowe pokrywa odbiorca.`],
    th: ["จัดส่งระหว่างประเทศ", ` ส่งฟรีเมื่อสั่งซื้อครบ ${free}`, ` จัดส่งถึงภายในประมาณ ${d} วันทำการหลังส่งออก ภาษีนำเข้าหรืออากรที่ศุลกากรเรียกเก็บ ผู้รับเป็นผู้ชำระ`],
    id: ["Pengiriman internasional", `, gratis untuk belanja di atas ${free}`, `. Tiba sekitar ${d} hari kerja setelah dikirim; bea masuk atau pajak impor yang dikenakan bea cukai setempat ditanggung penerima.`],
    vi: ["Giao hàng quốc tế", `, miễn phí cho đơn từ ${free}`, `. Giao trong khoảng ${d} ngày làm việc sau khi gửi; thuế nhập khẩu (nếu có) do người nhận thanh toán.`],
    en: ["International delivery", `, free on orders over ${free}`, `. Arrives about ${d} working days after dispatch; any import duties or taxes charged by local customs are paid by the recipient.`],
  };
  const [a, b, c] = T[locale] ?? T[locale.split("-")[0]] ?? T.en;
  if (locale === "de-CH") return `${a}${free ? b : ""}${d ? c : "."}`.replace(/ß/g, "ss");
  return `${a}${free ? b : ""}${d ? c : "."}`;
}

export function ShippingPicker({ q }: { q: ReturnType<typeof useCartQuote> }) {
  const t = useT();
  const market = useMarket();
  const fmtMoney = useMoney();
  const setShipping = useCart((s) => s.setShipping);
  if (!q.data) return null;
  return (
    <div className="space-y-3">
      {/* 寄送國家：任何站都能寄到其他國家，選了就重新計算運費 */}
      <label className="block">
        <span className="label">{t.cart.shipTo}</span>
        <select className="input" value={q.data.zoneCode ?? ""} onChange={(e) => setShipping(e.target.value, q.mode)} data-testid="ship-country">
          {q.data.zones.map((z) => <option key={z.code} value={z.code}>{z.name}</option>)}
        </select>
      </label>
      {q.data.shipping[0]?.flat ? (
        <div className="rounded-xl border border-line bg-white p-3 text-sm" data-testid="flat-ship">
          <div className="flex items-baseline justify-between">
            <span className="font-medium">{t.cart.shipping}</span>
            <span className="font-bold text-forest" data-testid="ship-fee">{q.data.shipping[0].fee > 0 ? fmtMoney(q.data.shipping[0].fee) : t.cart.freeShip}</span>
          </div>
          <div className="mt-1 text-xs text-mute">{q.data.zoneCode === market.country ? t.cart.flatShipNote : shipNote(market.locale, q.data.shipping[0], fmtMoney)}</div>
        </div>
      ) : (<>
      <div>
        <span className="label">{t.cart.shipMode}</span>
        <div className="grid grid-cols-2 gap-2">
          {q.data.shipping.map((s) => (
            <button key={s.mode} type="button" aria-pressed={q.mode === s.mode} onClick={() => setShipping(q.zoneCode, s.mode)}
              className={`rounded-xl border p-3 text-left transition ${q.mode === s.mode ? "border-forest bg-forest/5 ring-1 ring-forest" : "border-line bg-white hover:border-ink"}`}>
              <div className="flex items-baseline justify-between text-sm">
                <span className="font-medium">{s.mode === "air" ? t.product.air : t.product.sea}</span>
                <span className="font-bold text-forest">{fmtMoney(s.fee)}</span>
              </div>
              <div className="mt-1 text-xs text-mute">{t.product.eta} {s.daysMin}–{s.daysMax} {t.product.etaDays}</div>
              <div className="text-xs text-mute">{s.unit === "kg" ? `${t.product.chargeableKg} ${fmtNum(s.chargeable)} kg` : `${t.product.chargeableCbm} ${fmtNum(s.chargeable)} CBM`}</div>
            </button>
          ))}
        </div>
        {!q.data.shipping.length && <p className="text-sm text-danger">{t.product.noShip}</p>}
      </div>
      <p className="text-xs text-mute">{t.cart.weight} {fmtNum(q.data.pack.weightKg)} kg・{t.cart.volume} {fmtNum(q.data.pack.cbm)} CBM{q.data.pack.cartons > 0 && `・${t.product.cartons} ${q.data.pack.cartons}`}</p>
      </>)}
    </div>
  );
}

export function TotalsBox({ totals, loading }: { totals: Totals | null; loading: boolean }) {
  const t = useT();
  const fmtMoney = useMoney();
  const market = useMarket();
  const rows: [string, number][] = totals
    ? [[t.cart.goods, totals.goodsTotal], [t.cart.print, totals.printTotal], [t.cart.setup, totals.setupTotal], [t.cart.shipping, totals.shippingFee], ...(0 > 0 ? [[t.cart.tax, totals.tax] as [string, number]] : [])]
    : [];
  return (
    <dl className={`space-y-2 text-sm transition ${loading ? "opacity-50" : ""}`}>
      {rows.map(([k, v]) => (
        <div key={k} className="flex justify-between"><dt className="text-mute">{k}</dt><dd className="tabular-nums">{fmtMoney(v)}</dd></div>
      ))}
      <div className="flex items-end justify-between border-t border-line pt-3">
        <dt className="font-medium">{t.cart.total}</dt>
        <dd className="serif text-2xl font-bold text-forest" data-testid="grand-total">{totals ? fmtMoney(totals.total) : "—"}</dd>
      </div>
    </dl>
  );
}

/** 數量：輸入中允許暫時清空（手機刪掉 1 再打 2 才不會變回 1 或 12），離開欄位才確定；另有 − / + 按鈕 */
function QtyInput({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const commit = (raw: string) => {
    const n = Math.floor(Number(raw));
    if (n >= 1) { onChange(n); setText(String(n)); } else setText(String(value));
  };
  const btn = "flex h-8 w-8 items-center justify-center rounded-full border border-line text-base leading-none hover:border-forest disabled:opacity-40";
  return (
    <span className="flex items-center gap-1.5">
      <button type="button" aria-label="−" className={btn} disabled={value <= 1} onClick={() => onChange(Math.max(1, value - 1))}>−</button>
      <input type="text" inputMode="numeric" pattern="[0-9]*" value={text} onFocus={(e) => e.target.select()}
        onChange={(e) => { const v = e.target.value.replace(/\D/g, ""); setText(v); const n = Number(v); if (n >= 1) onChange(Math.floor(n)); }}
        onBlur={(e) => commit(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
        className="input w-16 py-1 text-center text-base" />
      <button type="button" aria-label="+" className={btn} onClick={() => onChange(value + 1)}>+</button>
    </span>
  );
}

export function CartView() {
  const t = useT(), market = useMarket();
  const fmtMoney = useMoney();
  const q = useCartQuote();
  const setQty = useCart((s) => s.setQty);
  const remove = useCart((s) => s.remove);

  if (!q.hydrated) return <p className="py-20 text-center text-mute">{t.common.loading}</p>;
  if (!q.items.length) {
    return (
      <div className="py-20 text-center">
        <p className="text-mute">{t.cart.empty}</p>
        <Link href="/products" className="btn-primary mt-6">{t.cart.goShop}</Link>
      </div>
    );
  }
  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
      <ul className="space-y-4">
        {q.items.map((item) => {
          const line = q.data?.lines.find((l) => l.id === item.id);
          return (
            <li key={item.id} className="card flex gap-4 p-4">
              <ItemThumb item={item} />
              <div className="min-w-0 flex-1">
                <div className="flex justify-between gap-3">
                  <Link href={item.designSlug ? `/designs/${item.designSlug}` : `/products/${item.slug}`} className="font-bold hover:text-forest">{item.name}</Link>
                  <button type="button" onClick={() => remove(item.id)} className="no-print shrink-0 text-xs text-mute hover:text-danger">{t.cart.remove}</button>
                </div>
                <div className="mt-1 text-xs text-mute">{item.sku}{item.colorName && `・${item.colorName}`}{item.sizeName && `・${convertDims(item.sizeName, unitFor(market.code))}`}</div>
                <ul className="mt-2 space-y-0.5 text-xs text-mute">
                  {line?.ok ? (line.labels.length ? line.labels.map((l) => <li key={l}>{l}</li>) : <li>{t.cart.blank}</li>) : null}
                  {line?.ok && line.quote.extraFaceTotal > 0 && <li>{t.product.extraFace(line.quote.extraFaces)}　{fmtMoney(line.quote.extraFaceUnit * line.quote.extraFaces)} × {fmtNum(line.quote.qty)}</li>}
                  {item.prints.length > 0 && (
                    <li className="text-gold">
                      {item.designId ? `✓ ${t.cart.design}` : item.artworkUrl ? `✓ ${t.cart.artwork}：${item.artworkName ?? ""}` : t.cart.artworkLater}
                      {item.designId && (!item.ip || item.ipParent) && <Link href={`/design/${item.slug}?edit=${item.designId}&item=${item.id}`} className="no-print ml-2 underline hover:text-forest">{t.cart.editDesign}</Link>}
                    </li>
                  )}
                </ul>
                <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
                  <label className="flex items-center gap-2 text-xs text-mute">
                    {t.cart.qty}
                    <QtyInput value={item.qty} onChange={(n) => setQty(item.id, n)} />
                  </label>
                  {line?.ok ? (
                    <div className="text-right">
                      <div className="font-bold tabular-nums">{fmtMoney(line.quote.total)}</div>
                      <div className="text-xs text-mute">{t.cart.perUnit} {fmtMoney(line.quote.unitAllIn)}{line.quote.setupTotal > 0 && `・${t.cart.setup} ${fmtMoney(line.quote.setupTotal)}`}</div>
                    </div>
                  ) : line ? (
                    <p className="text-xs text-danger" role="alert">{line.error}</p>
                  ) : null}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      <aside className="card h-fit space-y-5 p-5 lg:sticky lg:top-24">
        <div className="font-bold">{t.cart.summary}</div>
        <ShippingPicker q={q} />
        <TotalsBox totals={q.totals} loading={q.loading} />
        <div className="no-print space-y-2">
          {q.allOk && q.totals ? (
            <Link href="/checkout" className="btn-primary w-full py-3">{t.cart.checkout}</Link>
          ) : (
            <button type="button" disabled className="btn-primary w-full py-3">{q.loading ? t.cart.updating : t.cart.checkout}</button>
          )}
        </div>
      </aside>
    </div>
  );
}
