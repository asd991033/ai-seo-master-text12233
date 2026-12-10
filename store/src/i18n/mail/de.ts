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

/** 對應 src/lib/account-mail.ts 的 COPY.en */
export const account = {
  resetSubject: (b: string) => `Passwort für ${b} zurücksetzen`, hi: (n: string) => `Hallo ${n},`,
  resetLead: "Wir haben eine Anfrage zum Zurücksetzen Ihres Passworts erhalten. Über die Schaltfläche unten können Sie ein neues festlegen.", resetCta: "Neues Passwort festlegen",
  resetNote: "Der Link ist 1 Stunde gültig und kann nur einmal verwendet werden. Wenn Sie das nicht angefordert haben, ignorieren Sie diese E-Mail – Ihr Passwort bleibt unverändert.",
  linkSubject: (b: string) => `E-Mail bestätigen und frühere Bestellungen Ihrem ${b}-Konto hinzufügen`,
  linkLead: (n: number) => `Wir haben ${n === 1 ? "1 Bestellung" : `${n} Bestellungen`} gefunden, die vor der Kontoerstellung mit dieser E-Mail-Adresse aufgegeben ${n === 1 ? "wurde" : "wurden"}. Bestätigen Sie, dass Sie es sind, dann ${n === 1 ? "wird sie" : "werden sie"} Ihrem Konto hinzugefügt.`,
  linkCta: "Bestätigen und Bestellungen hinzufügen", linkNote: "Der Link ist 7 Tage gültig. Wenn Sie kein Konto bei uns erstellt haben, ignorieren Sie diese E-Mail.",
};
