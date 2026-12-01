/**
 * Kindmark 原創角色（IP）：每個角色有自己的專區頁 /characters/<key>，
 * 設計款以 design_products.character 對應到角色。
 * 角色圖片放在 public/lifestyle/characters/<key>/。
 */
type Text = { zh: string; en: string };
export type Character = {
  key: string;
  name: string;
  nick: Text;
  tagline: Text;
  story: Text[];
  traits: { label: Text; value: Text }[];
  /** 主色（頁面底色、按鈕） */
  theme: { bg: string; accent: string; ink: string };
  palette: { name: Text; hex: string }[];
  /** 設定稿圖片：主視覺、三視圖、細節、表情、動作 */
  images: { hero: string; turnaround: string; details: string; expressions: string; poses: string };
};

const img = (key: string, name: string) => `/lifestyle/characters/${key}/${name}.webp`;

export const CHARACTERS: Character[] = [
  {
    key: "moffle",
    name: "Moffle",
    nick: { zh: "鬆餅寶寶", en: "The Waffle Baby" },
    tagline: { zh: "戴著剛出爐鬆餅帽的小寶寶，奶油一融化就代表它很開心。", en: "A little one in a freshly baked waffle hood — when the butter melts, it's happy." },
    story: [
      { zh: "Moffle 住在早午餐小鎮，每天早上都會戴上剛烤好的鬆餅帽出門。帽頂那塊奶油是它的心情指標：開心的時候會慢慢融化，滴下一點點蜂蜜。", en: "Moffle lives in Brunch Town and heads out every morning in a freshly baked waffle hood. The pat of butter on top is its mood ring: when Moffle is happy, it slowly melts and drips a little honey." },
      { zh: "臉頰上的鬆餅格紋腮紅，是它「被烤得剛剛好」的印記。Moffle 動作慢條斯理、很愛撒嬌，一害羞就把雙手縮進毛衣袖子裡。", en: "The waffle-grid blush on its cheeks is the mark of being 'baked just right'. Moffle is slow, sweet and a little clingy, and hides its hands in its sweater sleeves whenever it feels shy." },
      { zh: "它最喜歡做的事，是把熱可可和小禮物送給朋友——尤其是最好的朋友 Jellie。", en: "Its favourite thing is bringing hot cocoa and little gifts to friends — especially its best friend Jellie." },
    ],
    traits: [
      { label: { zh: "個性", en: "Personality" }, value: { zh: "溫吞、愛撒嬌、容易害羞", en: "Easy-going, cuddly, a little shy" } },
      { label: { zh: "喜歡", en: "Loves" }, value: { zh: "熱可可、蜂蜜、送禮物", en: "Hot cocoa, honey, giving gifts" } },
      { label: { zh: "招牌", en: "Signature" }, value: { zh: "鬆餅帽兜、鬆餅格紋腮紅", en: "Waffle hood and waffle-grid blush" } },
      { label: { zh: "頭身比", en: "Proportions" }, value: { zh: "約 2.5 頭身", en: "About 2.5 heads tall" } },
    ],
    theme: { bg: "#fbefc8", accent: "#c98a2e", ink: "#4a3320" },
    palette: [
      { name: { zh: "鬆餅金", en: "Waffle gold" }, hex: "#D9A04A" },
      { name: { zh: "蜂蜜琥珀", en: "Honey amber" }, hex: "#C8781E" },
      { name: { zh: "奶油黃", en: "Butter" }, hex: "#F6E08A" },
      { name: { zh: "麻糬膚", en: "Mochi skin" }, hex: "#F7DCC8" },
      { name: { zh: "毛衣奶白", en: "Knit cream" }, hex: "#F1E6CF" },
      { name: { zh: "靴子可可", en: "Cocoa boots" }, hex: "#7A4A2A" },
    ],
    images: { hero: img("moffle", "hero"), turnaround: img("moffle", "turnaround"), details: img("moffle", "details"), expressions: img("moffle", "expressions"), poses: img("moffle", "poses") },
  },
  {
    key: "jellie",
    name: "Jellie",
    nick: { zh: "果凍寶寶", en: "The Jelly Dreamer" },
    tagline: { zh: "從夢裡的果凍雲掉下來的寶寶，心情都寫在半透明的果凍臉上。", en: "A baby who fell from a jelly cloud in a dream — every feeling shows on its see-through jelly face." },
    story: [
      { zh: "Jellie 是某天晚上從夢裡的果凍雲掉下來的寶寶。它的臉是半透明的粉紅果凍，開心、害羞、想睡的時候，臉上都會冒出不一樣的小泡泡。", en: "Jellie dropped from a jelly cloud in a dream one night. Its face is see-through pink jelly, and little bubbles rise inside it when it feels happy, shy or sleepy." },
      { zh: "它總是穿著薄荷綠的鬆餅格紋睡衣、戴著毛球睡帽，走到哪都抱著雲朵枕頭，隨時準備睡一場好覺。", en: "It always wears a mint waffle-knit onesie and a pom-pom nightcap, and carries a cloud pillow everywhere, ready for a good nap." },
      { zh: "Jellie 天真又好奇，很容易被感動，一哭就會掉下亮晶晶的果凍眼淚。最好的朋友是會送它熱可可的 Moffle。", en: "Jellie is curious, innocent and easily moved — when it cries, sparkly jelly tears roll down. Its best friend is Moffle, who always brings hot cocoa." },
    ],
    traits: [
      { label: { zh: "個性", en: "Personality" }, value: { zh: "天真、好奇、很容易感動", en: "Innocent, curious, easily moved" } },
      { label: { zh: "喜歡", en: "Loves" }, value: { zh: "星星夜燈、午睡、睡前故事", en: "Star night lights, naps, bedtime stories" } },
      { label: { zh: "招牌", en: "Signature" }, value: { zh: "半透明果凍臉、泡泡眼", en: "See-through jelly face and bubble eyes" } },
      { label: { zh: "頭身比", en: "Proportions" }, value: { zh: "約 2.5 頭身", en: "About 2.5 heads tall" } },
    ],
    theme: { bg: "#d9f0e6", accent: "#e98aa6", ink: "#2f4a44" },
    palette: [
      { name: { zh: "果凍粉", en: "Jelly pink" }, hex: "#F4A6B8" },
      { name: { zh: "腮紅桃", en: "Blush peach" }, hex: "#F28C8C" },
      { name: { zh: "睡衣薄荷", en: "Pajama mint" }, hex: "#A8DCCB" },
      { name: { zh: "毛球白", en: "Pom-pom white" }, hex: "#F7F5F0" },
      { name: { zh: "泡泡虹彩", en: "Bubble iris" }, hex: "#C9D6F2" },
      { name: { zh: "夜空藍", en: "Night sky" }, hex: "#5D6E9E" },
    ],
    images: { hero: img("jellie", "hero"), turnaround: img("jellie", "turnaround"), details: img("jellie", "details"), expressions: img("jellie", "expressions"), poses: img("jellie", "poses") },
  },
];

export const characterByKey = (k: string | null | undefined) => CHARACTERS.find((c) => c.key === k) ?? null;
