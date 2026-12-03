import "server-only";
import { registerSource } from "./tr";
import { enData } from "./localize";
import terms from "@/i18n/terms-en.json";
import designs from "./design-products.json";
import { OCCASIONS } from "@/config/occasions";
import { OCCASION_GUIDES } from "@/config/occasion-guides";
import { CHARACTERS } from "@/config/characters";

/** 要預先翻成法、西、義、德、巴西葡文的英文原文：商品名稱與說明、選項用語、設計款、送禮場合、角色介紹 */
let done = false;
export function registerTrSources() {
  if (done) return;
  done = true;
  // 先翻短的、客人最先看到的（商品名稱、用語、設計款標題），再翻長的說明
  registerSource(() => Object.values(enData().names));
  registerSource(() => Object.values(terms as Record<string, string>));
  registerSource(() => (designs as { titleEn?: string; styleEn?: string }[]).flatMap((d) => [d.titleEn ?? "", d.styleEn ?? ""]));
  registerSource(() => OCCASIONS.flatMap((o) => [o.en, o.tagEn]));
  registerSource(() => Object.values(OCCASION_GUIDES).flatMap((g) => [g.en.title, ...g.en.intro, ...g.en.tips, ...g.en.faq.flatMap((f) => [f.q, f.a])]));
  registerSource(() => {
    const out: string[] = [];
    const walk = (v: unknown) => { if (v && typeof v === "object") { const o = v as Record<string, unknown>; if (typeof o.en === "string") out.push(o.en); for (const x of Object.values(o)) walk(x); } };
    walk(CHARACTERS);
    return out;
  });
  registerSource(() => (designs as { descriptionEn?: string }[]).map((d) => d.descriptionEn ?? ""));
  registerSource(() => Object.values(enData().lines));
}
