/** 部落格列表與「關於我們」的搜尋用標題（各語系）；頁面上的 H1 不變 */
type M = { blog: string; about: string };
const META: Record<string, M> = {
  "zh-TW": { blog: "客製化禮物靈感與印製教學", about: "關於 Kindmark：客製化禮物與品牌周邊" },
  en: { blog: "Custom Gift Ideas & Printing Guides", about: "About Kindmark: Custom Gifts & Branded Merch" },
  ja: { blog: "オリジナルギフトのアイデアと印刷ガイド", about: "Kindmarkについて｜オリジナルグッズ制作" },
  ko: { blog: "커스텀 선물 아이디어 & 인쇄 가이드", about: "Kindmark 소개: 커스텀 선물·굿즈 제작" },
  de: { blog: "Geschenkideen & Ratgeber zum Bedrucken", about: "Über Kindmark: personalisierte Geschenke" },
  fr: { blog: "Idées cadeaux personnalisés et guides", about: "À propos de Kindmark : cadeaux personnalisés" },
  es: { blog: "Ideas de regalos personalizados y guías", about: "Sobre Kindmark: regalos personalizados" },
  "es-419": { blog: "Ideas de regalos personalizados y guías", about: "Sobre Kindmark: regalos personalizados" },
  it: { blog: "Idee regalo personalizzate e guide alla stampa", about: "Chi siamo: Kindmark, regali personalizzati" },
  "pt-BR": { blog: "Ideias de presentes personalizados e guias", about: "Sobre a Kindmark: presentes personalizados" },
  "pt-PT": { blog: "Ideias de presentes personalizados e guias", about: "Sobre a Kindmark: presentes personalizados" },
  nl: { blog: "Cadeau-ideeën en gidsen voor bedrukken", about: "Over Kindmark: gepersonaliseerde cadeaus" },
  sv: { blog: "Presentidéer och guider för eget tryck", about: "Om Kindmark: personliga presenter med tryck" },
  da: { blog: "Gaveidéer og guides til eget tryk", about: "Om Kindmark: personlige gaver med tryk" },
  nb: { blog: "Gaveideer og guider for eget trykk", about: "Om Kindmark: personlige gaver med trykk" },
  pl: { blog: "Pomysły na prezenty i poradniki nadruku", about: "O Kindmark: personalizowane prezenty" },
  th: { blog: "ไอเดียของขวัญสั่งทำและคู่มือสกรีน", about: "เกี่ยวกับ Kindmark ของขวัญสั่งทำ" },
  id: { blog: "Ide Kado Custom & Panduan Cetak", about: "Tentang Kindmark: Kado & Merchandise Custom" },
  vi: { blog: "Ý tưởng quà tặng in theo yêu cầu", about: "Về Kindmark: quà tặng in theo yêu cầu" },
};
export const metaExtra = (locale: string): M => META[locale] ?? META[locale === "de-CH" ? "de" : "en"] ?? META.en;
