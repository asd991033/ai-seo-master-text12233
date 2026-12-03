/** Polskie teksty e-maili: przypomnienie o płatności, powiadomienie o wysyłce i dane do płatności. */

/** Odpowiednik COPY.en w src/lib/recover-mail.ts */
export const recover = {
  subject: [(b: string) => `Twoje zamówienie w ${b} czeka na płatność`, (b: string) => `Ostatnie przypomnienie: Twój projekt jest nadal zapisany | ${b}`],
  hi: (n: string) => `Cześć ${n},`,
  lead: ["Twoje zamówienie zostało złożone, ale nie otrzymaliśmy jeszcze płatności. Gdy tylko zapłacisz, sprawdzimy Twój projekt i rozpoczniemy produkcję.", "Zaprojektowane przez Ciebie produkty wciąż na Ciebie czekają – to nasze ostatnie przypomnienie. Dokończ płatność, a wykonamy je dokładnie tak, jak je zatwierdziłeś. Jeśli nie potrzebujesz już tego zamówienia, po prostu zignoruj tę wiadomość – nie będziemy się już w tej sprawie kontaktować."],
  order: "Numer zamówienia", qty: "Ilość", shipping: "Dostawa", total: "Razem", cta: "Dokończ płatność", help: "Masz problem z płatnością? Odpowiedz na tego e-maila lub napisz do naszego", chat: "czatu obsługi klienta", line: "LINE",
  stop: "Nie wysyłaj więcej przypomnień o tym zamówieniu", why: "Otrzymujesz tę wiadomość, ponieważ złożyłeś w naszym sklepie zamówienie, które nie zostało jeszcze opłacone.", free: "Gratis",
};

/** Odpowiednik COPY.en w src/lib/ship-mail.ts */
export const ship = {
  subject: (b: string, no: string) => `Twoje zamówienie zostało wysłane | ${b} ${no}`,
  hi: (n: string) => `Cześć ${n},`,
  lead: "Twoje zamówienie jest w drodze. Użyj poniższego numeru przesyłki, aby śledzić paczkę.",
  note: "Informacje o przesyłce mogą pojawić się dopiero 1–2 dni po utworzeniu etykiety.",
  order: "Numer zamówienia", carrier: "Przewoźnik", tracking: "Numer przesyłki", qty: "Ilość", cta: "Śledź przesyłkę", view: "Zobacz zamówienie", help: "Masz pytania? Po prostu odpowiedz na tego e-maila.",
  why: "Otrzymujesz tę wiadomość, ponieważ Twoje zamówienie złożone w naszym sklepie zostało wysłane.",
};

/** Odpowiednik PAYINFO_COPY.en w src/lib/payinfo-mail.ts */
export const payinfo = {
  title: { atm: "Dane do przelewu bankowego", cvs: "Kod płatności w sklepie convenience", barcode: "Kod kreskowy do płatności w sklepie convenience" },
  bank: "Kod banku", account: "Numer konta", code: "Kod płatności", barcode: "Kod kreskowy", amount: "Kwota do zapłaty", expire: "Zapłać do",
  note: { atm: "Przelej dokładną kwotę na powyższe konto przed upływem terminu. Po zaksięgowaniu wpłaty status zamówienia automatycznie zmieni się na opłacone.", cvs: "Przed upływem terminu wprowadź kod płatności w terminalu sklepu convenience i zapłać przy kasie. Status zamówienia automatycznie zmieni się na opłacone.", barcode: "Przed upływem terminu zapłać przy kasie sklepu convenience, okazując kod kreskowy. Status zamówienia automatycznie zmieni się na opłacone." },
  subject: (b: string) => `Dane do płatności za zamówienie w ${b}`, hi: (n: string) => `Cześć ${n},`, lead: "Oto dane potrzebne do dokończenia płatności przed upływem terminu:", order: "Numer zamówienia", view: "Zobacz zamówienie",
};
