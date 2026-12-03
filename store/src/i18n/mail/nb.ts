/** Norske tekster (bokmål) for e-post: betalingspåminnelse, forsendelsesvarsel og betalingsinformasjon. */

/** Speiler COPY.en i src/lib/recover-mail.ts */
export const recover = {
  subject: [(b: string) => `Bestillingen din hos ${b} venter på betaling`, (b: string) => `Siste påminnelse: designet ditt er fortsatt lagret | ${b}`],
  hi: (n: string) => `Hei ${n},`,
  lead: ["Bestillingen din er registrert, men vi har ikke mottatt betalingen ennå. Når du har betalt, kontrollerer vi designet ditt og starter produksjonen.", "Varene du har designet, venter fortsatt på deg — dette er vår siste påminnelse. Fullfør betalingen, så produserer vi dem nøyaktig slik du godkjente dem. Hvis du ikke lenger trenger denne bestillingen, kan du bare se bort fra denne e-posten, så kontakter vi deg ikke mer om den."],
  order: "Ordrenummer", qty: "Antall", shipping: "Frakt", total: "Totalt", cta: "Fullfør betalingen", help: "Problemer med å betale? Svar på denne e-posten eller send en melding til vår", chat: "kundeservice på nett", line: "LINE",
  stop: "Stopp påminnelser for denne bestillingen", why: "Du mottar denne e-posten fordi du har lagt inn en bestilling på nettsiden vår som ikke er betalt.", free: "Gratis",
};

/** Speiler COPY.en i src/lib/ship-mail.ts */
export const ship = {
  subject: (b: string, no: string) => `Bestillingen din er sendt | ${b} ${no}`,
  hi: (n: string) => `Hei ${n},`,
  lead: "Bestillingen din er på vei. Bruk sporingsnummeret nedenfor for å følge pakken din.",
  note: "Det kan ta 1–2 dager før sporingsinformasjonen vises etter at fraktetiketten er opprettet.",
  order: "Ordrenummer", carrier: "Transportør", tracking: "Sporingsnummer", qty: "Antall", cta: "Spor pakken din", view: "Vis bestillingen", help: "Spørsmål? Bare svar på denne e-posten.",
  why: "Du mottar denne e-posten fordi bestillingen din fra nettsiden vår er sendt.",
};

/** Speiler PAYINFO_COPY.en i src/lib/payinfo-mail.ts */
export const payinfo = {
  title: { atm: "Opplysninger for bankoverføring", cvs: "Betalingskode for nærbutikk", barcode: "Strekkode for betaling i nærbutikk" },
  bank: "Bankkode", account: "Kontonummer", code: "Betalingskode", barcode: "Strekkode", amount: "Beløp å betale", expire: "Betal innen",
  note: { atm: "Overfør nøyaktig beløp til kontoen ovenfor innen fristen. Bestillingen oppdateres automatisk til betalt når betalingen er mottatt.", cvs: "Skriv inn betalingskoden i automaten i en nærbutikk innen fristen og betal i kassen. Bestillingen oppdateres automatisk til betalt.", barcode: "Betal med strekkoden i kassen i en nærbutikk innen fristen. Bestillingen oppdateres automatisk til betalt." },
  subject: (b: string) => `Betalingsinformasjon for bestillingen din hos ${b}`, hi: (n: string) => `Hei ${n},`, lead: "Her er opplysningene du trenger for å fullføre betalingen innen fristen:", order: "Ordrenummer", view: "Vis bestillingen",
};
