/** Nederlandse (Nederland) e-mailteksten: betalingsherinnering, verzendbevestiging en betaalgegevens. */

/** Spiegel van COPY.en in src/lib/recover-mail.ts */
export const recover = {
  subject: [(b: string) => `Je bestelling bij ${b} wacht op betaling`, (b: string) => `Laatste herinnering: je eigen ontwerp is nog opgeslagen | ${b}`],
  hi: (n: string) => `Hoi ${n},`,
  lead: ["Je bestelling is geplaatst, maar we hebben je betaling nog niet ontvangen. Zodra je betaalt, controleren we je ontwerp en starten we de productie.", "De producten die je hebt ontworpen liggen nog voor je klaar — dit is onze laatste herinnering. Rond je betaling af en we maken ze precies zoals je ze hebt goedgekeurd. Heb je deze bestelling niet meer nodig? Negeer deze e-mail dan gewoon; we nemen hierover geen contact meer met je op."],
  order: "Bestelnummer", qty: "Aantal", shipping: "Verzending", total: "Totaal", cta: "Betaling afronden", help: "Lukt het betalen niet? Beantwoord deze e-mail of stuur een bericht naar onze", chat: "online klantenservice", line: "LINE",
  stop: "Geen herinneringen meer voor deze bestelling", why: "Je ontvangt deze e-mail omdat je op onze site een bestelling hebt geplaatst die nog niet is betaald.", free: "Gratis",
};

/** Spiegel van COPY.en in src/lib/ship-mail.ts */
export const ship = {
  subject: (b: string, no: string) => `Je bestelling is verzonden | ${b} ${no}`,
  hi: (n: string) => `Hoi ${n},`,
  lead: "Je bestelling is onderweg. Met de track & trace-code hieronder volg je je pakket.",
  note: "Het kan 1–2 dagen duren voordat de track & trace-informatie zichtbaar is nadat het verzendlabel is aangemaakt.",
  order: "Bestelnummer", carrier: "Vervoerder", tracking: "Track & trace-code", qty: "Aantal", cta: "Volg je pakket", view: "Bestelling bekijken", help: "Vragen? Beantwoord gewoon deze e-mail.",
  why: "Je ontvangt deze e-mail omdat je bestelling op onze site is verzonden.",
};

/** Spiegel van PAYINFO_COPY.en in src/lib/payinfo-mail.ts */
export const payinfo = {
  title: { atm: "Gegevens voor bankoverschrijving", cvs: "Betaalcode voor betalen in de winkel", barcode: "Barcode voor betalen in de winkel" },
  bank: "Bankcode", account: "Rekeningnummer", code: "Betaalcode", barcode: "Barcode", amount: "Te betalen bedrag", expire: "Betalen vóór",
  note: { atm: "Maak het exacte bedrag vóór de deadline over naar de rekening hierboven. De bestelling wordt automatisch als betaald gemarkeerd zodra de betaling binnen is.", cvs: "Voer de betaalcode vóór de deadline in bij de betaalzuil van een gemakswinkel en reken af aan de kassa. De bestelling wordt automatisch als betaald gemarkeerd.", barcode: "Betaal vóór de deadline met de barcode aan de kassa van een gemakswinkel. De bestelling wordt automatisch als betaald gemarkeerd." },
  subject: (b: string) => `Betaalgegevens voor je bestelling bij ${b}`, hi: (n: string) => `Hoi ${n},`, lead: "Hier zijn de gegevens om je betaling vóór de deadline af te ronden:", order: "Bestelnummer", view: "Bestelling bekijken",
};
