/** 設計款的送禮分區（設計款可以屬於多個分區；key 存在 design_products.occasions，以逗號分隔） */
export type Occasion = { key: string; zh: string; en: string; tagZh: string; tagEn: string };

export const OCCASIONS: Occasion[] = [
  { key: "mom", zh: "給媽媽的溫柔", en: "For Mom", tagZh: "把說不出口的謝謝，印在她每天用的東西上", tagEn: "A thank-you she will use every day" },
  { key: "dad", zh: "致最帥的老爸", en: "For Dad", tagZh: "低調有型，老爸也會偷偷炫耀", tagEn: "Understated gifts he will quietly show off" },
  { key: "teacher", zh: "謝謝老師", en: "For Teachers", tagZh: "謝師、畢業、教師節的心意", tagEn: "For graduation and teacher appreciation" },
  { key: "love", zh: "給另一半", en: "For Your Love", tagZh: "紀念日、情人節，一起用的浪漫", tagEn: "Anniversaries, Valentine's and everyday romance" },
  { key: "bestie", zh: "閨蜜好友", en: "For Friends", tagZh: "有梗又有型，朋友一看就懂", tagEn: "Fun, stylish picks your friends will get" },
  { key: "office", zh: "辦公室小確幸", en: "For Coworkers", tagZh: "送同事、交換禮物不踩雷", tagEn: "Safe bets for coworkers and gift swaps" },
  { key: "birthday", zh: "生日驚喜", en: "Birthday", tagZh: "讓壽星開心一整年", tagEn: "Make their birthday last all year" },
  { key: "pet", zh: "毛孩家長", en: "Pet Lovers", tagZh: "給愛貓愛狗的你", tagEn: "For dog and cat people" },
  { key: "festive", zh: "節慶限定", en: "Holidays", tagZh: "聖誕、新年的應景好禮", tagEn: "Christmas and New Year gifts" },
  { key: "self", zh: "犒賞自己", en: "Treat Yourself", tagZh: "辛苦了，送自己一點小療癒", tagEn: "A little something cosy, just for you" },
];

export const occasionByKey = (k: string | null | undefined) => OCCASIONS.find((o) => o.key === k) ?? null;
export const occasionName = (o: Occasion, en: boolean) => (en ? o.en : o.zh);
export const occasionTag = (o: Occasion, en: boolean) => (en ? o.tagEn : o.tagZh);

/** 系列入口用的情境照（送禮對象分區、送禮客製／設計師系列入口）；商品卡片仍用各自的示意圖 */
export const SERIES_PHOTO: Record<string, string> = Object.fromEntries(
  ["mom", "dad", "teacher", "love", "bestie", "office", "birthday", "pet", "festive", "gift", "art"].map((k) => [k, `/lifestyle/series/${k}.webp${k === "art" ? "?v=f3cb29d4" : ""}`]),
);
