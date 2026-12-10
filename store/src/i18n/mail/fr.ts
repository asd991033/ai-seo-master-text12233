/** Textes français (France) des e-mails : relance de paiement, avis d’expédition et informations de paiement. */

/** Miroir de COPY.en dans src/lib/recover-mail.ts */
export const recover = {
  subject: [(b: string) => `Votre commande ${b} est en attente de paiement`, (b: string) => `Dernier rappel : votre design personnalisé est toujours enregistré | ${b}`],
  hi: (n: string) => `Bonjour ${n},`,
  lead: ["Votre commande a bien été enregistrée, mais nous n’avons pas encore reçu votre paiement. Dès réception, nous vérifierons votre visuel et lancerons la fabrication.", "Les articles que vous avez personnalisés vous attendent toujours — ceci est notre dernier rappel. Finalisez votre paiement et nous les fabriquerons exactement comme vous les avez validés. Si vous n’avez plus besoin de cette commande, ignorez simplement cet e-mail : nous ne vous recontacterons plus à son sujet."],
  order: "Numéro de commande", qty: "Qté", shipping: "Livraison", total: "Total", cta: "Finaliser le paiement", help: "Un problème pour payer ? Répondez à cet e-mail ou écrivez à notre", chat: "service client en ligne", line: "LINE",
  stop: "Ne plus recevoir de rappels pour cette commande", why: "Vous recevez cet e-mail car vous avez passé sur notre site une commande qui n’a pas encore été payée.", free: "Offerte",
};

/** Miroir de COPY.en dans src/lib/ship-mail.ts */
export const ship = {
  subject: (b: string, no: string) => `Votre commande a été expédiée | ${b} ${no}`,
  hi: (n: string) => `Bonjour ${n},`,
  lead: "Votre commande est en route. Utilisez le numéro de suivi ci-dessous pour suivre votre colis.",
  note: "Les informations de suivi peuvent mettre 1 à 2 jours à apparaître après la création de l’étiquette.",
  order: "Numéro de commande", carrier: "Transporteur", tracking: "Numéro de suivi", qty: "Qté", cta: "Suivre votre colis", view: "Voir la commande", help: "Une question ? Répondez simplement à cet e-mail.",
  why: "Vous recevez cet e-mail car votre commande passée sur notre site a été expédiée.",
};

/** Miroir de PAYINFO_COPY.en dans src/lib/payinfo-mail.ts */
export const payinfo = {
  title: { atm: "Coordonnées pour le virement bancaire", cvs: "Code de paiement en magasin de proximité", barcode: "Code-barres de paiement en magasin de proximité" },
  bank: "Code banque", account: "Numéro de compte", code: "Code de paiement", barcode: "Code-barres", amount: "Montant dû", expire: "À régler avant le",
  note: { atm: "Virez le montant exact sur le compte ci-dessus avant la date limite. La commande passe automatiquement au statut payé dès réception du paiement.", cvs: "Saisissez le code de paiement sur la borne d’un magasin de proximité avant la date limite, puis réglez en caisse. La commande passe automatiquement au statut payé.", barcode: "Réglez en caisse d’un magasin de proximité avec le code-barres avant la date limite. La commande passe automatiquement au statut payé." },
  subject: (b: string) => `Informations de paiement pour votre commande ${b}`, hi: (n: string) => `Bonjour ${n},`, lead: "Voici les informations pour finaliser votre paiement avant la date limite :", order: "Numéro de commande", view: "Voir la commande",
};

/** 對應 src/lib/account-mail.ts 的 COPY.en */
export const account = {
  resetSubject: (b: string) => `Réinitialisez votre mot de passe ${b}`, hi: (n: string) => `Bonjour ${n},`,
  resetLead: "Nous avons reçu une demande de réinitialisation de votre mot de passe. Utilisez le bouton ci-dessous pour en choisir un nouveau.", resetCta: "Choisir un nouveau mot de passe",
  resetNote: "Le lien est valable 1 heure et ne peut être utilisé qu’une fois. Si vous n’êtes pas à l’origine de cette demande, ignorez cet e-mail : votre mot de passe ne changera pas.",
  linkSubject: (b: string) => `Confirmez votre e-mail pour ajouter vos commandes à votre compte ${b}`,
  linkLead: (n: number) => `Nous avons trouvé ${n === 1 ? "1 commande passée" : `${n} commandes passées`} avec cette adresse e-mail avant la création de votre compte. Confirmez qu’il s’agit bien de vous et ${n === 1 ? "elle sera ajoutée" : "elles seront ajoutées"} à votre compte.`,
  linkCta: "Confirmer et ajouter les commandes", linkNote: "Le lien est valable 7 jours. Si vous n’avez pas créé de compte sur notre site, ignorez cet e-mail.",
};
