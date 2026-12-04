"use client";
import { createContext, useContext, useMemo } from "react";
import { useRouter } from "next/navigation";
import { localize, marketOf, moneyFmt, type Market, type MarketCode } from "@/config/markets";
import { dictFor } from "@/i18n/dicts";
import { withLang } from "@/config/languages";

const Ctx = createContext<Market>(marketOf("tw"));
/** lang：客戶自選的顯示語言（沒選就照國家站） */
export function MarketProvider({ code, lang, children }: { code: MarketCode; lang?: string | null; children: React.ReactNode }) {
  const m = useMemo(() => withLang(marketOf(code), lang), [code, lang]);
  return <Ctx.Provider value={m}>{children}</Ctx.Provider>;
}
export const useMarket = (): Market => useContext(Ctx);
export const useT = () => dictFor(useMarket());
export function useMoney() {
  const m = useMarket();
  return useMemo(() => moneyFmt(m), [m]);
}
/** 站內路徑加上市場前綴 */
export function useHref() {
  const m = useMarket();
  return (href: string) => localize(href, m);
}
/** router.push 的市場版 */
export function useNav() {
  const router = useRouter(), m = useMarket();
  return { push: (href: string) => router.push(localize(href, m)), replace: (href: string) => router.replace(localize(href, m)), refresh: () => router.refresh() };
}
