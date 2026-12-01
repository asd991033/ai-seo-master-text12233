/**
 * 送禮分區頁下方的「送禮建議」：怎麼挑、寫什麼字、常見問題（同時輸出 FAQPage 結構化資料）。
 * 內容只寫網站真的做得到的事：一件起訂、名字與祝福語可在線上排版改、可在下單前看效果圖。
 */
type Faq = { q: string; a: string };
type Lang = { title: string; intro: string[]; tips: string[]; wording: string[]; faq: Faq[] };
export type OccasionGuide = { zh: Lang; en: Lang };

const COMMON_ZH: Faq[] = [
  { q: "上面的名字和祝福語可以改嗎？", a: "可以。點「改成我的文字」會打開線上排版，直接改字、換字體和顏色，改完會即時看到成品效果圖，確認後再下單。" },
  { q: "只買一件可以嗎？", a: "可以，所有設計款都是一件起訂；數量越多單價越低。" },
];
const COMMON_EN: Faq[] = [
  { q: "Can I change the name and message?", a: "Yes. Tap 'Add my own text' to open the online designer, edit the words, font and colour, and see a live preview before you order." },
  { q: "Can I order just one?", a: "Yes. Every design can be ordered from a single piece, and the unit price drops as the quantity goes up." },
];

export const OCCASION_GUIDES: Record<string, OccasionGuide> = {
  mom: {
    zh: {
      title: "送媽媽什麼禮物好？",
      intro: [
        "媽媽最常說「不用買啦」，但每天都會用到、上面又有你的名字和一句話的東西，她會用很久。比起一次性的花束或蛋糕，印上專屬祝福的馬克杯、帆布袋、抱枕或毛毯，是母親節、生日或平常想說謝謝時最實用的選擇。",
        "挑選時先想她的生活：早上一定要喝杯咖啡或茶的，選馬克杯；常去市場、上課或散步的，選帆布袋；喜歡窩在沙發的，選抱枕或毛毯；愛下廚的，選圍裙。",
      ],
      tips: ["馬克杯：每天都會用到，最不會出錯", "帆布袋：買菜、出門都帶著，大面積印刷最有質感", "抱枕、毛毯：居家感強，適合送長輩或新手媽媽", "圍裙：送愛做菜、愛烘焙的媽媽"],
      wording: ["Best Mom Ever／Love, 你的名字", "Mom, you're my sunshine", "Thank you, Mom＋孩子們的名字", "新手媽媽：寶寶的名字＋出生日期"],
      faq: [{ q: "母親節前多久要下單？", a: "客製商品需要生產時間，各商品頁有標示生產天數，加上運送約數個工作天；建議母親節前兩到三週下單比較從容。" }, ...COMMON_ZH],
    },
    en: {
      title: "What to get Mom",
      intro: ["Mom always says she doesn't need anything, but something she uses every day — with your name and a few words on it — will stay with her for years. A personalised mug, tote, cushion or blanket beats flowers that fade by the weekend.", "Think about her day: a mug for the morning coffee, a tote for errands and walks, a cushion or blanket for the sofa, an apron if she loves to cook."],
      tips: ["Mug: used daily, the safest pick", "Tote: carried everywhere, with a big printed area", "Cushion or blanket: cosy, great for grandmas and new moms", "Apron: for the mom who loves to cook or bake"],
      wording: ["Best Mom Ever / Love, your name", "Mom, you're my sunshine", "Thank you, Mom + the kids' names", "New mom: baby's name + birth date"],
      faq: [{ q: "How early should I order for Mother's Day?", a: "Personalised items need production time (shown on each product page) plus delivery, so ordering two to three weeks ahead is comfortable." }, ...COMMON_EN],
    },
  },
  dad: {
    zh: {
      title: "送爸爸什麼禮物好？",
      intro: ["爸爸的禮物不需要太花俏，低調、耐用、跟他的興趣有關最重要。印上「DAD」「King of the Grill」或孩子名字的馬克杯，辦公室用、家裡用都很自然；喜歡戶外的爸爸，可以選露營、釣魚主題的設計。", "父親節、生日或退休紀念都適合，字可以簡短有力，也可以放全家人的名字。"],
      tips: ["馬克杯：上班、在家都用得到，最實用", "帆布袋：戶外、運動、買菜都能帶", "圍裙：送愛烤肉、愛下廚的爸爸"],
      wording: ["DAD／THE LEGEND", "King of the Grill", "Adventure Dad＋孩子的名字", "Grandpa／Fishing Buddy"],
      faq: [{ q: "父親節前多久要下單？", a: "建議父親節前兩到三週下單，扣掉生產天數（見商品頁）與運送時間會比較從容。" }, ...COMMON_ZH],
    },
    en: {
      title: "What to get Dad",
      intro: ["Gifts for Dad work best when they're understated, sturdy and tied to what he loves. A mug that says DAD, 'King of the Grill' or the kids' names fits right in at work or at home; outdoorsy dads will like the camping and fishing designs.", "Perfect for Father's Day, birthdays or retirement — keep the words short, or add the whole family's names."],
      tips: ["Mug: used daily at work or home", "Tote: for outdoors, sports and errands", "Apron: for the BBQ or kitchen dad"],
      wording: ["DAD / THE LEGEND", "King of the Grill", "Adventure Dad + kids' names", "Grandpa / Fishing Buddy"],
      faq: [{ q: "How early should I order for Father's Day?", a: "Two to three weeks ahead leaves time for production (shown on each product page) and delivery." }, ...COMMON_EN],
    },
  },
  teacher: {
    zh: {
      title: "謝師禮、畢業禮送什麼好？",
      intro: ["謝師禮最重要的是心意與實用：老師每天備課、改作業，一個印著「Thank you, Teacher」和班級名稱的馬克杯，或裝得下課本的帆布袋，都會天天用到。", "全班一起送時，可以把班級、屆數或全班的名字放上去；畢業禮則可以寫上畢業年份與祝福。"],
      tips: ["馬克杯：老師最常收到也最常用的禮物", "帆布袋：裝課本、作業簿剛剛好", "全班合送：一件起訂，也可以一次訂多件分送"],
      wording: ["Thank You, Teacher／from Class 6B", "Thank you for helping me grow", "Best Teacher Ever／老師的名字", "Class of 2026／So proud of you"],
      faq: [{ q: "全班要送同一款可以嗎？", a: "可以，一次訂多件單價會更低；如果每個人想放不同名字，可以分開設計後一起下單。" }, ...COMMON_ZH],
    },
    en: {
      title: "Teacher and graduation gift ideas",
      intro: ["The best teacher gifts are thoughtful and useful. A mug with 'Thank you, Teacher' and your class name, or a tote big enough for books and marking, gets used every single day.", "For a class gift, add the class, year or everyone's names; for graduation, add the year and a proud message."],
      tips: ["Mug: the classic teacher gift that gets used", "Tote: fits books and notebooks", "Class gift: order one, or several to share"],
      wording: ["Thank You, Teacher / from Class 6B", "Thank you for helping me grow", "Best Teacher Ever / teacher's name", "Class of 2026 / So proud of you"],
      faq: [{ q: "Can the whole class order the same design?", a: "Yes — larger quantities lower the unit price. If each item needs a different name, design them separately and order together." }, ...COMMON_EN],
    },
  },
  love: {
    zh: {
      title: "送另一半什麼禮物好？",
      intro: ["紀念日、情人節或新婚，最有意義的禮物是只屬於你們的：寫上兩個人的名字、在一起的年份，或一句只有你們懂的話。", "情侶對杯、一起用的毛毯或掛旗都很適合；新婚可以選 Mr & Mrs 款，週年紀念則放上紀念日期。"],
      tips: ["馬克杯：可以各買一個當對杯", "毛毯、抱枕：兩個人一起窩沙發用", "帆布袋：約會、旅行時帶著"],
      wording: ["Ethan & Ava／EST. 2026", "To the moon and back", "Mr & Mrs／結婚年份", "You & Me"],
      faq: [{ q: "可以做成一對、兩個名字不一樣嗎？", a: "可以，分別打開排版改成各自的名字後一起下單即可。" }, ...COMMON_ZH],
    },
    en: {
      title: "Gift ideas for your partner",
      intro: ["For anniversaries, Valentine's Day or newlyweds, the most meaningful gift is one that's only yours: both names, the year you met, or a line only you two understand.", "Matching mugs, a blanket to share or a welcome flag all work; choose the Mr & Mrs designs for newlyweds and add the date for anniversaries."],
      tips: ["Mugs: order two as a matching pair", "Blanket or cushion: for sofa nights together", "Tote: for dates and trips"],
      wording: ["Ethan & Ava / EST. 2026", "To the moon and back", "Mr & Mrs / wedding year", "You & Me"],
      faq: [{ q: "Can I make a pair with different names?", a: "Yes — edit each one in the designer and order them together." }, ...COMMON_EN],
    },
  },
  bestie: {
    zh: {
      title: "送閨蜜、好朋友什麼禮物好？",
      intro: ["送好朋友的禮物要有梗又好看：一起去過的海邊、愛喝的珍奶、共同的旅行回憶，配上你們的名字，就是一看就懂的專屬禮物。", "生日、畢業、出國或單純想謝謝她，都可以挑一款再改成你們之間的暗號。"],
      tips: ["帆布袋：每天背出門，最常被看到", "馬克杯：可以做成姊妹款", "生日禮：搭配生日分區的款式"],
      wording: ["Besties Forever／Mia & Zoe", "Salty Besties", "Travel Buddies", "Cheers to 30!"],
      faq: [{ q: "可以做成兩個人一人一個嗎？", a: "可以，同一款訂兩件，或各自改成不同名字後一起下單。" }, ...COMMON_ZH],
    },
    en: {
      title: "Gift ideas for your best friend",
      intro: ["The best friend gifts are fun and good-looking: the beach you went to, the bubble tea you love, a trip you took — plus both your names.", "Great for birthdays, graduations, a move abroad or just to say thanks."],
      tips: ["Tote: carried every day and seen the most", "Mugs: make a matching pair", "Birthday: see the birthday designs too"],
      wording: ["Besties Forever / Mia & Zoe", "Salty Besties", "Travel Buddies", "Cheers to 30!"],
      faq: [{ q: "Can we each get one?", a: "Yes — order two of the same design, or edit each with a different name and order together." }, ...COMMON_EN],
    },
  },
  office: {
    zh: {
      title: "送同事、主管、交換禮物送什麼？",
      intro: ["辦公室送禮的重點是實用、不尷尬、價格剛好。印上名字或團隊名稱的馬克杯，放在辦公桌上天天用；帆布袋則適合當作歡送、感謝或年終的團隊禮物。", "歡送離職同事、感謝主管、交換禮物或新人到職，都可以把名字和一句祝福放上去。"],
      tips: ["馬克杯：辦公桌必備，最不會踩雷", "帆布袋：通勤、午餐都用得到", "團隊禮物：一次訂多件單價更低"],
      wording: ["Best Boss Ever／Team Marketing", "Good Luck, Sarah!／We'll miss you", "Thank You for Everything／from the whole team", "Powered by Coffee"],
      faq: [{ q: "公司要一次訂很多件可以嗎？", a: "可以，數量越多單價越低；如果是 500 件以上的企業大量訂購，可以聯絡我們的企業採購服務。" }, ...COMMON_ZH],
    },
    en: {
      title: "Gifts for coworkers, bosses and gift swaps",
      intro: ["Office gifts should be useful, never awkward and well priced. A mug with a name or team name lives on the desk; a tote makes a great farewell, thank-you or end-of-year team gift.", "Add a name and a short message for farewells, a thank-you to your boss, a gift swap or a new starter."],
      tips: ["Mug: a desk essential", "Tote: for the commute and lunch", "Team gifts: bigger quantities, lower unit price"],
      wording: ["Best Boss Ever / Team Marketing", "Good Luck, Sarah! / We'll miss you", "Thank You for Everything / from the whole team", "Powered by Coffee"],
      faq: [{ q: "Can our company order a lot at once?", a: "Yes — the unit price drops with quantity. For 500+ pieces, contact our corporate ordering service." }, ...COMMON_EN],
    },
  },
  birthday: {
    zh: {
      title: "生日禮物送什麼好？",
      intro: ["生日禮物最怕送了就收起來。印上壽星名字、年紀和一句祝福的馬克杯或帆布袋，生日過完還會天天用，每次用都會想起這一天。", "大人的生日可以選典雅的香檳款，孩子或新生兒可以選粉彩、動物主題；整數生日（30、40、60 歲）記得把數字放上去。"],
      tips: ["馬克杯：最實用的生日禮物", "帆布袋：大面積印刷，拍照好看", "新生兒、滿月：毛毯、帆布袋都很適合"],
      wording: ["Happy Birthday／壽星名字", "Cheers to 40", "Make a Wish", "Hello, Little One／寶寶名字"],
      faq: [{ q: "生日快到了，來得及嗎？", a: "各商品頁有標示生產天數，加上運送時間就是大約的到貨時間；如果時間很趕，下單前可以先問線上客服。" }, ...COMMON_ZH],
    },
    en: {
      title: "Birthday gift ideas",
      intro: ["The worst birthday gift is one that gets put away. A mug or tote with their name, age and a wish gets used long after the day — and brings it back every time.", "Choose the elegant champagne designs for grown-ups and pastel or animal themes for kids and newborns; for milestone birthdays, add the number."],
      tips: ["Mug: the most useful birthday gift", "Tote: big print, great in photos", "Newborns: blankets and totes"],
      wording: ["Happy Birthday / name", "Cheers to 40", "Make a Wish", "Hello, Little One / baby's name"],
      faq: [{ q: "Their birthday is soon — will it arrive in time?", a: "Each product page shows production time; add delivery for a rough arrival date. If it's tight, ask our online assistant before ordering." }, ...COMMON_EN],
    },
  },
  pet: {
    zh: {
      title: "送毛孩家長什麼禮物好？",
      intro: ["對毛孩家長來說，寫著「Dog Mom」「Cat Mom」和毛孩名字的東西，就是最貼心的禮物。可以挑和自家毛孩品種相近的插畫款，再改上牠的名字。", "也可以在線上排版上傳毛孩照片，放進設計裡做成獨一無二的版本。"],
      tips: ["馬克杯：寫上毛孩名字，天天看到", "帆布袋：帶毛孩出門散步也能用", "抱枕、掛旗、地墊：居家擺設最可愛"],
      wording: ["Dog Mom／of Mochi", "Cat Mom／Luna & Momo", "Dog Dad／of Max & Bella", "Home is where my dog is"],
      faq: [{ q: "可以放我家毛孩的照片嗎？", a: "可以，打開線上排版後上傳照片，可以去背或換成插畫風格，再和文字一起排版。" }, ...COMMON_ZH],
    },
    en: {
      title: "Gifts for pet lovers",
      intro: ["For pet parents, anything that says 'Dog Mom' or 'Cat Mom' with their pet's name is the sweetest gift. Pick the illustration closest to their breed and add the name.", "You can also upload a photo of the pet in the online designer to make it truly one of a kind."],
      tips: ["Mug: their pet's name every morning", "Tote: for walks and outings", "Cushion, flag or doormat: the cutest home decor"],
      wording: ["Dog Mom / of Mochi", "Cat Mom / Luna & Momo", "Dog Dad / of Max & Bella", "Home is where my dog is"],
      faq: [{ q: "Can I add a photo of my pet?", a: "Yes — upload it in the online designer, remove the background or restyle it, then lay it out with your text." }, ...COMMON_EN],
    },
  },
  festive: {
    zh: {
      title: "聖誕節、新年送什麼禮物？",
      intro: ["節慶禮物要應景又能一直用：聖誕主題的馬克杯、掛旗和毛毯，新年的福氣地墊和帆布袋，寫上家族姓氏或祝福語，就是今年專屬的紀念。", "交換禮物、送客戶、送家人都適合；節慶前訂單較多，越早下單越安心。"],
      tips: ["馬克杯：交換禮物的熱門選擇", "掛旗、地墊：布置家門口最有節日氣氛", "毛毯：冬天實用又溫暖"],
      wording: ["Merry Christmas／THE MILLERS", "Merry & Bright／The Parkers", "Happy New Year／家族名稱＋年份"],
      faq: [{ q: "聖誕節前多久要下單？", a: "節慶前訂單量較大，建議提早三週以上下單，並留意各商品頁標示的生產天數。" }, ...COMMON_ZH],
    },
    en: {
      title: "Christmas and New Year gift ideas",
      intro: ["Holiday gifts should feel festive and still be used all year: Christmas mugs, flags and blankets, New Year doormats and totes — add your family name or a greeting to make this year's keepsake.", "Great for gift swaps, clients and family. Orders peak before the holidays, so earlier is safer."],
      tips: ["Mug: a gift-swap favourite", "Flag or doormat: instant holiday front door", "Blanket: warm and useful all winter"],
      wording: ["Merry Christmas / THE MILLERS", "Merry & Bright / The Parkers", "Happy New Year / family name + year"],
      faq: [{ q: "How early should I order for Christmas?", a: "Orders peak before the holidays — order three weeks or more ahead and check the production time on each product page." }, ...COMMON_EN],
    },
  },
  self: {
    zh: {
      title: "犒賞自己，送什麼最療癒？",
      intro: ["辛苦了一整週，也值得送自己一份小禮物。挑一個喜歡的角色，印上自己的名字或一句提醒自己的話，放在桌上、床邊或包包裡，每天看到都會心情變好。", "毛毯、抱枕適合窩在家放空；馬克杯、保溫杯陪你上班上課；收納包、帆布袋讓出門也帶著好心情。"],
      tips: ["毛毯、抱枕：週末耍廢最佳夥伴", "馬克杯、保溫杯：每天的咖啡時間更療癒", "收納包、帆布袋：出門也帶著喜歡的角色"],
      wording: ["Me Time／你的名字", "Stay Cozy／你的名字", "Just Breathe", "Good Things Take Time"],
      faq: [{ q: "角色圖案可以改嗎？", a: "角色圖案為原創設計，不開放修改；上面的名字和文字都可以在線上排版改成你的。" }, ...COMMON_ZH],
    },
    en: {
      title: "Treat yourself: cosy gifts for you",
      intro: ["After a long week you deserve a little something too. Pick a character you love, add your name or a line to remind yourself, and keep it on your desk, by the bed or in your bag.", "Blankets and cushions for slow days at home; mugs and tumblers for work and class; pouches and totes to take the good mood out with you."],
      tips: ["Blanket or cushion: weekend lounging", "Mug or tumbler: a cosier coffee break", "Pouch or tote: your favourite character on the go"],
      wording: ["Me Time / your name", "Stay Cozy / your name", "Just Breathe", "Good Things Take Time"],
      faq: [{ q: "Can I change the character artwork?", a: "The characters are original artwork and stay as they are; the names and words can be changed to yours in the online designer." }, ...COMMON_EN],
    },
  },
};
