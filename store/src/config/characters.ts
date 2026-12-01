/**
 * Kindmark 原創角色（IP）：每個角色有自己的專區頁 /characters/<key>，
 * 設計款以 design_products.character 對應到角色。
 * 角色圖片放在 public/lifestyle/characters/<key>/。
 */
type Text = { zh: string; en: string };
export type Character = {
  key: string;
  /** 角色系列：cute 療癒可愛系；quirky 個性記憶點系 */
  line: "cute" | "quirky";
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
    line: "cute",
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
    line: "cute",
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
  {
    key: "peeko",
    line: "quirky",
    name: "Peeko",
    nick: { zh: "神秘鬆餅頭", en: "The Mystery Waffle Head" },
    tagline: { zh: "永遠戴著方形鬆餅頭盔，只從一格露出發光的眼睛——沒有人看過它的臉。", en: "Always hiding inside a square waffle helmet, with only glowing eyes peeking through one square — no one has ever seen its face." },
    story: [
      { zh: "Peeko 是鬆餅小鎮最神秘的居民。它總是戴著一頂方形鬆餅頭盔，只從其中一格露出兩顆發光的橘色眼睛，連最好的朋友都沒看過它的臉。", en: "Peeko is the most mysterious resident of Waffle Town. It always wears a square waffle helmet, with two glowing orange eyes peeking through one square — not even its best friends have seen its face." },
      { zh: "它很害羞，卻很愛送禮：常常在半夜偷偷把愛心鬆餅放在朋友門口，被發現時會躲到門後，只露出那兩顆發亮的眼睛。", en: "It's shy but loves giving gifts — at night it sneaks heart-shaped waffles onto friends' doorsteps, and when caught it hides behind the door with only its glowing eyes showing." },
      { zh: "據說在極少數的時候，Peeko 會把頭盔掀開一點點……但大家看到的，永遠只有黑暗中的兩點光。", en: "Rumour has it that once in a long while Peeko lifts its helmet a little… but all anyone ever sees are two points of light in the dark." },
    ],
    traits: [
      { label: { zh: "個性", en: "Personality" }, value: { zh: "害羞、神秘、默默付出", en: "Shy, mysterious, quietly kind" } },
      { label: { zh: "喜歡", en: "Loves" }, value: { zh: "半夜送禮物、愛心鬆餅、躲貓貓", en: "Midnight gift drops, heart waffles, hide-and-seek" } },
      { label: { zh: "招牌", en: "Signature" }, value: { zh: "方形鬆餅頭盔、發光的眼睛", en: "Square waffle helmet and glowing eyes" } },
      { label: { zh: "秘密", en: "Secret" }, value: { zh: "沒有人看過它的臉", en: "No one has ever seen its face" } },
    ],
    theme: { bg: "#cdeee0", accent: "#e8892b", ink: "#2b4a40" },
    palette: [
      { name: { zh: "烤鬆餅", en: "Toasted waffle" }, hex: "#D49A4E" },
      { name: { zh: "楓糖", en: "Maple syrup" }, hex: "#B8641E" },
      { name: { zh: "發光橘", en: "Glow orange" }, hex: "#FF8A1F" },
      { name: { zh: "毛衣薄荷", en: "Cardigan mint" }, hex: "#A9DCC6" },
      { name: { zh: "麻糬白", en: "Mochi white" }, hex: "#F6F1E8" },
      { name: { zh: "鞋子焦糖", en: "Caramel shoes" }, hex: "#8A5427" },
    ],
    images: { hero: img("peeko", "hero"), turnaround: img("peeko", "turnaround"), details: img("peeko", "details"), expressions: img("peeko", "expressions"), poses: img("peeko", "poses") },
  },
  {
    key: "nibbo",
    line: "quirky",
    name: "Nibbo",
    nick: { zh: "偷吃鬼", en: "The Little Snack Thief" },
    tagline: { zh: "兩隻鬆餅耳朵都被自己偷咬了一口，嘴邊永遠沾著奶油。", en: "It has nibbled a bite out of both of its own waffle ears, and there's always cream on its face." },
    story: [
      { zh: "Nibbo 是甜點店裡的頭號偷吃嫌犯。它的兩隻鬆餅耳朵，都在某個嘴饞的深夜被自己咬掉了一口——它堅持那是「試吃」。", en: "Nibbo is the bakery's number-one snacking suspect. Both of its waffle ears lost a bite one hungry midnight — it insists that was just 'taste-testing'." },
      { zh: "頭頂的甜甜圈糖霜帽、臉頰上的餅乾屑和嘴邊的奶油，都是它犯案的證據。被抓到時，它會一邊心虛地斜眼看你，一邊把吃一半的甜甜圈藏到背後。", en: "The donut-glaze cap, the cookie crumbs on its cheeks and the cream on its mouth are all evidence. When caught, it gives you a guilty side-eye while hiding a half-eaten donut behind its back." },
      { zh: "雖然嘴饞，Nibbo 其實很大方，最好吃的那一口一定會留給朋友。", en: "For all its snacking, Nibbo is generous — it always saves the best bite for a friend." },
    ],
    traits: [
      { label: { zh: "個性", en: "Personality" }, value: { zh: "嘴饞、心虛、其實很大方", en: "Greedy, guilty, secretly generous" } },
      { label: { zh: "喜歡", en: "Loves" }, value: { zh: "甜甜圈、馬卡龍、半夜的冰箱", en: "Donuts, macarons, the fridge at midnight" } },
      { label: { zh: "招牌", en: "Signature" }, value: { zh: "被咬一口的鬆餅耳朵", en: "Waffle ears with a bite taken out" } },
      { label: { zh: "口頭禪", en: "Catchphrase" }, value: { zh: "「我只是試吃……」", en: "\"I was only taste-testing…\"" } },
    ],
    theme: { bg: "#fbdccb", accent: "#e0607e", ink: "#5a3428" },
    palette: [
      { name: { zh: "麻糬蜜桃", en: "Mochi peach" }, hex: "#F2C7AE" },
      { name: { zh: "鬆餅耳", en: "Waffle ear" }, hex: "#D9A35A" },
      { name: { zh: "糖霜奶白", en: "Glaze cream" }, hex: "#F7E8C8" },
      { name: { zh: "彩色糖粒", en: "Sprinkle pink" }, hex: "#F08AA6" },
      { name: { zh: "巧克力", en: "Chocolate" }, hex: "#6B3B26" },
      { name: { zh: "糖粒藍", en: "Sprinkle blue" }, hex: "#7CC6E8" },
    ],
    images: { hero: img("nibbo", "hero"), turnaround: img("nibbo", "turnaround"), details: img("nibbo", "details"), expressions: img("nibbo", "expressions"), poses: img("nibbo", "poses") },
  },
];


export const LINE_LABEL = { cute: { zh: "療癒可愛系", en: "Cute line" }, quirky: { zh: "個性記憶點系", en: "Quirky line" } } as const;

export const characterByKey = (k: string | null | undefined) => CHARACTERS.find((c) => c.key === k) ?? null;
