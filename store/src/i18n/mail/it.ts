/** Testi italiani delle email (promemoria di pagamento, spedizione, dati di pagamento). */

export const recover = {
  subject: [(b: string) => `Il tuo ordine ${b} è in attesa di pagamento`, (b: string) => `Ultimo promemoria: la tua grafica personalizzata è ancora salvata | ${b}`],
  hi: (n: string) => `Ciao ${n},`,
  lead: ["Il tuo ordine è stato effettuato, ma non abbiamo ancora ricevuto il pagamento. Appena paghi, controlleremo la tua grafica e avvieremo la produzione.", "Gli articoli che hai personalizzato ti stanno ancora aspettando: questo è il nostro ultimo promemoria. Completa il pagamento e li produrremo esattamente come li hai approvati. Se non ti serve più questo ordine, ignora semplicemente questa email: non ti contatteremo più al riguardo."],
  order: "Numero d'ordine", qty: "Qtà", shipping: "Spedizione", total: "Totale", cta: "Completa il pagamento", help: "Problemi con il pagamento? Rispondi a questa email o scrivi alla nostra", chat: "assistenza online", line: "LINE",
  stop: "Interrompi i promemoria per questo ordine", why: "Ricevi questa email perché hai effettuato sul nostro sito un ordine che non è stato pagato.", free: "Gratuita",
};

export const ship = {
  subject: (b: string, no: string) => `Il tuo ordine è stato spedito | ${b} ${no}`,
  hi: (n: string) => `Ciao ${n},`,
  lead: "Il tuo ordine è in viaggio. Usa il numero di tracciamento qui sotto per seguire il tuo pacco.",
  note: "Gli aggiornamenti del tracciamento possono richiedere 1–2 giorni dopo la creazione dell'etichetta.",
  order: "Numero d'ordine", carrier: "Corriere", tracking: "Numero di tracciamento", qty: "Qtà", cta: "Traccia il tuo pacco", view: "Vedi l'ordine", help: "Domande? Rispondi semplicemente a questa email.",
  why: "Ricevi questa email perché il tuo ordine sul nostro sito è stato spedito.",
};

export const payinfo = {
  title: { atm: "Dati per il bonifico bancario", cvs: "Codice di pagamento per il negozio", barcode: "Codice a barre per il pagamento in negozio" },
  bank: "Codice banca", account: "Numero di conto", code: "Codice di pagamento", barcode: "Codice a barre", amount: "Importo dovuto", expire: "Paga entro",
  note: { atm: "Trasferisci l'importo esatto sul conto indicato sopra entro la scadenza. L'ordine risulterà pagato automaticamente all'arrivo del pagamento.", cvs: "Inserisci il codice di pagamento al terminale di un negozio convenzionato entro la scadenza e paga alla cassa. L'ordine risulterà pagato automaticamente.", barcode: "Paga con il codice a barre alla cassa di un negozio convenzionato entro la scadenza. L'ordine risulterà pagato automaticamente." },
  subject: (b: string) => `Dati di pagamento per il tuo ordine ${b}`, hi: (n: string) => `Ciao ${n},`, lead: "Ecco i dati per completare il pagamento entro la scadenza:", order: "Numero d'ordine", view: "Vedi l'ordine",
};
