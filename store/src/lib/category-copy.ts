import "server-only";
import { readFileSync } from "fs";
import path from "path";
import { variantOf } from "@/config/seo-local";
import type { Market } from "@/config/markets";
import { listPosts } from "@/lib/blog";

/**
 * 分類頁的在地內容：說明文字、常見問答、相關文章。
 * 文案放在 catalog/category-copy/<版本>.json：英文分 en-US／en-GB，德法日用 de／fr／ja，其他語言用語系代碼（zh-TW、es、ko…），鍵是分類代稱。
 */
export type CategoryCopy = { heading: string; intro: string[]; faq: { q: string; a: string }[] };
const cache = new Map<string, Record<string, CategoryCopy>>();
function pack(v: string): Record<string, CategoryCopy> {
  let p = cache.get(v);
  if (!p) {
    try { p = JSON.parse(readFileSync(path.join(process.cwd(), "catalog", "category-copy", `${v}.json`), "utf8")); } catch { p = {}; }
    cache.set(v, p!);
  }
  return p!;
}
const swiss = (m: Market, s: string) => (m.locale === "de-CH" ? s.replace(/ß/g, "ss") : s);

/** 文案版本：英文分美式／英式，瑞士德文用德文版，其他用語系代碼 */
const copyKey = (m: Market) => variantOf(m) ?? (m.locale === "de-CH" ? "de" : m.locale);

export function categoryCopy(m: Market, slug: string): CategoryCopy | null {
  const c = pack(copyKey(m))[slug];
  if (!c) return null;
  return { heading: swiss(m, c.heading), intro: c.intro.map((x) => swiss(m, x)), faq: c.faq.map((x) => ({ q: swiss(m, x.q), a: swiss(m, x.a) })) };
}

/** 找文章用的關鍵字（比對文章代稱與標題） */
const TOPIC: Record<string, string[]> = {
  "s-33a6781b": ["馬克杯", "杯", "mug", "tumbler", "bottle", "cup", "photo-gift"],
  "c-092751bd": ["寵物", "毛孩", "pet", "dog", "cat"],
  "c-810df25a": ["毛毯", "抱枕", "blanket", "cushion", "pillow", "photo-gift", "photo gift"],
  "s-fb8f5835": ["t恤", "團體服", "t-shirt", "tee", "merch", "apparel", "printing"],
  "s-96a2b17e": ["帽t", "hoodie", "merch", "apparel", "printing"],
  "s-6a33056a": ["托特包", "帆布袋", "tote", "bag", "giveaway"],
  "c-c8f61035": ["掛畫", "wall", "canvas", "photo-gift", "photo gift"],
  "s-f017d2ed": ["帽子", "hat", "cap", "merch"],
};
export async function relatedPosts(m: Market, slug: string, limit = 3) {
  const words = TOPIC[slug];
  if (!words) return [];
  const posts = await listPosts(50, m.code);
  return posts.filter((p) => { const s = `${p.slug} ${p.title}`.toLowerCase(); return words.some((w) => s.includes(w)); }).slice(0, limit);
}

/** 區塊標題 */
const LABELS: Record<string, { faq: string; posts: string; guide: string }> = {
  de: { faq: "Häufige Fragen", posts: "Passende Ratgeber", guide: "So funktioniert die Bestellung" },
  fr: { faq: "Questions fréquentes", posts: "Articles utiles", guide: "Comment commander" },
  ja: { faq: "よくある質問", posts: "関連記事", guide: "ご注文の流れ" },
  "zh-TW": { faq: "常見問題", posts: "相關文章", guide: "訂購流程" },
  es: { faq: "Preguntas frecuentes", posts: "Guías útiles", guide: "Cómo hacer tu pedido" },
  "es-419": { faq: "Preguntas frecuentes", posts: "Guías útiles", guide: "Cómo hacer tu pedido" },
  it: { faq: "Domande frequenti", posts: "Guide utili", guide: "Come ordinare" },
  "pt-BR": { faq: "Perguntas frequentes", posts: "Guias úteis", guide: "Como fazer seu pedido" },
  "pt-PT": { faq: "Perguntas frequentes", posts: "Guias úteis", guide: "Como encomendar" },
  nl: { faq: "Veelgestelde vragen", posts: "Handige gidsen", guide: "Zo werkt bestellen" },
  ko: { faq: "자주 묻는 질문", posts: "관련 가이드", guide: "주문 방법" },
  da: { faq: "Ofte stillede spørgsmål", posts: "Nyttige guides", guide: "Sådan bestiller du" },
  nb: { faq: "Ofte stilte spørsmål", posts: "Nyttige guider", guide: "Slik bestiller du" },
  sv: { faq: "Vanliga frågor", posts: "Användbara guider", guide: "Så beställer du" },
  pl: { faq: "Najczęściej zadawane pytania", posts: "Przydatne poradniki", guide: "Jak zamówić" },
  id: { faq: "Pertanyaan umum", posts: "Panduan terkait", guide: "Cara memesan" },
  th: { faq: "คำถามที่พบบ่อย", posts: "บทความที่เกี่ยวข้อง", guide: "วิธีสั่งซื้อ" },
  vi: { faq: "Câu hỏi thường gặp", posts: "Bài viết hữu ích", guide: "Cách đặt hàng" },
};
export function copyLabels(m: Market) {
  return LABELS[copyKey(m)] ?? { faq: "FAQ", posts: "Helpful guides", guide: "How ordering works" };
}
