"use client";
import { convertDims, unitFor } from "@/lib/units";
import { metaTrack, metaUser, track } from "@/lib/track";
import { DIAL_CODES, intlPhone } from "@/config/markets";
import type { PayOptions } from "@/lib/pay-options";
import Link from "@/components/Link";
import { useEffect, useRef, useState } from "react";
import { useMarket, useMoney, useT } from "@/market/client";
import { useCart } from "@/lib/cart";
import { prefillKey, type CheckoutPrefill } from "@/lib/checkout-prefill";
import { TW_ID_ENABLED, validTaxId, validTwId } from "@/lib/tw-id";
import { ItemThumb, ShippingPicker, TotalsBox, useCartQuote } from "./CartView";

type Defaults = { name: string; phone: string; email: string; company: string; taxId: string };

export function CheckoutForm({ defaults: base, pay }: { defaults: Defaults; pay: PayOptions }) {
  const { card, paypal } = pay, online = !!pay.main;
  const t = useT();
  const fmtMoney = useMoney();
  const market = useMarket();
  const q = useCartQuote();
  // 寄送國家（可在運送方式那一區改）：台灣用台灣地址格式，其他國家填城市、州／省與郵遞區號
  const dest = q.data?.zoneCode ?? market.country, destTW = dest === "TW";
  const destName = q.data?.zones.find((z) => z.code === dest)?.name ?? market.countryName;
  const zh = market.locale === "zh-TW";
  // 寄台灣：收件人是個人（身分證字號）還是公司（公司名稱＋統一編號）
  const [asCompany, setAsCompany] = useState(false);
  // 身分證／統編欄位暫停使用時，寄台灣也不顯示、不檢查
  const idTW = destTW && TW_ID_ENABLED, companyTW = idTW && asCompany;
  const clear = useCart((s) => s.clear);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pre, setPre] = useState<CheckoutPrefill | null>(null);
  useEffect(() => {
    try { const v = JSON.parse(sessionStorage.getItem(prefillKey(market.code)) ?? "null"); if (v && typeof v === "object") { setPre(v); if (v.recipientType === "company") setAsCompany(true); } } catch { /* 沒有預填資料 */ }
  }, [market.code]);
  const defaults: Defaults = { name: pre?.name || base.name, phone: pre?.phone || base.phone, email: pre?.email || base.email, company: pre?.company || base.company, taxId: pre?.taxId || base.taxId };
  // 會員資料裡的電話若已是國際格式就拆開，否則當成本地號碼搭配這個國家站的國碼
  const phone0 = (() => {
    const p = defaults.phone.replace(/[\s-]/g, "");
    const hit = p.startsWith("+") ? [...DIAL_CODES].sort((x, y) => y[0].length - x[0].length).find(([c]) => p.startsWith(c)) : undefined;
    return hit ? { code: hit[0], number: p.slice(hit[0].length) } : { code: market.dial, number: p };
  })();

  // Meta 像素：進入結帳頁、金額算出來後送一次 InitiateCheckout
  const checkoutSent = useRef(false);
  const total = q.totals?.total;
  useEffect(() => {
    if (checkoutSent.current || total == null || !q.items.length) return;
    checkoutSent.current = true;
    // 已登入會員（或客服預填）的 email／電話：讓 InitiateCheckout 也帶上比對資料
    if (defaults.email || defaults.phone) metaUser({ email: defaults.email, phone: defaults.phone.startsWith("+") ? defaults.phone : "" });
    metaTrack("InitiateCheckout", { content_ids: [...new Set(q.items.map((i) => i.sku))], content_type: "product", contents: q.items.map((i) => ({ id: i.sku, quantity: i.qty })), num_items: q.items.reduce((a, i) => a + i.qty, 0), value: total, currency: market.currency });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [total, q.items, market.currency]);

  if (!q.hydrated) return <p className="py-20 text-center text-mute">{t.common.loading}</p>;
  if (!q.items.length && !submitting) {
    return (
      <div className="py-20 text-center">
        <p className="text-mute">{t.cart.empty}</p>
        <Link href="/products" className="btn-primary mt-6">{t.cart.goShop}</Link>
      </div>
    );
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.currentTarget));
    // 寄台灣：身分證字號／統一編號先在前端檢查，打錯就不送出
    if (companyTW && !validTaxId(fd.taxId)) {
      setError(zh ? "統一編號格式或檢查碼不正確，請再確認一次（8 碼數字）" : "The Taiwan business number looks wrong. Please check it (8 digits).");
      return;
    }
    if (idTW && !companyTW && !validTwId(fd.recipientIdNo)) {
      setError(zh ? "身分證字號格式或檢查碼不正確，請再確認一次（例：A123456789）" : "The Taiwan ID / ARC number looks wrong. Please check it (e.g. A123456789).");
      return;
    }
    setSubmitting(true);
    setError(null);
    // 電話存成國際格式（國碼 + 號碼）
    const contactPhone = intlPhone(String(fd.phoneCode ?? market.dial), String(fd.phoneNumber ?? ""));
    metaUser({ email: String(fd.contactEmail ?? ""), phone: contactPhone });
    track("begin_checkout", { currency: market.currency, value: q.totals?.total ?? 0, items: q.items.map((i) => ({ item_id: i.sku, item_name: i.name, quantity: i.qty })) });
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...fd, contactPhone, items: q.items, zoneCode: q.data?.zoneCode, mode: q.mode, market: market.code }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? t.checkout.failed);
      clear();
      try { sessionStorage.removeItem(prefillKey(market.code)); } catch { /* 無妨 */ }
      if (json.payUrl) window.location.assign(json.payUrl);
      else window.location.assign(json.orderUrl ?? `/orders/${json.orderNo}?new=1`);
    } catch (err) {
      setError((err as Error).message);
      setSubmitting(false);
    }
  }

  const field = (name: string, label: string, opts: { required?: boolean; type?: string; def?: string; auto?: string } = {}) => (
    <label className="block">
      <span className="label">{label}</span>
      <input name={name} type={opts.type ?? "text"} required={opts.required} defaultValue={opts.def} autoComplete={opts.auto} className="input" />
    </label>
  );

  return (
    <form key={pre ? "prefilled" : "blank"} onSubmit={onSubmit} className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="space-y-6">
        {pre && <p className="rounded-xl border border-forest/30 bg-forest/5 p-3 text-sm" data-testid="prefilled">{t.chat.prefilled}</p>}
        <section className="card space-y-4 p-5">
          <h2 className="text-lg font-bold">{t.checkout.contact}</h2>
          {destTW && (
            // 寄台灣的跨境包裹要收件人用 EZ WAY 申報：姓名、手機要跟 EZ WAY 實名認證一致
            <div className="rounded-xl border border-danger/40 bg-danger/5 p-3 text-sm leading-relaxed" data-testid="ezway-hint" role="note">
              {market.locale === "zh-TW" ? (
                <>
                  <p className="font-bold">⚠ 寄台灣請先確認：收件人要能用「EZ WAY 易利委」報關申報</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-5">
                    <li>收件人姓名請填<strong>真實姓名</strong>，要和 EZ WAY 實名認證的姓名相同（不要填暱稱、英文名或公司名）。</li>
                    {TW_ID_ENABLED && <li>請填<strong>收件人的身分證字號</strong>（外籍人士填居留證號），只用於這張訂單的報關。</li>}
                    {TW_ID_ENABLED && <li>寄到公司由公司報關的話，請選「公司收件」，填<strong>公司全名與統一編號</strong>。</li>}
                    <li>手機號碼請填<strong>已註冊 EZ WAY 的號碼</strong>；還沒註冊的話，請先下載「EZ WAY 易利委」App 用這支手機完成實名認證。</li>
                    <li>包裹到台灣報關時 App 會跳通知，請按「申報相符」；姓名或手機對不上、沒有申報，包裹會被海關退回。</li>
                  </ul>
                </>
              ) : (
                <>
                  <p className="font-bold">⚠ Shipping to Taiwan: the recipient must declare the parcel in the EZ WAY app</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-5">
                    <li>Enter the recipient&apos;s <strong>legal full name</strong>, exactly as verified in the EZ WAY (易利委) app.</li>
                    <li>Enter a <strong>Taiwan mobile number registered in EZ WAY</strong>.</li>
                    {TW_ID_ENABLED && <li>Enter the recipient&apos;s <strong>Taiwan ID or ARC number</strong>; it is used only for this parcel&apos;s customs declaration.</li>}
                    {TW_ID_ENABLED && <li>If a company receives and declares the parcel, choose &quot;Company&quot; and enter its <strong>full name and business number</strong>.</li>}
                    <li>When the parcel clears customs, the recipient must confirm the declaration in the app, or customs will return it.</li>
                  </ul>
                </>
              )}
            </div>
          )}
          {idTW && (
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={zh ? "收件人身分" : "Recipient type"}>
              <input type="hidden" name="recipientType" value={companyTW ? "company" : "person"} />
              {([[false, zh ? "個人收件（身分證字號）" : "Individual (ID number)"], [true, zh ? "公司收件（公司名稱＋統編）" : "Company (name + business no.)"]] as const).map(([v, label]) => (
                <label key={String(v)} className="flex cursor-pointer items-center gap-2 rounded-xl border border-line px-3 py-2 text-sm has-[:checked]:border-forest has-[:checked]:bg-forest/5" data-testid={v ? "recipient-company" : "recipient-person"}>
                  <input type="radio" name="recipientKind" checked={asCompany === v} onChange={() => setAsCompany(v)} className="accent-forest" />
                  {label}
                </label>
              ))}
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            {field("contactName", t.checkout.name, { required: true, def: defaults.name, auto: "name" })}
            <label className="block">
              <span className="label">{t.checkout.phone}</span>
              <span className="flex gap-2">
                <select name="phoneCode" defaultValue={phone0.code} aria-label={t.intl.dialCode} className="input w-[112px] shrink-0 px-2" data-testid="phone-code">
                  {DIAL_CODES.map(([c, n]) => <option key={c} value={c}>{c} {n}</option>)}
                </select>
                <input name="phoneNumber" type="tel" inputMode="tel" required defaultValue={phone0.number} autoComplete="tel-national" pattern="[0-9 \-]{6,15}" className="input min-w-0 flex-1" />
              </span>
            </label>
            {idTW && !companyTW && (
              <label className="block">
                <span className="label">{zh ? "收件人身分證字號（報關用）" : "Recipient's Taiwan ID / ARC No. (customs)"}</span>
                <input name="recipientIdNo" required maxLength={10} defaultValue={pre?.recipientIdNo} placeholder="A123456789" autoComplete="off" autoCapitalize="characters" spellCheck={false} pattern="[A-Za-z][1289A-Da-d][0-9]{8}" title={zh ? "1 個英文字母＋9 碼，例：A123456789" : "1 letter + 9 characters, e.g. A123456789"} className="input uppercase" data-testid="recipient-id-input" />
              </label>
            )}
            {field("contactEmail", t.checkout.email, { required: true, def: defaults.email, type: "email", auto: "email" })}
            {companyTW ? (
              <>
                {field("company", zh ? "公司名稱（報關用，請填全名）" : "Company name (for customs, full legal name)", { required: true, def: defaults.company, auto: "organization" })}
                <label className="block">
                  <span className="label">{zh ? "統一編號（報關用）" : "Taiwan business number (統一編號)"}</span>
                  <input name="taxId" required maxLength={8} inputMode="numeric" defaultValue={defaults.taxId} placeholder="12345678" pattern="[0-9]{8}" title={zh ? "8 碼數字" : "8 digits"} className="input" data-testid="company-taxid-input" />
                </label>
              </>
            ) : (
              <>
                {field("company", t.checkout.company, { def: defaults.company, auto: "organization" })}
                {market.code === "tw" && destTW && field("taxId", t.checkout.taxId, { def: defaults.taxId })}
              </>
            )}
          </div>
          {destTW ? (
            <>
              {field("postcode", t.checkout.postcode, { required: true, auto: "postal-code", def: pre?.postcode })}
              {field("address", t.checkout.address, { required: true, auto: "street-address", def: pre?.address })}
            </>
          ) : (
            <>
              {field("address", t.checkout.address, { required: true, auto: "street-address", def: pre?.address })}
              <div className="grid gap-4 sm:grid-cols-3">
                {field("city", t.intl.city, { required: true, auto: "address-level2", def: pre?.city })}
                {field("region", t.intl.region, { auto: "address-level1", def: pre?.region })}
                {field("postcode", t.checkout.postcode, { required: true, auto: "postal-code", def: pre?.postcode })}
              </div>
              <label className="block">
                <span className="label">{t.intl.country}</span>
                <input value={destName} readOnly className="input bg-sand" data-testid="country" />
              </label>
            </>
          )}
          <label className="block">
            <span className="label">{t.checkout.note}</span>
            <textarea name="note" rows={3} placeholder={t.checkout.notePh} defaultValue={pre?.note} className="input" />
          </label>
        </section>
        <section className="card space-y-4 p-5">
          <h2 className="text-lg font-bold">{t.cart.shipMode}</h2>
          <ShippingPicker q={q} />
        </section>
        <section className="card space-y-3 p-5">
          <h2 className="text-lg font-bold">{t.checkout.payment}</h2>
          {paypal || card ? (
            // 付款方式讓客戶選：原本的金流（Stripe／綠界）、台灣站另有 Stripe 刷卡、PayPal
            <div className="space-y-2" role="radiogroup">
              {online && (
                <label className="flex cursor-pointer gap-3 rounded-xl border border-line p-3 has-[:checked]:border-forest has-[:checked]:bg-forest/5" data-testid="pay-online">
                  <input type="radio" name="payMethod" value="main" defaultChecked className="mt-1 accent-forest" />
                  <span><span className="font-medium">{t.checkout.online}</span><span className="block text-xs text-mute">{t.checkout.onlineHint}</span></span>
                </label>
              )}
              {card && (
                <label className="flex cursor-pointer gap-3 rounded-xl border border-line p-3 has-[:checked]:border-forest has-[:checked]:bg-forest/5" data-testid="pay-card">
                  <input type="radio" name="payMethod" value="card" defaultChecked={!online} className="mt-1 accent-forest" />
                  {/* 只有台灣站會出現，所以不放各語言字典 */}
                  <span><span className="font-medium">信用卡付款（Stripe）</span><span className="block text-xs text-mute">送出訂單後前往 Stripe 安全付款頁刷卡；付款完成後進入審稿與生產。</span></span>
                </label>
              )}
              {paypal && (
                <label className="flex cursor-pointer gap-3 rounded-xl border border-line p-3 has-[:checked]:border-forest has-[:checked]:bg-forest/5" data-testid="pay-paypal">
                  <input type="radio" name="payMethod" value="paypal" defaultChecked={!online && !card} className="mt-1 accent-forest" />
                  <span><span className="font-medium">{t.checkout.paypal}</span><span className="block text-xs text-mute">{t.checkout.paypalHint}</span></span>
                </label>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-forest bg-forest/5 p-3" data-testid="pay-online">
              <span className="font-medium">{t.checkout.online}</span><span className="block text-xs text-mute">{online ? t.checkout.onlineHint : t.checkout.onlineOff}</span>
            </div>
          )}
        </section>
      </div>
      <aside className="card h-fit space-y-5 p-5 lg:sticky lg:top-24">
        <div className="font-bold">{t.cart.summary}</div>
        <ul className="space-y-3">
          {q.items.map((item) => {
            const line = q.data?.lines.find((l) => l.id === item.id);
            return (
              <li key={item.id} className="flex gap-3 text-sm">
                <div className="scale-75 origin-top-left -mr-6 -mb-6"><ItemThumb item={item} /></div>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{item.name}</div>
                  <div className="text-xs text-mute">× {item.qty}{item.colorName && `・${item.colorName}`}{item.sizeName && `・${convertDims(item.sizeName, unitFor(market.code))}`}</div>
                </div>
                <div className="tabular-nums">{line?.ok ? fmtMoney(line.quote.total) : "—"}</div>
              </li>
            );
          })}
        </ul>
        <TotalsBox totals={q.totals} loading={q.loading} />
        {error && <p className="text-sm text-danger" role="alert">{error}</p>}
        <p className="text-xs leading-relaxed text-mute" data-testid="returns-notice">{t.checkout.returnsNotice}<Link href="/returns" target="_blank" className="underline underline-offset-2">{t.returns.title}</Link>{market.locale === "en" ? "." : "。"}</p>
        {/* 巴西：從國外寄出的包裹，收件時可能要另繳進口稅與州稅（ICMS），先講清楚避免到貨拒收 */}
        {dest === "BR" && <p className="mb-3 rounded-xl border border-gold bg-gold/10 px-4 py-3 text-xs leading-relaxed" data-testid="br-tax-note">Seu pedido é produzido e enviado do exterior. Na entrega, a Receita Federal e os Correios podem cobrar imposto de importação e ICMS do destinatário; esses valores não estão incluídos no preço nem no frete. Ao finalizar a compra, você declara estar ciente dessa possível cobrança.</p>}
        <button type="submit" disabled={submitting || !q.allOk || !q.totals} className="btn-primary w-full py-3">{submitting ? t.checkout.submitting : t.checkout.submit}</button>
        <p className="text-xs leading-relaxed text-mute">{t.checkout.agree}</p>
      </aside>
    </form>
  );
}
