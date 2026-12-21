/**
 * 各國搜尋用語：首頁與分類頁的標題、說明、H1 用當地人實際搜尋的說法（例如英國搜 personalised、德國搜「Tassen bedrucken」、日本搜「名入れ」）。
 * 鍵是分類的網址代稱（slug）。沒列到的分類沿用一般的「客製化＋分類名稱」寫法。
 * 純資料與純函式，伺服器使用。
 */
import type { Market } from "./markets";

type Variant = "en-US" | "en-GB" | "de" | "fr" | "ja";
type Pack = {
  home: { title: string; desc: (m: Market) => string };
  /** 分類頁說明：關鍵字＋商品數 */
  catDesc: (phrase: string, n: number, m: Market) => string;
  cats: Record<string, string>;
};

/** 法文站的「寄到哪裡」：法國、盧森堡、摩洛哥 */
const frTo = (m: Pick<Market, "code">) => ({ lu: "au Luxembourg", ma: "au Maroc" } as Record<string, string>)[m.code] ?? "en France";

/** 美式英文（美國、加拿大、菲律賓） */
const US: Record<string, string> = {
  // 男裝
  "c-9225cc69": "Custom Men's Shirts & Apparel", "s-fb8f5835": "Custom T-Shirts – Design Your Own Tee", "s-5ead8adc": "Custom Shorts & Pants", "s-96a2b17e": "Custom Hoodies & Jackets",
  // 運動休閒
  "c-4fb9201e": "Custom Sports Gear & Games", "s-f13986b7": "Custom Puzzles, Games & Toys", "s-c22f05b6": "Custom Sports Gear", "s-f2019036": "Custom Buttons & Music Accessories",
  // 帽子配件
  "c-d78bfb69": "Custom Hats & Accessories", "s-f017d2ed": "Custom Printed Hats & Caps", "s-77497923": "Custom Bandanas & Scarves", "s-49ce4e1d": "Custom Socks with Your Photo or Logo", "s-ddb8ae3e": "Custom Jewelry & Hair Accessories",
  // 包袋
  "c-a56b2fcd": "Custom Bags", "s-13a49b19": "Custom Backpacks", "s-bdf53c27": "Custom Makeup Bags & Pouches", "s-6a33056a": "Custom Tote Bags", "s-92fabd12": "Custom Glasses Cases & Pouches",
  "s-b2e18acf": "Custom Wallets & Card Holders", "s-0b1208f3": "Custom Crossbody Bags", "s-a30c45f8": "Custom Lunch Bags & Coolers", "s-90efe92c": "Custom Fanny Packs", "s-f150b188": "Custom Duffle & Travel Bags",
  // 汽車
  "c-9b15b479": "Custom Car Accessories", "s-01e86f80": "Custom Car Accessories & Organizers", "s-0ee92272": "Custom Car Seat & Steering Wheel Covers", "s-6f0a3639": "Custom Car Sun Shades", "s-851498f3": "Custom Spare Tire Covers",
  // 童裝
  "c-3fb228fe": "Custom Kids' Clothes", "s-b3605f17": "Custom Baby Onesies & Clothes", "s-fa69e4be": "Custom Kids' Hoodies", "s-b84001de": "Custom Kids' T-Shirts", "s-3b099b07": "Custom Kids' Pants & Sets",
  // 女裝
  "c-6f9ad8f5": "Custom Women's Apparel", "s-e5bcaf92": "Custom Women's T-Shirts", "s-bbb93cf1": "Custom Leggings & Pants", "s-b1511df6": "Custom Swimsuits & Activewear", "s-f75b35da": "Custom Dresses & Skirts", "s-f024b09d": "Custom Women's Hoodies",
  // 節慶派對
  "c-eaba8078": "Personalized Christmas & Party Gifts", "s-80ba4fc6": "Personalized Christmas Gifts", "s-1c1a015f": "Personalized Christmas Ornaments", "s-e6f69108": "Custom Gift Bags & Cards", "s-3f793246": "Custom Wedding & Party Favors", "s-db97a226": "Custom Halloween Decorations",
  // 寵物
  "c-092751bd": "Custom Pet Gifts & Supplies", "s-1785f954": "Custom Dog Shirts & Pet Clothes", "s-28462112": "Custom Pet ID Tags", "s-5cd1e1a8": "Custom Pet Beds & Mats", "s-20eabc8b": "Custom Pet Carriers & Toys",
  // 3C
  "c-169b68e3": "Custom Tech Accessories", "s-f6a55f50": "Custom Mouse Pads & Desk Mats",
  // 杯具
  "c-51baa713": "Custom Mugs, Tumblers & Water Bottles", "s-33a6781b": "Custom Mugs – Personalized Coffee Mugs", "s-2b51a061": "Custom Tumblers", "s-eaa789fc": "Custom Glass Cups", "s-7beb7ca4": "Custom Water Bottles",
  // 廚房
  "c-e7ccbe3b": "Custom Kitchen Gifts", "s-05939e58": "Custom Tablecloths, Placemats & Coasters", "s-599ce8e5": "Custom Aprons & Kitchen Towels",
  // 牆面裝飾
  "c-c8f61035": "Custom Wall Art & Photo Decor", "s-191c7e79": "Custom Canvas Prints & Tapestries", "s-cda918a8": "Custom Light Switch Covers",
  // 毯子抱枕寢具
  "c-810df25a": "Custom Blankets, Pillows & Bedding", "s-f27455e6": "Custom Photo Blankets", "s-2b1062a1": "Custom Pillows & Pillowcases", "s-27d1bd88": "Custom Bedding Sets",
  // 鑰匙圈日用
  "c-9f1eed39": "Custom Keychains & Everyday Gifts", "s-2c31aec6": "Custom Keychains", "s-84e9df0f": "Custom Travel Accessories & Storage",
  // 旗幟戶外
  "c-c499f982": "Custom Flags & Garden Decor", "s-c85ec168": "Custom Flags & Banners", "s-18a84d90": "Custom Garden Flags & Mailbox Covers",
  // 衛浴地墊窗簾
  "c-f310cfb4": "Custom Towels, Rugs & Shower Curtains", "s-ef1ce786": "Custom Beach & Bath Towels", "s-202f0ea1": "Custom Rugs & Doormats", "s-3b048450": "Custom Shower Curtains & Curtains", "s-881077f9": "Custom Chair & Furniture Covers",
};

/** 英式英文（英國、澳洲、紐西蘭、愛爾蘭、新加坡、馬來西亞、印度、南非、中東）：送禮類用 personalised，用詞改英式 */
const GB_WORDS: [RegExp, string][] = [
  [/Personalized/g, "Personalised"], [/Jewelry/g, "Jewellery"], [/Favors/g, "Favours"], [/Organizers/g, "Organisers"], [/Pants/g, "Trousers"], [/Fanny Packs/g, "Bum Bags"],
  [/Duffle & Travel Bags/g, "Holdalls & Travel Bags"], [/Baby Onesies/g, "Baby Grows"], [/Mouse Pads/g, "Mouse Mats"], [/Swimsuits/g, "Swimwear"], [/Spare Tire/g, "Spare Tyre"],
  [/Keychains/g, "Keyrings"], [/Light Switch Covers/g, "Light Switch Plates"], [/Kitchen Towels/g, "Tea Towels"], [/Dog Shirts/g, "Dog Jumpers"], [/Coffee Mugs/g, "Photo Mugs"],
];
/** 英國人送禮類商品多搜 personalised，其他（服飾、包袋）仍搜 custom */
const GB_PERSONAL = new Set(["s-33a6781b", "c-51baa713", "s-f27455e6", "c-810df25a", "s-2b1062a1", "s-49ce4e1d", "c-092751bd", "s-28462112", "c-3fb228fe", "s-b3605f17", "s-2c31aec6", "c-9f1eed39", "c-c8f61035", "s-191c7e79", "s-ef1ce786", "s-05939e58", "s-599ce8e5", "c-e7ccbe3b", "s-7beb7ca4", "s-2b51a061"]);
const GB: Record<string, string> = Object.fromEntries(Object.entries(US).map(([k, v]) => {
  let s = GB_WORDS.reduce((a, [re, to]) => a.replace(re, to), v);
  if (GB_PERSONAL.has(k)) s = s.replace(/^Custom /, "Personalised ");
  return [k, s];
}));
GB["s-33a6781b"] = "Personalised Mugs – Custom Photo Mugs";

const DE: Record<string, string> = {
  "c-9225cc69": "Herrenbekleidung bedrucken", "s-fb8f5835": "T-Shirts bedrucken lassen", "s-5ead8adc": "Shorts & Hosen bedrucken", "s-96a2b17e": "Hoodies & Jacken bedrucken",
  "c-4fb9201e": "Sport & Freizeit personalisiert", "s-f13986b7": "Fotopuzzle, Spiele & Spielzeug personalisiert", "s-c22f05b6": "Sportartikel bedrucken", "s-f2019036": "Buttons & Musikzubehör bedrucken",
  "c-d78bfb69": "Caps & Accessoires bedrucken", "s-f017d2ed": "Caps & Mützen bedrucken", "s-77497923": "Bandanas & Schals bedrucken", "s-49ce4e1d": "Socken mit Foto oder Logo bedrucken", "s-ddb8ae3e": "Schmuck & Haarschmuck personalisiert",
  "c-a56b2fcd": "Taschen bedrucken", "s-13a49b19": "Rucksäcke bedrucken", "s-bdf53c27": "Kosmetiktaschen bedrucken", "s-6a33056a": "Stoffbeutel & Jutebeutel bedrucken", "s-92fabd12": "Brillenetuis & Täschchen bedrucken",
  "s-b2e18acf": "Geldbörsen & Kartenetuis personalisiert", "s-0b1208f3": "Umhängetaschen bedrucken", "s-a30c45f8": "Lunchtaschen & Kühltaschen bedrucken", "s-90efe92c": "Bauchtaschen bedrucken", "s-f150b188": "Sporttaschen & Reisetaschen bedrucken",
  "c-9b15b479": "Autozubehör personalisiert", "s-01e86f80": "Autozubehör & Organizer bedrucken", "s-0ee92272": "Sitzbezüge & Lenkradbezüge bedrucken", "s-6f0a3639": "Auto-Sonnenschutz bedrucken", "s-851498f3": "Reserveradabdeckung bedrucken",
  "c-3fb228fe": "Kinderkleidung bedrucken", "s-b3605f17": "Babykleidung & Bodys bedrucken", "s-fa69e4be": "Kinder-Hoodies bedrucken", "s-b84001de": "Kinder-T-Shirts bedrucken", "s-3b099b07": "Kinderhosen & Sets bedrucken",
  "c-6f9ad8f5": "Damenbekleidung bedrucken", "s-e5bcaf92": "Damen-T-Shirts bedrucken", "s-bbb93cf1": "Leggings & Hosen bedrucken", "s-b1511df6": "Badeanzüge & Sportbekleidung bedrucken", "s-f75b35da": "Kleider & Röcke bedrucken", "s-f024b09d": "Damen-Hoodies bedrucken",
  "c-eaba8078": "Personalisierte Weihnachts- & Partygeschenke", "s-80ba4fc6": "Personalisierte Weihnachtsgeschenke", "s-1c1a015f": "Christbaumschmuck personalisiert", "s-e6f69108": "Geschenktüten & Karten bedrucken", "s-3f793246": "Hochzeit & Party: Gastgeschenke personalisiert", "s-db97a226": "Halloween-Deko bedrucken",
  "c-092751bd": "Personalisierte Tiergeschenke & Haustierbedarf", "s-1785f954": "Hundeshirts & Hundekleidung bedrucken", "s-28462112": "Hundemarken personalisiert", "s-5cd1e1a8": "Hundebetten & Napfunterlagen bedrucken", "s-20eabc8b": "Transporttaschen & Hundespielzeug bedrucken",
  "c-169b68e3": "Technik-Zubehör bedrucken", "s-f6a55f50": "Mauspads & Schreibtischunterlagen bedrucken",
  "c-51baa713": "Tassen, Becher & Trinkflaschen bedrucken", "s-33a6781b": "Tassen bedrucken – Fototassen selbst gestalten", "s-2b51a061": "Thermobecher bedrucken", "s-eaa789fc": "Gläser bedrucken", "s-7beb7ca4": "Trinkflaschen bedrucken",
  "c-e7ccbe3b": "Küche & Tisch personalisiert", "s-05939e58": "Tischdecken, Tischsets & Untersetzer bedrucken", "s-599ce8e5": "Schürzen bedrucken",
  "c-c8f61035": "Wandbilder & Fotodeko selbst gestalten", "s-191c7e79": "Leinwand & Wandteppiche mit Foto bedrucken", "s-cda918a8": "Lichtschalter-Abdeckungen bedrucken",
  "c-810df25a": "Decken, Kissen & Bettwäsche bedrucken", "s-f27455e6": "Fotodecke selbst gestalten", "s-2b1062a1": "Fotokissen & Kissenbezüge bedrucken", "s-27d1bd88": "Bettwäsche bedrucken",
  "c-9f1eed39": "Schlüsselanhänger & Alltagsgeschenke personalisiert", "s-2c31aec6": "Schlüsselanhänger personalisiert", "s-84e9df0f": "Reisezubehör & Aufbewahrung bedrucken",
  "c-c499f982": "Fahnen & Gartendeko bedrucken", "s-c85ec168": "Fahnen & Flaggen bedrucken", "s-18a84d90": "Gartenflaggen & Briefkasten-Deko bedrucken",
  "c-f310cfb4": "Handtücher, Teppiche & Duschvorhänge bedrucken", "s-ef1ce786": "Handtücher & Strandtücher bedrucken", "s-202f0ea1": "Teppiche & Fußmatten bedrucken", "s-3b048450": "Duschvorhänge & Vorhänge bedrucken", "s-881077f9": "Stuhlhussen & Möbelbezüge bedrucken",
};

const FR: Record<string, string> = {
  "c-9225cc69": "Vêtements homme personnalisés", "s-fb8f5835": "T-shirt personnalisé – créez votre t-shirt", "s-5ead8adc": "Shorts & pantalons personnalisés", "s-96a2b17e": "Sweat à capuche & vestes personnalisés",
  "c-4fb9201e": "Sport & loisirs personnalisés", "s-f13986b7": "Puzzles, jeux & jouets personnalisés", "s-c22f05b6": "Articles de sport personnalisés", "s-f2019036": "Badges & accessoires de musique personnalisés",
  "c-d78bfb69": "Casquettes & accessoires personnalisés", "s-f017d2ed": "Casquettes & bonnets personnalisés", "s-77497923": "Bandanas & foulards personnalisés", "s-49ce4e1d": "Chaussettes personnalisées avec photo", "s-ddb8ae3e": "Bijoux & accessoires cheveux personnalisés",
  "c-a56b2fcd": "Sacs personnalisés", "s-13a49b19": "Sacs à dos personnalisés", "s-bdf53c27": "Trousses de toilette & pochettes personnalisées", "s-6a33056a": "Tote bags personnalisés", "s-92fabd12": "Étuis à lunettes & pochettes personnalisés",
  "s-b2e18acf": "Portefeuilles & porte-cartes personnalisés", "s-0b1208f3": "Sacs bandoulière personnalisés", "s-a30c45f8": "Sacs isothermes & lunch bags personnalisés", "s-90efe92c": "Sacs banane personnalisés", "s-f150b188": "Sacs de sport & de voyage personnalisés",
  "c-9b15b479": "Accessoires auto personnalisés", "s-01e86f80": "Accessoires & rangements auto personnalisés", "s-0ee92272": "Housses de siège & de volant personnalisées", "s-6f0a3639": "Pare-soleil voiture personnalisés", "s-851498f3": "Housses de roue de secours personnalisées",
  "c-3fb228fe": "Vêtements enfant personnalisés", "s-b3605f17": "Body bébé & vêtements bébé personnalisés", "s-fa69e4be": "Sweats enfant personnalisés", "s-b84001de": "T-shirts enfant personnalisés", "s-3b099b07": "Pantalons & ensembles enfant personnalisés",
  "c-6f9ad8f5": "Vêtements femme personnalisés", "s-e5bcaf92": "T-shirts femme personnalisés", "s-bbb93cf1": "Leggings & pantalons personnalisés", "s-b1511df6": "Maillots de bain & tenues de sport personnalisés", "s-f75b35da": "Robes & jupes personnalisées", "s-f024b09d": "Sweats femme personnalisés",
  "c-eaba8078": "Cadeaux de Noël & de fête personnalisés", "s-80ba4fc6": "Cadeaux de Noël personnalisés", "s-1c1a015f": "Boules de Noël personnalisées", "s-e6f69108": "Sacs cadeaux & cartes personnalisés", "s-3f793246": "Cadeaux invités mariage personnalisés", "s-db97a226": "Décorations d'Halloween personnalisées",
  "c-092751bd": "Cadeaux & accessoires pour animaux personnalisés", "s-1785f954": "Vêtements pour chien personnalisés", "s-28462112": "Médailles pour chien personnalisées", "s-5cd1e1a8": "Coussins & tapis pour animaux personnalisés", "s-20eabc8b": "Sacs de transport & jouets pour animaux personnalisés",
  "c-169b68e3": "Accessoires high-tech personnalisés", "s-f6a55f50": "Tapis de souris & sous-mains personnalisés",
  "c-51baa713": "Mugs, gobelets & gourdes personnalisés", "s-33a6781b": "Mug personnalisé – mug photo", "s-2b51a061": "Mugs isothermes personnalisés", "s-eaa789fc": "Verres personnalisés", "s-7beb7ca4": "Gourdes personnalisées",
  "c-e7ccbe3b": "Cuisine & art de la table personnalisés", "s-05939e58": "Nappes, sets de table & sous-verres personnalisés", "s-599ce8e5": "Tabliers personnalisés",
  "c-c8f61035": "Déco murale & tableaux photo personnalisés", "s-191c7e79": "Toiles photo & tentures murales personnalisées", "s-cda918a8": "Plaques d'interrupteur personnalisées",
  "c-810df25a": "Plaids, coussins & linge de lit personnalisés", "s-f27455e6": "Plaid photo personnalisé", "s-2b1062a1": "Coussins & housses de coussin personnalisés", "s-27d1bd88": "Housses de couette personnalisées",
  "c-9f1eed39": "Porte-clés & objets du quotidien personnalisés", "s-2c31aec6": "Porte-clés personnalisés", "s-84e9df0f": "Accessoires de voyage & rangements personnalisés",
  "c-c499f982": "Drapeaux & déco de jardin personnalisés", "s-c85ec168": "Drapeaux & banderoles personnalisés", "s-18a84d90": "Drapeaux de jardin & déco de boîte aux lettres personnalisés",
  "c-f310cfb4": "Serviettes, tapis & rideaux de douche personnalisés", "s-ef1ce786": "Serviettes de bain & de plage personnalisées", "s-202f0ea1": "Tapis & paillassons personnalisés", "s-3b048450": "Rideaux de douche & rideaux personnalisés", "s-881077f9": "Housses de chaise & de meuble personnalisées",
};

const JA: Record<string, string> = {
  "c-9225cc69": "メンズウェア オリジナルプリント", "s-fb8f5835": "オリジナルTシャツ作成｜1枚から", "s-5ead8adc": "オリジナルショートパンツ・パンツ", "s-96a2b17e": "オリジナルパーカー・ジャケット作成",
  "c-4fb9201e": "スポーツ・レジャー オリジナルグッズ", "s-f13986b7": "オリジナルパズル・ゲーム・おもちゃ", "s-c22f05b6": "スポーツ用品 オリジナルプリント", "s-f2019036": "オリジナル缶バッジ・音楽グッズ",
  "c-d78bfb69": "帽子・小物 オリジナルプリント", "s-f017d2ed": "オリジナルキャップ・帽子作成", "s-77497923": "オリジナルバンダナ・スカーフ", "s-49ce4e1d": "オリジナル靴下｜写真・ロゴ入れ", "s-ddb8ae3e": "名入れアクセサリー・ヘアアクセ",
  "c-a56b2fcd": "オリジナルバッグ作成", "s-13a49b19": "オリジナルリュック作成", "s-bdf53c27": "オリジナルポーチ・化粧ポーチ", "s-6a33056a": "オリジナルトートバッグ作成", "s-92fabd12": "オリジナルメガネケース・ポーチ",
  "s-b2e18acf": "名入れ財布・カードケース", "s-0b1208f3": "オリジナルショルダーバッグ", "s-a30c45f8": "オリジナル保冷バッグ・ランチバッグ", "s-90efe92c": "オリジナルウエストポーチ", "s-f150b188": "オリジナルスポーツバッグ・旅行バッグ",
  "c-9b15b479": "カー用品 オリジナルプリント", "s-01e86f80": "オリジナルカー用品・収納", "s-0ee92272": "オリジナルシートカバー・ハンドルカバー", "s-6f0a3639": "オリジナルサンシェード", "s-851498f3": "オリジナルスペアタイヤカバー",
  "c-3fb228fe": "名入れ子供服・キッズウェア", "s-b3605f17": "名入れベビー服・ロンパース", "s-fa69e4be": "キッズ オリジナルパーカー", "s-b84001de": "キッズ オリジナルTシャツ", "s-3b099b07": "キッズ パンツ・セットアップ オリジナル",
  "c-6f9ad8f5": "レディースウェア オリジナルプリント", "s-e5bcaf92": "レディース オリジナルTシャツ", "s-bbb93cf1": "オリジナルレギンス・パンツ", "s-b1511df6": "オリジナル水着・スポーツウェア", "s-f75b35da": "オリジナルワンピース・スカート", "s-f024b09d": "レディース オリジナルパーカー",
  "c-eaba8078": "名入れクリスマス・パーティーギフト", "s-80ba4fc6": "名入れクリスマスプレゼント", "s-1c1a015f": "名入れクリスマスオーナメント", "s-e6f69108": "オリジナルギフトバッグ・カード", "s-3f793246": "名入れプチギフト・ウェディング", "s-db97a226": "オリジナルハロウィン飾り",
  "c-092751bd": "うちの子グッズ・ペット用品オーダー", "s-1785f954": "うちの子 オリジナル犬服・ペット服", "s-28462112": "名入れ迷子札・ペットタグ", "s-5cd1e1a8": "オリジナルペットベッド・マット", "s-20eabc8b": "オリジナルペットキャリー・おもちゃ",
  "c-169b68e3": "PC・スマホ小物 オリジナルプリント", "s-f6a55f50": "オリジナルマウスパッド・デスクマット",
  "c-51baa713": "名入れマグカップ・タンブラー・ボトル", "s-33a6781b": "オリジナルマグカップ作成｜名入れ・写真プリント", "s-2b51a061": "名入れタンブラー", "s-eaa789fc": "名入れグラス", "s-7beb7ca4": "名入れ水筒・ボトル",
  "c-e7ccbe3b": "キッチン・テーブル オリジナルグッズ", "s-05939e58": "オリジナルテーブルクロス・ランチョンマット・コースター", "s-599ce8e5": "名入れエプロン",
  "c-c8f61035": "オリジナルアートパネル・インテリア", "s-191c7e79": "写真入りキャンバス・タペストリー", "s-cda918a8": "オリジナルスイッチプレート",
  "c-810df25a": "オリジナルブランケット・クッション・寝具", "s-f27455e6": "写真入りブランケット作成", "s-2b1062a1": "写真入りクッション・枕カバー", "s-27d1bd88": "オリジナル布団カバー・寝具",
  "c-9f1eed39": "名入れキーホルダー・日用品", "s-2c31aec6": "名入れキーホルダー作成", "s-84e9df0f": "オリジナルトラベルグッズ・収納",
  "c-c499f982": "オリジナルフラッグ・ガーデン雑貨", "s-c85ec168": "オリジナルフラッグ・旗・横断幕", "s-18a84d90": "オリジナルガーデンフラッグ・ポストカバー",
  "c-f310cfb4": "オリジナルタオル・ラグ・シャワーカーテン", "s-ef1ce786": "名入れタオル・バスタオル", "s-202f0ea1": "オリジナルラグ・玄関マット", "s-3b048450": "オリジナルシャワーカーテン・カーテン", "s-881077f9": "オリジナルチェアカバー・家具カバー",
};

const PACKS: Record<Variant, Pack> = {
  "en-US": {
    home: { title: "Custom Gifts & Personalized Merch – No Minimum | Kindmark", desc: (m) => `Design custom gifts online: mugs, t-shirts, photo blankets, tote bags and more with your photo, logo or text. Order from 1 piece with a live preview. Ships to ${m.countryName}.` },
    catDesc: (p, n, m) => `${p}: ${n} products you can design online with your photo, logo or text. No minimum order, live preview, delivered to ${m.countryName}.`,
    cats: US,
  },
  "en-GB": {
    home: { title: "Personalised Gifts & Custom Merchandise – No Minimum | Kindmark", desc: (m) => `Create personalised gifts online: photo mugs, t-shirts, blankets, tote bags and more with your photo, logo or text. Order from just 1 item with a live preview. Delivery to ${m.countryName}.` },
    catDesc: (p, n, m) => `${p}: ${n} products to design online with your photo, logo or text. No minimum order, live preview, delivered to ${m.countryName}.`,
    cats: GB,
  },
  de: {
    home: { title: "Personalisierte Geschenke & Fotogeschenke ab 1 Stück | Kindmark", desc: (m) => `Tassen, T-Shirts, Fotodecken, Taschen und mehr mit eigenem Foto, Logo oder Text bedrucken lassen. Online gestalten mit Live-Vorschau, ab 1 Stück bestellen, Versand nach ${m.countryName}.` },
    catDesc: (p, n, m) => `${p}: ${n} Produkte online mit Foto, Logo oder Text gestalten. Ab 1 Stück, mit Live-Vorschau, Versand nach ${m.countryName}.`,
    cats: DE,
  },
  fr: {
    home: { title: "Cadeaux personnalisés & objets personnalisés dès 1 pièce | Kindmark", desc: (m) => `Créez vos cadeaux personnalisés en ligne : mug photo, t-shirt, plaid, tote bag et plus avec votre photo, logo ou texte. Aperçu en direct, commande dès 1 pièce, livraison ${frTo(m)}.` },
    catDesc: (p, n, m) => `${p} : ${n} produits à personnaliser en ligne avec votre photo, logo ou texte. Dès 1 pièce, aperçu en direct, livraison ${frTo(m)}.`,
    cats: FR,
  },
  ja: {
    home: { title: "名入れギフト・オリジナルグッズ作成｜1個から｜Kindmark", desc: () => "写真・ロゴ・名入れで、マグカップ、Tシャツ、ブランケット、トートバッグなどをオンラインで簡単デザイン。仕上がりをその場で確認でき、1個から注文OK。日本へお届けします。" },
    catDesc: (p, n) => `${p}｜写真・ロゴ・名入れで${n}種類をオンラインでデザイン。1個から注文OK、仕上がりをその場で確認、日本へお届け。`,
    cats: JA,
  },
};

/** 市場用哪一套（沒有在地關鍵字的市場回傳 null，沿用一般翻譯） */
export function variantOf(m: Pick<Market, "code" | "locale">): Variant | null {
  if (m.locale === "en") return ["us", "ca", "ph"].includes(m.code) ? "en-US" : "en-GB";
  if (m.locale === "de" || m.locale === "de-CH") return "de";
  if (m.locale === "fr") return "fr";
  if (m.locale === "ja") return "ja";
  return null;
}
/** 瑞士德文不用 ß */
const fix = (m: Pick<Market, "locale">, s: string) => (m.locale === "de-CH" ? s.replace(/ß/g, "ss") : s);

/** 首頁標題與說明 */
export function seoHome(m: Market): { title: string; description: string } | null {
  const v = variantOf(m);
  return v ? { title: fix(m, PACKS[v].home.title), description: fix(m, PACKS[v].home.desc(m)) } : null;
}
/** 分類頁的搜尋用標題（同時用在 H1）與說明 */
export function seoCategory(m: Market, slug: string, n: number): { title: string; description: string } | null {
  const v = variantOf(m);
  const p = v && PACKS[v].cats[slug];
  return v && p ? { title: fix(m, p), description: fix(m, PACKS[v].catDesc(p, n, m)) } : null;
}
