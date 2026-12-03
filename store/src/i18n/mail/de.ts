/** German (Germany) copy for transactional emails; mirrors the `en` copies in src/lib/*-mail.ts. */

/** Unpaid-order reminder (mirrors COPY.en in src/lib/recover-mail.ts) */
export const recover = {
  subject: [(b: string) => `Deine Bestellung bei ${b} wartet auf die Zahlung`, (b: string) => `Letzte Erinnerung: Dein individuelles Design ist noch gespeichert | ${b}`],
  hi: (n: string) => `Hallo ${n},`,
  lead: ["deine Bestellung ist eingegangen, aber wir haben noch keine Zahlung erhalten. Sobald du bezahlt hast, prüfen wir deine Druckdaten und starten die Produktion.", "die Artikel, die du gestaltet hast, warten noch auf dich – das ist unsere letzte Erinnerung. Schließe die Zahlung ab, und wir produzieren alles genau so, wie du es freigegeben hast. Wenn du diese Bestellung nicht mehr brauchst, ignoriere diese E-Mail einfach; wir melden uns dazu nicht noch einmal."],
  order: "Bestellnummer", qty: "Menge", shipping: "Versand", total: "Gesamt", cta: "Jetzt bezahlen", help: "Probleme beim Bezahlen? Antworte einfach auf diese E-Mail oder schreib unserem", chat: "Online-Kundenservice", line: "LINE",
  stop: "Keine Erinnerungen mehr zu dieser Bestellung", why: "Du erhältst diese E-Mail, weil du in unserem Shop eine Bestellung aufgegeben hast, die noch nicht bezahlt ist.", free: "Kostenlos",
};

/** Shipping notification (mirrors COPY.en in src/lib/ship-mail.ts) */
export const ship = {
  subject: (b: string, no: string) => `Deine Bestellung wurde versandt | ${b} ${no}`,
  hi: (n: string) => `Hallo ${n},`,
  lead: "deine Bestellung ist unterwegs. Mit der Sendungsnummer unten kannst du dein Paket verfolgen.",
  note: "Nach Erstellung des Versandlabels kann es 1–2 Tage dauern, bis die Sendungsverfolgung aktualisiert wird.",
  order: "Bestellnummer", carrier: "Versanddienstleister", tracking: "Sendungsnummer", qty: "Menge", cta: "Paket verfolgen", view: "Bestellung ansehen", help: "Fragen? Antworte einfach auf diese E-Mail.",
  why: "Du erhältst diese E-Mail, weil deine Bestellung in unserem Shop versandt wurde.",
};

/** Payment instructions (mirrors PAYINFO_COPY.en in src/lib/payinfo-mail.ts) */
export const payinfo = {
  title: { atm: "Angaben zur Überweisung", cvs: "Zahlungscode für den Convenience Store", barcode: "Barcode zur Zahlung im Convenience Store" },
  bank: "Bankleitzahl", account: "Kontonummer", code: "Zahlungscode", barcode: "Barcode", amount: "Zu zahlender Betrag", expire: "Zahlbar bis",
  note: { atm: "Überweise bitte vor Ablauf der Frist genau den angegebenen Betrag auf das obige Konto. Sobald die Zahlung eingegangen ist, wird die Bestellung automatisch als bezahlt markiert.", cvs: "Gib den Zahlungscode vor Ablauf der Frist an einem Terminal im Convenience Store ein und bezahle an der Kasse. Die Bestellung wird danach automatisch als bezahlt markiert.", barcode: "Bezahle vor Ablauf der Frist mit dem Barcode an der Kasse eines Convenience Stores. Die Bestellung wird danach automatisch als bezahlt markiert." },
  subject: (b: string) => `Zahlungsinformationen zu deiner Bestellung bei ${b}`, hi: (n: string) => `Hallo ${n},`, lead: "hier sind die Angaben, mit denen du deine Zahlung vor Ablauf der Frist abschließen kannst:", order: "Bestellnummer", view: "Bestellung ansehen",
};
