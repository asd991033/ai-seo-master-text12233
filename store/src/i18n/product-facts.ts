/**
 * 商品頁「重點資訊」與「這件商品的常見問題」：用商品資料（起訂量、級距價、製作天數、運費、送達天數）組成各語系的句子，
 * 讓搜尋引擎與 AI 摘要能直接引用具體數字（同時輸出成 FAQPage 結構化資料）。
 * 參數裡的金額、件數都已經格式化成字串；bulk 是 [件數, 單價]，沒有大量優惠時為 null。
 */
type Bulk = [qty: number, price: string] | null;
type F = {
  /** 寄到某國的說法（含介系詞），例如 to the United States、en France、nach Österreich、台灣 */
  to: (cc: string, name: string) => string;
  moq: string; price: string; lead: string; ship: string; delivery: string;
  pcs: (n: number) => string;
  wd: (d: string | number) => string;
  shipVal: (fee: string, free: string | null) => string;
  priceVal: (one: string, bulk: Bulk) => string;
  qMoq: (name: string) => string; aMoq: (moq: string) => string;
  qPrice: (name: string) => string; aPrice: (one: string, bulk: Bulk) => string;
  qTime: (name: string, to: string) => string; aTime: (lead: string | number, days: string, to: string) => string;
  qShip: (to: string) => string; aShip: (to: string, fee: string, free: string | null) => string;
  alt: (name: string, cat: string | null) => string;
};

const sep = (cat: string | null, s = " – ") => (cat ? `${s}${cat}` : "");
const EN_THE = new Set(["US", "GB", "AE", "PH"]);

const L: Record<string, F> = {
  "zh-TW": {
    to: (_c, n) => n, moq: "起訂量", price: "價格", lead: "製作時間", ship: "運費", delivery: "運送時間",
    pcs: (n) => `${n} 件`, wd: (d) => `約 ${d} 個工作天`,
    shipVal: (fee, free) => (free ? `${fee}，滿 ${free} 免運` : fee),
    priceVal: (one, b) => `每件 ${one} 起${b ? `；${b[0]} 件以上每件 ${b[1]}` : ""}`,
    qMoq: (n) => `${n}最少要訂幾件？`, aMoq: (moq) => `${moq}起訂。每件都可以印上你自己的照片、Logo 或文字，設計時就能即時看到效果圖。`,
    qPrice: (n) => `${n}多少錢？`, aPrice: (one, b) => `每件 ${one} 起${b ? `，${b[0]} 件以上每件 ${b[1]}` : ""}。含印刷與運費的確切總額，會在付款前的即時報價中顯示。`,
    qTime: (n, to) => `${n}多久可以寄到${to}？`, aTime: (lead, d, to) => `製作約 ${lead} 個工作天，出貨後寄到${to}約 ${d} 個工作天。`,
    qShip: (to) => `寄到${to}運費多少？`, aShip: (to, fee, free) => `寄到${to}每筆訂單運費 ${fee}${free ? `，滿 ${free} 免運` : ""}。`,
    alt: (n, c) => `${n}${sep(c, "｜")}｜可印上自己的照片、Logo 或文字`,
  },
  en: {
    to: (c, n) => `to ${EN_THE.has(c) ? "the " : ""}${n}`, moq: "Minimum order", price: "Price", lead: "Production", ship: "Shipping", delivery: "Delivery",
    pcs: (n) => (n === 1 ? "1 piece" : `${n} pieces`), wd: (d) => `about ${d} working days`,
    shipVal: (fee, free) => (free ? `${fee}, free over ${free}` : fee),
    priceVal: (one, b) => `from ${one} per piece${b ? `; ${b[1]} each for ${b[0]}+ pieces` : ""}`,
    qMoq: (n) => `What is the minimum order for the ${n}?`, aMoq: (moq) => `The minimum order is ${moq}. Every piece is printed with your own photo, logo or text, and you see a live preview while you design.`,
    qPrice: (n) => `How much does the ${n} cost?`, aPrice: (one, b) => `Prices start at ${one} per piece${b ? ` and drop to ${b[1]} each for ${b[0]}+ pieces` : ""}. The exact total, including printing and shipping, is shown in the live quote before you pay.`,
    qTime: (n, to) => `How long does delivery of the ${n} ${to} take?`, aTime: (lead, d, to) => `Production takes about ${lead} working days; delivery ${to} then takes about ${d} working days after dispatch.`,
    qShip: (to) => `How much is shipping ${to}?`, aShip: (to, fee, free) => `Shipping ${to} is ${fee} per order${free ? `, free on orders over ${free}` : ""}.`,
    alt: (n, c) => `${n}${sep(c)} – add your own photo, logo or text`,
  },
  fr: {
    to: (c, n) => ({ FR: "en France", LU: "au Luxembourg", MA: "au Maroc" } as Record<string, string>)[c] ?? `vers ${n}`,
    moq: "Commande minimum", price: "Prix", lead: "Fabrication", ship: "Livraison", delivery: "Délai de livraison",
    pcs: (n) => (n === 1 ? "1 pièce" : `${n} pièces`), wd: (d) => `environ ${d} jours ouvrés`,
    shipVal: (fee, free) => (free ? `${fee}, offerte dès ${free}` : fee),
    priceVal: (one, b) => `à partir de ${one} la pièce${b ? ` ; ${b[1]} la pièce dès ${b[0]} pièces` : ""}`,
    qMoq: (n) => `Quelle est la commande minimum pour « ${n} » ?`, aMoq: (moq) => `La commande minimum est de ${moq}. Chaque pièce est imprimée avec votre photo, votre logo ou votre texte, avec un aperçu en direct pendant la personnalisation.`,
    qPrice: (n) => `Combien coûte « ${n} » ?`, aPrice: (one, b) => `À partir de ${one} la pièce${b ? `, et ${b[1]} la pièce dès ${b[0]} pièces` : ""}. Le total exact, impression et livraison comprises, s'affiche dans le devis en direct avant le paiement.`,
    qTime: (n, to) => `Quel est le délai de livraison de « ${n} » ${to} ?`, aTime: (lead, d, to) => `La fabrication prend environ ${lead} jours ouvrés, puis la livraison ${to} environ ${d} jours ouvrés après l'expédition.`,
    qShip: (to) => `Combien coûte la livraison ${to} ?`, aShip: (to, fee, free) => `La livraison ${to} coûte ${fee} par commande${free ? `, offerte dès ${free} d'achat` : ""}.`,
    alt: (n, c) => `${n}${sep(c)} – à personnaliser avec votre photo, logo ou texte`,
  },
  es: {
    to: (_c, n) => `a ${n}`, moq: "Pedido mínimo", price: "Precio", lead: "Producción", ship: "Envío", delivery: "Plazo de entrega",
    pcs: (n) => (n === 1 ? "1 unidad" : `${n} unidades`), wd: (d) => `unos ${d} días laborables`,
    shipVal: (fee, free) => (free ? `${fee}, gratis desde ${free}` : fee),
    priceVal: (one, b) => `desde ${one} por unidad${b ? `; ${b[1]} por unidad a partir de ${b[0]} unidades` : ""}`,
    qMoq: (n) => `¿Cuál es el pedido mínimo de «${n}»?`, aMoq: (moq) => `El pedido mínimo es de ${moq}. Cada unidad se imprime con tu foto, logo o texto, y ves una vista previa en directo mientras diseñas.`,
    qPrice: (n) => `¿Cuánto cuesta «${n}»?`, aPrice: (one, b) => `Desde ${one} por unidad${b ? `, y ${b[1]} por unidad a partir de ${b[0]} unidades` : ""}. El total exacto, con impresión y envío, aparece en el presupuesto en directo antes de pagar.`,
    qTime: (n, to) => `¿Cuánto tarda en llegar «${n}» ${to}?`, aTime: (lead, d, to) => `La producción tarda unos ${lead} días laborables y, tras el envío, la entrega ${to} tarda unos ${d} días laborables.`,
    qShip: (to) => `¿Cuánto cuesta el envío ${to}?`, aShip: (to, fee, free) => `El envío ${to} cuesta ${fee} por pedido${free ? `, gratis en pedidos desde ${free}` : ""}.`,
    alt: (n, c) => `${n}${sep(c)} – personalízalo con tu foto, logo o texto`,
  },
  "es-419": {
    to: (_c, n) => `a ${n}`, moq: "Pedido mínimo", price: "Precio", lead: "Producción", ship: "Envío", delivery: "Tiempo de entrega",
    pcs: (n) => (n === 1 ? "1 unidad" : `${n} unidades`), wd: (d) => `unos ${d} días hábiles`,
    shipVal: (fee, free) => (free ? `${fee}, gratis desde ${free}` : fee),
    priceVal: (one, b) => `desde ${one} por unidad${b ? `; ${b[1]} por unidad a partir de ${b[0]} unidades` : ""}`,
    qMoq: (n) => `¿Cuál es el pedido mínimo de «${n}»?`, aMoq: (moq) => `El pedido mínimo es de ${moq}. Cada unidad se imprime con tu foto, logo o texto, y ves una vista previa en vivo mientras diseñas.`,
    qPrice: (n) => `¿Cuánto cuesta «${n}»?`, aPrice: (one, b) => `Desde ${one} por unidad${b ? `, y ${b[1]} por unidad a partir de ${b[0]} unidades` : ""}. El total exacto, con impresión y envío, aparece en la cotización en vivo antes de pagar.`,
    qTime: (n, to) => `¿Cuánto tarda en llegar «${n}» ${to}?`, aTime: (lead, d, to) => `La producción tarda unos ${lead} días hábiles y, después del envío, la entrega ${to} tarda unos ${d} días hábiles.`,
    qShip: (to) => `¿Cuánto cuesta el envío ${to}?`, aShip: (to, fee, free) => `El envío ${to} cuesta ${fee} por pedido${free ? `, gratis en pedidos desde ${free}` : ""}.`,
    alt: (n, c) => `${n}${sep(c)} – personalízalo con tu foto, logo o texto`,
  },
  it: {
    to: (_c, n) => `in ${n}`, moq: "Ordine minimo", price: "Prezzo", lead: "Produzione", ship: "Spedizione", delivery: "Tempi di consegna",
    pcs: (n) => (n === 1 ? "1 pezzo" : `${n} pezzi`), wd: (d) => `circa ${d} giorni lavorativi`,
    shipVal: (fee, free) => (free ? `${fee}, gratis da ${free}` : fee),
    priceVal: (one, b) => `da ${one} al pezzo${b ? `; ${b[1]} al pezzo da ${b[0]} pezzi` : ""}`,
    qMoq: (n) => `Qual è l'ordine minimo per «${n}»?`, aMoq: (moq) => `L'ordine minimo è di ${moq}. Ogni pezzo viene stampato con la tua foto, il tuo logo o il tuo testo, con anteprima dal vivo mentre lo personalizzi.`,
    qPrice: (n) => `Quanto costa «${n}»?`, aPrice: (one, b) => `Da ${one} al pezzo${b ? `, e ${b[1]} al pezzo da ${b[0]} pezzi` : ""}. Il totale esatto, stampa e spedizione incluse, compare nel preventivo in tempo reale prima del pagamento.`,
    qTime: (n, to) => `In quanto tempo arriva «${n}» ${to}?`, aTime: (lead, d, to) => `La produzione richiede circa ${lead} giorni lavorativi; dopo la spedizione, la consegna ${to} richiede circa ${d} giorni lavorativi.`,
    qShip: (to) => `Quanto costa la spedizione ${to}?`, aShip: (to, fee, free) => `La spedizione ${to} costa ${fee} per ordine${free ? `, gratuita per ordini da ${free}` : ""}.`,
    alt: (n, c) => `${n}${sep(c)} – personalizzabile con foto, logo o testo`,
  },
  de: {
    to: (c, n) => (c === "CH" ? "in die Schweiz" : `nach ${n}`), moq: "Mindestmenge", price: "Preis", lead: "Produktion", ship: "Versand", delivery: "Lieferzeit",
    pcs: (n) => `${n} Stück`, wd: (d) => `ca. ${d} Werktage`,
    shipVal: (fee, free) => (free ? `${fee}, versandkostenfrei ab ${free}` : fee),
    priceVal: (one, b) => `ab ${one} pro Stück${b ? `; ab ${b[0]} Stück ${b[1]} pro Stück` : ""}`,
    qMoq: (n) => `Wie hoch ist die Mindestbestellmenge für „${n}“?`, aMoq: (moq) => `Die Mindestbestellmenge beträgt ${moq}. Jedes Stück wird mit deinem Foto, Logo oder Text bedruckt, und beim Gestalten siehst du eine Live-Vorschau.`,
    qPrice: (n) => `Was kostet „${n}“?`, aPrice: (one, b) => `Ab ${one} pro Stück${b ? `, ab ${b[0]} Stück nur ${b[1]} pro Stück` : ""}. Den genauen Gesamtpreis inklusive Druck und Versand siehst du vor dem Bezahlen im Live-Angebot.`,
    qTime: (n, to) => `Wie lange dauert die Lieferung von „${n}“ ${to}?`, aTime: (lead, d, to) => `Die Produktion dauert ca. ${lead} Werktage, die Lieferung ${to} nach dem Versand ca. ${d} Werktage.`,
    qShip: (to) => `Was kostet der Versand ${to}?`, aShip: (to, fee, free) => `Der Versand ${to} kostet ${fee} pro Bestellung${free ? `, ab ${free} Bestellwert versandkostenfrei` : ""}.`,
    alt: (n, c) => `${n}${sep(c)} – mit eigenem Foto, Logo oder Text bedrucken`,
  },
  "pt-BR": {
    to: (c, n) => (c === "BR" ? "para o Brasil" : `para ${n}`), moq: "Pedido mínimo", price: "Preço", lead: "Produção", ship: "Frete", delivery: "Prazo de entrega",
    pcs: (n) => (n === 1 ? "1 unidade" : `${n} unidades`), wd: (d) => `cerca de ${d} dias úteis`,
    shipVal: (fee, free) => (free ? `${fee}, grátis acima de ${free}` : fee),
    priceVal: (one, b) => `a partir de ${one} por unidade${b ? `; ${b[1]} por unidade a partir de ${b[0]} unidades` : ""}`,
    qMoq: (n) => `Qual é o pedido mínimo de "${n}"?`, aMoq: (moq) => `O pedido mínimo é de ${moq}. Cada unidade é impressa com sua foto, logo ou texto, e você vê uma prévia ao vivo enquanto cria.`,
    qPrice: (n) => `Quanto custa "${n}"?`, aPrice: (one, b) => `A partir de ${one} por unidade${b ? `, e ${b[1]} por unidade a partir de ${b[0]} unidades` : ""}. O total exato, com impressão e frete, aparece no orçamento ao vivo antes do pagamento.`,
    qTime: (n, to) => `Quanto tempo "${n}" leva para chegar ${to}?`, aTime: (lead, d, to) => `A produção leva cerca de ${lead} dias úteis; depois do envio, a entrega ${to} leva cerca de ${d} dias úteis.`,
    qShip: (to) => `Quanto custa o frete ${to}?`, aShip: (to, fee, free) => `O frete ${to} custa ${fee} por pedido${free ? `, grátis em pedidos acima de ${free}` : ""}.`,
    alt: (n, c) => `${n}${sep(c)} – personalize com sua foto, logo ou texto`,
  },
  "pt-PT": {
    to: (_c, n) => `para ${n}`, moq: "Encomenda mínima", price: "Preço", lead: "Produção", ship: "Portes", delivery: "Prazo de entrega",
    pcs: (n) => (n === 1 ? "1 unidade" : `${n} unidades`), wd: (d) => `cerca de ${d} dias úteis`,
    shipVal: (fee, free) => (free ? `${fee}, grátis a partir de ${free}` : fee),
    priceVal: (one, b) => `desde ${one} por unidade${b ? `; ${b[1]} por unidade a partir de ${b[0]} unidades` : ""}`,
    qMoq: (n) => `Qual é a encomenda mínima de "${n}"?`, aMoq: (moq) => `A encomenda mínima é de ${moq}. Cada unidade é impressa com a sua fotografia, logótipo ou texto, e vê uma pré-visualização em direto enquanto personaliza.`,
    qPrice: (n) => `Quanto custa "${n}"?`, aPrice: (one, b) => `Desde ${one} por unidade${b ? `, e ${b[1]} por unidade a partir de ${b[0]} unidades` : ""}. O total exato, com impressão e portes, aparece no orçamento em direto antes do pagamento.`,
    qTime: (n, to) => `Quanto tempo demora "${n}" a chegar ${to}?`, aTime: (lead, d, to) => `A produção demora cerca de ${lead} dias úteis; após o envio, a entrega ${to} demora cerca de ${d} dias úteis.`,
    qShip: (to) => `Quanto custam os portes ${to}?`, aShip: (to, fee, free) => `Os portes ${to} custam ${fee} por encomenda${free ? `, grátis em encomendas a partir de ${free}` : ""}.`,
    alt: (n, c) => `${n}${sep(c)} – personalize com a sua fotografia, logótipo ou texto`,
  },
  ja: {
    to: (_c, n) => n, moq: "最小注文数", price: "価格", lead: "製作日数", ship: "送料", delivery: "お届け日数",
    pcs: (n) => `${n}個`, wd: (d) => `約${d}営業日`,
    shipVal: (fee, free) => (free ? `${fee}（${free}以上で送料無料）` : fee),
    priceVal: (one, b) => `1個あたり${one}から${b ? `（${b[0]}個以上は1個${b[1]}）` : ""}`,
    qMoq: (n) => `「${n}」は何個から注文できますか？`, aMoq: (moq) => `${moq}から注文できます。写真・ロゴ・名入れをひとつずつプリントでき、デザイン中に仕上がりをその場で確認できます。`,
    qPrice: (n) => `「${n}」の価格はいくらですか？`, aPrice: (one, b) => `1個あたり${one}から${b ? `、${b[0]}個以上なら1個${b[1]}` : ""}です。印刷代・送料を含む正確な合計は、お支払い前のリアルタイム見積もりで表示されます。`,
    qTime: (n, to) => `「${n}」は${to}まで何日で届きますか？`, aTime: (lead, d, to) => `製作に約${lead}営業日、発送後${to}までのお届けに約${d}営業日かかります。`,
    qShip: (to) => `${to}への送料はいくらですか？`, aShip: (to, fee, free) => `${to}への送料は1注文あたり${fee}${free ? `で、${free}以上のご注文は送料無料` : ""}です。`,
    alt: (n, c) => `${n}${sep(c, "｜")}｜写真・ロゴ・名入れでオリジナル作成`,
  },
  ko: {
    to: (_c, n) => n, moq: "최소 주문 수량", price: "가격", lead: "제작 기간", ship: "배송비", delivery: "배송 기간",
    pcs: (n) => `${n}개`, wd: (d) => `약 ${d}영업일`,
    shipVal: (fee, free) => (free ? `${fee} (${free} 이상 무료배송)` : fee),
    priceVal: (one, b) => `개당 ${one}부터${b ? ` (${b[0]}개 이상 개당 ${b[1]})` : ""}`,
    qMoq: (n) => `'${n}'은(는) 몇 개부터 주문할 수 있나요?`, aMoq: (moq) => `${moq}부터 주문할 수 있어요. 하나하나 원하는 사진, 로고, 문구를 인쇄할 수 있고 디자인하면서 미리보기를 바로 확인할 수 있어요.`,
    qPrice: (n) => `'${n}' 가격은 얼마인가요?`, aPrice: (one, b) => `가격은 개당 ${one}부터 시작해요.${b ? ` ${b[0]}개 이상 주문 시 개당 가격: ${b[1]}.` : ""} 인쇄비와 배송비를 포함한 정확한 총액은 결제 전 실시간 견적에서 확인할 수 있어요.`,
    qTime: (n, to) => `'${n}'은(는) ${to}까지 며칠 걸리나요?`, aTime: (lead, d, to) => `제작에 약 ${lead}영업일, 발송 후 ${to}까지 배송에 약 ${d}영업일이 걸려요.`,
    qShip: (to) => `${to} 배송비는 얼마인가요?`, aShip: (to, fee, free) => `${to} 배송비는 주문당 ${fee}${free ? `이고, ${free} 이상 주문 시 무료배송` : ""}이에요.`,
    alt: (n, c) => `${n}${sep(c, " | ")} | 사진·로고·문구로 나만의 디자인 제작`,
  },
  nl: {
    to: (_c, n) => `naar ${n}`, moq: "Minimale bestelling", price: "Prijs", lead: "Productie", ship: "Verzendkosten", delivery: "Levertijd",
    pcs: (n) => (n === 1 ? "1 stuk" : `${n} stuks`), wd: (d) => `ongeveer ${d} werkdagen`,
    shipVal: (fee, free) => (free ? `${fee}, gratis vanaf ${free}` : fee),
    priceVal: (one, b) => `vanaf ${one} per stuk${b ? `; ${b[1]} per stuk vanaf ${b[0]} stuks` : ""}`,
    qMoq: (n) => `Wat is de minimale bestelling voor '${n}'?`, aMoq: (moq) => `Je bestelt al vanaf ${moq}. Elk stuk wordt bedrukt met je eigen foto, logo of tekst, en tijdens het ontwerpen zie je een live voorbeeld.`,
    qPrice: (n) => `Wat kost '${n}'?`, aPrice: (one, b) => `Vanaf ${one} per stuk${b ? `, en ${b[1]} per stuk vanaf ${b[0]} stuks` : ""}. Het exacte totaal, inclusief bedrukking en verzending, zie je in de live offerte voordat je betaalt.`,
    qTime: (n, to) => `Wat is de levertijd van '${n}' ${to}?`, aTime: (lead, d, to) => `De productie duurt ongeveer ${lead} werkdagen; na verzending duurt de levering ${to} ongeveer ${d} werkdagen.`,
    qShip: (to) => `Wat kost verzending ${to}?`, aShip: (to, fee, free) => `Verzending ${to} kost ${fee} per bestelling${free ? `, gratis vanaf ${free}` : ""}.`,
    alt: (n, c) => `${n}${sep(c)} – bedruk met je eigen foto, logo of tekst`,
  },
  sv: {
    to: (_c, n) => `till ${n}`, moq: "Minsta beställning", price: "Pris", lead: "Tillverkning", ship: "Frakt", delivery: "Leveranstid",
    pcs: (n) => `${n} st`, wd: (d) => `cirka ${d} arbetsdagar`,
    shipVal: (fee, free) => (free ? `${fee}, fri frakt från ${free}` : fee),
    priceVal: (one, b) => `från ${one} per st${b ? `; ${b[1]} per st från ${b[0]} st` : ""}`,
    qMoq: (n) => `Vad är minsta beställning för "${n}"?`, aMoq: (moq) => `Minsta beställning är ${moq}. Varje exemplar trycks med ditt eget foto, logotyp eller text, och du ser en liveförhandsvisning medan du designar.`,
    qPrice: (n) => `Vad kostar "${n}"?`, aPrice: (one, b) => `Från ${one} per st${b ? `, och ${b[1]} per st från ${b[0]} st` : ""}. Det exakta totalbeloppet inklusive tryck och frakt visas i liveofferten innan du betalar.`,
    qTime: (n, to) => `Hur lång tid tar det att få "${n}" levererad ${to}?`, aTime: (lead, d, to) => `Tillverkningen tar cirka ${lead} arbetsdagar och leveransen ${to} cirka ${d} arbetsdagar efter avsändning.`,
    qShip: (to) => `Vad kostar frakten ${to}?`, aShip: (to, fee, free) => `Frakten ${to} kostar ${fee} per beställning${free ? `, fri frakt från ${free}` : ""}.`,
    alt: (n, c) => `${n}${sep(c)} – tryck med eget foto, logotyp eller text`,
  },
  da: {
    to: (_c, n) => `til ${n}`, moq: "Mindste bestilling", price: "Pris", lead: "Produktion", ship: "Fragt", delivery: "Leveringstid",
    pcs: (n) => `${n} stk.`, wd: (d) => `ca. ${d} hverdage`,
    shipVal: (fee, free) => (free ? `${fee}, gratis fra ${free}` : fee),
    priceVal: (one, b) => `fra ${one} pr. stk.${b ? `; ${b[1]} pr. stk. fra ${b[0]} stk.` : ""}`,
    qMoq: (n) => `Hvad er mindste bestilling for "${n}"?`, aMoq: (moq) => `Mindste bestilling er ${moq} Hvert eksemplar trykkes med dit eget foto, logo eller tekst, og du ser en live-forhåndsvisning, mens du designer.`,
    qPrice: (n) => `Hvad koster "${n}"?`, aPrice: (one, b) => `Fra ${one} pr. stk.${b ? `, og ${b[1]} pr. stk. fra ${b[0]} stk.` : ""} Den nøjagtige totalpris inkl. tryk og fragt vises i live-tilbuddet, før du betaler.`,
    qTime: (n, to) => `Hvor lang tid tager det at få "${n}" leveret ${to}?`, aTime: (lead, d, to) => `Produktionen tager ca. ${lead} hverdage, og leveringen ${to} tager ca. ${d} hverdage efter afsendelse.`,
    qShip: (to) => `Hvad koster fragt ${to}?`, aShip: (to, fee, free) => `Fragt ${to} koster ${fee} pr. ordre${free ? `, gratis fra ${free}` : ""}.`,
    alt: (n, c) => `${n}${sep(c)} – tryk med eget foto, logo eller tekst`,
  },
  nb: {
    to: (_c, n) => `til ${n}`, moq: "Minste bestilling", price: "Pris", lead: "Produksjon", ship: "Frakt", delivery: "Leveringstid",
    pcs: (n) => `${n} stk.`, wd: (d) => `ca. ${d} virkedager`,
    shipVal: (fee, free) => (free ? `${fee}, gratis fra ${free}` : fee),
    priceVal: (one, b) => `fra ${one} per stk.${b ? `; ${b[1]} per stk. fra ${b[0]} stk.` : ""}`,
    qMoq: (n) => `Hva er minste bestilling for «${n}»?`, aMoq: (moq) => `Minste bestilling er ${moq} Hvert eksemplar trykkes med ditt eget bilde, logo eller tekst, og du ser en live forhåndsvisning mens du designer.`,
    qPrice: (n) => `Hva koster «${n}»?`, aPrice: (one, b) => `Fra ${one} per stk.${b ? `, og ${b[1]} per stk. fra ${b[0]} stk.` : ""} Nøyaktig totalpris med trykk og frakt vises i live-tilbudet før du betaler.`,
    qTime: (n, to) => `Hvor lang tid tar det å få «${n}» levert ${to}?`, aTime: (lead, d, to) => `Produksjonen tar ca. ${lead} virkedager, og leveringen ${to} tar ca. ${d} virkedager etter forsendelse.`,
    qShip: (to) => `Hva koster frakt ${to}?`, aShip: (to, fee, free) => `Frakt ${to} koster ${fee} per bestilling${free ? `, gratis fra ${free}` : ""}.`,
    alt: (n, c) => `${n}${sep(c)} – trykk med eget bilde, logo eller tekst`,
  },
  pl: {
    to: (c, n) => (c === "PL" ? "do Polski" : `do: ${n}`), moq: "Minimalne zamówienie", price: "Cena", lead: "Produkcja", ship: "Wysyłka", delivery: "Czas dostawy",
    pcs: (n) => `${n} szt.`, wd: (d) => `ok. ${d} dni roboczych`,
    shipVal: (fee, free) => (free ? `${fee}, za darmo od ${free}` : fee),
    priceVal: (one, b) => `od ${one} za szt.${b ? `; ${b[1]} za szt. od ${b[0]} szt.` : ""}`,
    qMoq: (n) => `Jakie jest minimalne zamówienie na „${n}”?`, aMoq: (moq) => `Minimalne zamówienie to ${moq} Każdą sztukę drukujemy z Twoim zdjęciem, logo lub tekstem, a podczas projektowania widzisz podgląd na żywo.`,
    qPrice: (n) => `Ile kosztuje „${n}”?`, aPrice: (one, b) => `Od ${one} za szt.${b ? `, a od ${b[0]} szt. ${b[1]} za szt.` : ""} Dokładną kwotę z nadrukiem i wysyłką zobaczysz w wycenie na żywo przed płatnością.`,
    qTime: (n, to) => `Ile trwa dostawa „${n}” ${to}?`, aTime: (lead, d, to) => `Produkcja trwa ok. ${lead} dni roboczych, a dostawa ${to} ok. ${d} dni roboczych od nadania.`,
    qShip: (to) => `Ile kosztuje wysyłka ${to}?`, aShip: (to, fee, free) => `Wysyłka ${to} kosztuje ${fee} za zamówienie${free ? `, a od ${free} jest darmowa` : ""}.`,
    alt: (n, c) => `${n}${sep(c)} – z nadrukiem Twojego zdjęcia, logo lub tekstu`,
  },
  th: {
    to: (_c, n) => `ถึง${n}`, moq: "สั่งขั้นต่ำ", price: "ราคา", lead: "ระยะเวลาผลิต", ship: "ค่าจัดส่ง", delivery: "ระยะเวลาจัดส่ง",
    pcs: (n) => `${n} ชิ้น`, wd: (d) => `ประมาณ ${d} วันทำการ`,
    shipVal: (fee, free) => (free ? `${fee} (ส่งฟรีเมื่อซื้อครบ ${free})` : fee),
    priceVal: (one, b) => `เริ่มต้น ${one} ต่อชิ้น${b ? ` (ตั้งแต่ ${b[0]} ชิ้น ชิ้นละ ${b[1]})` : ""}`,
    qMoq: (n) => `${n} สั่งขั้นต่ำกี่ชิ้น?`, aMoq: (moq) => `สั่งขั้นต่ำ ${moq} ทุกชิ้นพิมพ์รูป โลโก้ หรือข้อความของคุณเองได้ และดูตัวอย่างแบบเรียลไทม์ระหว่างออกแบบ`,
    qPrice: (n) => `${n} ราคาเท่าไร?`, aPrice: (one, b) => `เริ่มต้น ${one} ต่อชิ้น${b ? ` และตั้งแต่ ${b[0]} ชิ้นขึ้นไปชิ้นละ ${b[1]}` : ""} ยอดรวมที่แน่นอนรวมค่าพิมพ์และค่าจัดส่งจะแสดงในใบเสนอราคาแบบเรียลไทม์ก่อนชำระเงิน`,
    qTime: (n, to) => `${n} ใช้เวลาจัดส่ง${to}กี่วัน?`, aTime: (lead, d, to) => `ผลิตประมาณ ${lead} วันทำการ และหลังส่งออกจะจัดส่ง${to}ภายในประมาณ ${d} วันทำการ`,
    qShip: (to) => `ค่าจัดส่ง${to}เท่าไร?`, aShip: (to, fee, free) => `ค่าจัดส่ง${to} ${fee} ต่อคำสั่งซื้อ${free ? ` ส่งฟรีเมื่อซื้อครบ ${free}` : ""}`,
    alt: (n, c) => `${n}${sep(c)} – พิมพ์รูป โลโก้ หรือข้อความของคุณเอง`,
  },
  id: {
    to: (_c, n) => `ke ${n}`, moq: "Minimal pemesanan", price: "Harga", lead: "Produksi", ship: "Ongkir", delivery: "Waktu pengiriman",
    pcs: (n) => `${n} pcs`, wd: (d) => `sekitar ${d} hari kerja`,
    shipVal: (fee, free) => (free ? `${fee}, gratis untuk belanja di atas ${free}` : fee),
    priceVal: (one, b) => `mulai ${one} per pcs${b ? `; ${b[1]} per pcs mulai ${b[0]} pcs` : ""}`,
    qMoq: (n) => `Berapa minimal pemesanan ${n}?`, aMoq: (moq) => `Minimal pemesanan ${moq}. Setiap pcs bisa dicetak dengan foto, logo, atau teks milikmu, dan kamu bisa melihat pratinjau langsung saat mendesain.`,
    qPrice: (n) => `Berapa harga ${n}?`, aPrice: (one, b) => `Mulai ${one} per pcs${b ? `, dan ${b[1]} per pcs mulai ${b[0]} pcs` : ""}. Total pastinya, termasuk biaya cetak dan ongkir, tampil di penawaran langsung sebelum kamu membayar.`,
    qTime: (n, to) => `Berapa lama ${n} sampai ${to}?`, aTime: (lead, d, to) => `Produksi sekitar ${lead} hari kerja, lalu pengiriman ${to} sekitar ${d} hari kerja setelah dikirim.`,
    qShip: (to) => `Berapa ongkir ${to}?`, aShip: (to, fee, free) => `Ongkir ${to} ${fee} per pesanan${free ? `, gratis untuk belanja di atas ${free}` : ""}.`,
    alt: (n, c) => `${n}${sep(c)} – cetak dengan foto, logo, atau teks milikmu`,
  },
  vi: {
    to: (_c, n) => `đến ${n}`, moq: "Đặt tối thiểu", price: "Giá", lead: "Thời gian sản xuất", ship: "Phí vận chuyển", delivery: "Thời gian giao hàng",
    pcs: (n) => `${n} cái`, wd: (d) => `khoảng ${d} ngày làm việc`,
    shipVal: (fee, free) => (free ? `${fee}, miễn phí cho đơn từ ${free}` : fee),
    priceVal: (one, b) => `từ ${one} mỗi cái${b ? `; ${b[1]} mỗi cái khi đặt từ ${b[0]} cái` : ""}`,
    qMoq: (n) => `${n} đặt tối thiểu bao nhiêu cái?`, aMoq: (moq) => `Bạn có thể đặt từ ${moq}. Mỗi sản phẩm được in ảnh, logo hoặc chữ của riêng bạn, và bạn xem trước trực tiếp khi thiết kế.`,
    qPrice: (n) => `${n} giá bao nhiêu?`, aPrice: (one, b) => `Từ ${one} mỗi cái${b ? `, và ${b[1]} mỗi cái khi đặt từ ${b[0]} cái` : ""}. Tổng tiền chính xác, gồm phí in và phí vận chuyển, hiển thị trong báo giá trực tiếp trước khi thanh toán.`,
    qTime: (n, to) => `${n} mất bao lâu để giao ${to}?`, aTime: (lead, d, to) => `Sản xuất khoảng ${lead} ngày làm việc, sau khi gửi hàng sẽ giao ${to} trong khoảng ${d} ngày làm việc.`,
    qShip: (to) => `Phí vận chuyển ${to} là bao nhiêu?`, aShip: (to, fee, free) => `Phí vận chuyển ${to} là ${fee} mỗi đơn${free ? `, miễn phí cho đơn từ ${free}` : ""}.`,
    alt: (n, c) => `${n}${sep(c)} – in ảnh, logo hoặc chữ của riêng bạn`,
  },
};

export type FactsInput = {
  locale: string; country: string; countryName: string;
  name: string; category: string | null; moq: number; leadDays: number;
  /** 依起訂量排序的級距：[件數, 已格式化的單價, 數值單價] */
  tiers: [number, string, number][];
  /** 已格式化的運費與免運門檻；運費未設定（小於 0）時為 null */
  fee: string | null; free: string | null; days: string;
};

/** 回傳商品重點（標籤＋值）、這件商品的問答，以及圖片替代文字 */
export function productFacts(i: FactsInput) {
  const f = L[i.locale === "de-CH" ? "de" : i.locale] ?? L.en;
  const fix = (s: string) => (i.locale === "de-CH" ? s.replace(/ß/g, "ss") : s);
  const to = f.to(i.country, i.countryName);
  const first = i.tiers[0], last = i.tiers[i.tiers.length - 1];
  const bulk: Bulk = first && last && last[0] > first[0] && last[2] < first[2] ? [last[0], last[1]] : null;
  const moq = f.pcs(i.moq);
  const facts: [string, string][] = [
    [f.moq, moq],
    ...(first ? [[f.price, f.priceVal(first[1], bulk)] as [string, string]] : []),
    [f.lead, f.wd(i.leadDays)],
    ...(i.fee ? [[f.ship, f.shipVal(i.fee, i.free)] as [string, string], [f.delivery, f.wd(i.days)] as [string, string]] : []),
  ];
  const faq = [
    { q: f.qMoq(i.name), a: f.aMoq(moq) },
    ...(first ? [{ q: f.qPrice(i.name), a: f.aPrice(first[1], bulk) }] : []),
    { q: f.qTime(i.name, to), a: f.aTime(i.leadDays, i.days, to) },
    ...(i.fee ? [{ q: f.qShip(to), a: f.aShip(to, i.fee, i.free) }] : []),
  ];
  return {
    facts: facts.map(([k, v]) => [fix(k), fix(v)] as [string, string]),
    faq: faq.map((x) => ({ q: fix(x.q), a: fix(x.a) })),
    alt: fix(f.alt(i.name, i.category)),
  };
}
