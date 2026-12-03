/** Danske tekster (Danmark) til e-mails: betalingspåmindelse, forsendelsesbesked og betalingsoplysninger. */

/** Spejler COPY.en i src/lib/recover-mail.ts */
export const recover = {
  subject: [(b: string) => `Din ordre hos ${b} afventer betaling`, (b: string) => `Sidste påmindelse: dit personlige design er stadig gemt | ${b}`],
  hi: (n: string) => `Hej ${n},`,
  lead: ["Din ordre er afgivet, men vi har endnu ikke modtaget din betaling. Så snart du har betalt, gennemgår vi dit motiv og starter produktionen.", "De varer, du har designet, venter stadig på dig – dette er vores sidste påmindelse. Gennemfør betalingen, så producerer vi dem præcis, som du godkendte dem. Hvis du ikke længere har brug for ordren, kan du blot ignorere denne e-mail; vi kontakter dig ikke igen om den."],
  order: "Ordrenummer", qty: "Antal", shipping: "Fragt", total: "I alt", cta: "Gennemfør betaling", help: "Har du problemer med at betale? Svar på denne e-mail eller skriv til vores", chat: "online kundeservice", line: "LINE",
  stop: "Stop påmindelser for denne ordre", why: "Du modtager denne e-mail, fordi du har afgivet en ordre på vores side, som endnu ikke er betalt.", free: "Gratis",
};

/** Spejler COPY.en i src/lib/ship-mail.ts */
export const ship = {
  subject: (b: string, no: string) => `Din ordre er afsendt | ${b} ${no}`,
  hi: (n: string) => `Hej ${n},`,
  lead: "Din ordre er på vej. Brug trackingnummeret nedenfor til at følge din pakke.",
  note: "Det kan tage 1–2 dage, før trackingoplysningerne vises, efter at fragtetiketten er oprettet.",
  order: "Ordrenummer", carrier: "Fragtfirma", tracking: "Trackingnummer", qty: "Antal", cta: "Følg din pakke", view: "Se ordren", help: "Har du spørgsmål? Svar blot på denne e-mail.",
  why: "Du modtager denne e-mail, fordi din ordre på vores side er blevet afsendt.",
};

/** Spejler PAYINFO_COPY.en i src/lib/payinfo-mail.ts */
export const payinfo = {
  title: { atm: "Oplysninger til bankoverførsel", cvs: "Betalingskode til betaling i butik", barcode: "Stregkode til betaling i butik" },
  bank: "Bankkode", account: "Kontonummer", code: "Betalingskode", barcode: "Stregkode", amount: "Beløb til betaling", expire: "Betal senest",
  note: { atm: "Overfør det nøjagtige beløb til kontoen ovenfor inden fristen. Ordren opdateres automatisk til betalt, når betalingen er modtaget.", cvs: "Indtast betalingskoden på en betalingsterminal i en kiosk eller nærbutik inden fristen, og betal ved kassen. Ordren opdateres automatisk til betalt.", barcode: "Betal med stregkoden ved kassen i en kiosk eller nærbutik inden fristen. Ordren opdateres automatisk til betalt." },
  subject: (b: string) => `Betalingsoplysninger til din ordre hos ${b}`, hi: (n: string) => `Hej ${n},`, lead: "Her er oplysningerne, så du kan gennemføre din betaling inden fristen:", order: "Ordrenummer", view: "Se ordren",
};
