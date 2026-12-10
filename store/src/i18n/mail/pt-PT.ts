/** European Portuguese (Portugal) copy for transactional emails (mirrors the English copies in recover-mail, ship-mail and payinfo-mail). */

export const recover = {
  subject: [(b: string) => `A sua encomenda na ${b} aguarda pagamento`, (b: string) => `Último lembrete: o seu design personalizado continua guardado | ${b}`],
  hi: (n: string) => `Olá, ${n},`,
  lead: ["A sua encomenda foi registada, mas ainda não recebemos o pagamento. Assim que o pagamento for efetuado, vamos rever o seu design e iniciar a produção.", "Os artigos que personalizou continuam à sua espera — este é o nosso último lembrete. Conclua o pagamento e vamos produzi-los exatamente como os aprovou. Se já não precisar desta encomenda, basta ignorar este e-mail e não enviaremos mais mensagens sobre ela."],
  order: "Número da encomenda", qty: "Qtd.", shipping: "Portes", total: "Total", cta: "Concluir pagamento", help: "Problemas com o pagamento? Responda a este e-mail ou fale com o nosso", chat: "apoio ao cliente online", line: "LINE",
  stop: "Não quero receber mais lembretes sobre esta encomenda", why: "Está a receber este e-mail porque fez uma encomenda no nosso site que ainda não foi paga.", free: "Grátis",
};

export const ship = {
  subject: (b: string, no: string) => `A sua encomenda foi enviada | ${b} ${no}`,
  hi: (n: string) => `Olá, ${n},`,
  lead: "A sua encomenda está a caminho. Utilize o número de seguimento abaixo para acompanhar o envio.",
  note: "As atualizações de seguimento podem demorar 1 a 2 dias a aparecer depois de a etiqueta ser criada.",
  order: "Número da encomenda", carrier: "Transportadora", tracking: "Número de seguimento", qty: "Qtd.", cta: "Seguir encomenda", view: "Ver encomenda", help: "Alguma dúvida? Basta responder a este e-mail.",
  why: "Está a receber este e-mail porque a sua encomenda no nosso site foi enviada.",
};

export const payinfo = {
  title: { atm: "Dados para transferência bancária", cvs: "Código de pagamento em loja de conveniência", barcode: "Código de barras para pagamento em loja de conveniência" },
  bank: "Código do banco", account: "Número de conta", code: "Código de pagamento", barcode: "Código de barras", amount: "Montante a pagar", expire: "Pagar até",
  note: { atm: "Transfira o montante exato para a conta acima dentro do prazo. A encomenda passa automaticamente a paga assim que o pagamento for recebido.", cvs: "Introduza o código de pagamento no terminal de uma loja de conveniência dentro do prazo e pague na caixa. A encomenda passa automaticamente a paga.", barcode: "Pague com o código de barras na caixa de uma loja de conveniência dentro do prazo. A encomenda passa automaticamente a paga." },
  subject: (b: string) => `Dados de pagamento da sua encomenda na ${b}`, hi: (n: string) => `Olá, ${n},`, lead: "Encontra abaixo os dados para concluir o pagamento dentro do prazo:", order: "Número da encomenda", view: "Ver encomenda",
};

/** 對應 src/lib/account-mail.ts 的 COPY.en */
export const account = {
  resetSubject: (b: string) => `Redefina a sua palavra-passe da ${b}`, hi: (n: string) => `Olá ${n},`,
  resetLead: "Recebemos um pedido para redefinir a sua palavra-passe. Utilize o botão abaixo para escolher uma nova.", resetCta: "Definir nova palavra-passe",
  resetNote: "A ligação é válida durante 1 hora e só pode ser utilizada uma vez. Se não fez este pedido, ignore este e-mail e a sua palavra-passe manter-se-á.",
  linkSubject: (b: string) => `Confirme o seu e-mail para adicionar encomendas anteriores à sua conta ${b}`,
  linkLead: (n: number) => `Encontrámos ${n === 1 ? "1 encomenda feita" : `${n} encomendas feitas`} com este e-mail antes de ter conta. Confirme que é o próprio e ${n === 1 ? "será adicionada" : "serão adicionadas"} à sua conta.`,
  linkCta: "Confirmar e adicionar encomendas", linkNote: "A ligação é válida durante 7 dias. Se não criou uma conta no nosso site, ignore este e-mail.",
};
