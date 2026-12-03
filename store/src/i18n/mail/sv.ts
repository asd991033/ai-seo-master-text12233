/** Svenska (Sverige) texter för e-post: betalningspåminnelse, leveransavisering och betalningsinformation. */

/** Motsvarar COPY.en i src/lib/recover-mail.ts */
export const recover = {
  subject: [(b: string) => `Din beställning hos ${b} väntar på betalning`, (b: string) => `Sista påminnelsen: din egen design finns fortfarande sparad | ${b}`],
  hi: (n: string) => `Hej ${n},`,
  lead: ["Din beställning är lagd, men vi har inte fått någon betalning än. När du har betalat granskar vi ditt motiv och påbörjar tillverkningen.", "Varorna du har designat väntar fortfarande på dig — det här är vår sista påminnelse. Slutför betalningen så tillverkar vi dem precis som du har godkänt dem. Om du inte längre behöver beställningen kan du bara ignorera det här mejlet, så kontaktar vi dig inte om den igen."],
  order: "Ordernummer", qty: "Antal", shipping: "Frakt", total: "Totalt", cta: "Slutför betalningen", help: "Problem med betalningen? Svara på det här mejlet eller skriv till vår", chat: "kundtjänst online", line: "LINE",
  stop: "Sluta skicka påminnelser för den här beställningen", why: "Du får det här mejlet eftersom du har lagt en beställning på vår webbplats som inte har betalats.", free: "Gratis",
};

/** Motsvarar COPY.en i src/lib/ship-mail.ts */
export const ship = {
  subject: (b: string, no: string) => `Din beställning har skickats | ${b} ${no}`,
  hi: (n: string) => `Hej ${n},`,
  lead: "Din beställning är på väg. Använd spårningsnumret nedan för att följa ditt paket.",
  note: "Det kan ta 1–2 dagar innan spårningsinformationen visas efter att fraktsedeln har skapats.",
  order: "Ordernummer", carrier: "Fraktbolag", tracking: "Spårningsnummer", qty: "Antal", cta: "Spåra ditt paket", view: "Visa beställningen", help: "Har du frågor? Svara bara på det här mejlet.",
  why: "Du får det här mejlet eftersom din beställning på vår webbplats har skickats.",
};

/** Motsvarar PAYINFO_COPY.en i src/lib/payinfo-mail.ts */
export const payinfo = {
  title: { atm: "Uppgifter för banköverföring", cvs: "Betalningskod för betalning i butik", barcode: "Streckkod för betalning i butik" },
  bank: "Bankkod", account: "Kontonummer", code: "Betalningskod", barcode: "Streckkod", amount: "Belopp att betala", expire: "Betala senast",
  note: { atm: "För över exakt belopp till kontot ovan före sista betalningsdag. Beställningen uppdateras automatiskt till betald när betalningen har kommit in.", cvs: "Ange betalningskoden i butikens betalterminal före sista betalningsdag och betala i kassan. Beställningen uppdateras automatiskt till betald.", barcode: "Betala med streckkoden i kassan i en butik före sista betalningsdag. Beställningen uppdateras automatiskt till betald." },
  subject: (b: string) => `Betalningsinformation för din beställning hos ${b}`, hi: (n: string) => `Hej ${n},`, lead: "Här är uppgifterna för att slutföra din betalning före sista betalningsdag:", order: "Ordernummer", view: "Visa beställningen",
};
