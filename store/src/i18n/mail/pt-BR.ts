/** Brazilian Portuguese copy for transactional emails (mirrors the English copies in recover-mail, ship-mail and payinfo-mail). */

export const recover = {
  subject: [(b: string) => `Seu pedido na ${b} está aguardando pagamento`, (b: string) => `Último lembrete: seu design personalizado ainda está salvo | ${b}`],
  hi: (n: string) => `Olá, ${n},`,
  lead: ["Seu pedido foi realizado, mas ainda não recebemos o pagamento. Assim que você pagar, vamos revisar a sua arte e iniciar a produção.", "Os itens que você personalizou ainda estão esperando por você — este é o nosso último lembrete. Conclua o pagamento e vamos produzi-los exatamente como você aprovou. Se não precisar mais deste pedido, é só ignorar este e-mail e não entraremos mais em contato sobre ele."],
  order: "Número do pedido", qty: "Qtd.", shipping: "Frete", total: "Total", cta: "Concluir pagamento", help: "Problemas para pagar? Responda a este e-mail ou fale com o nosso", chat: "atendimento online", line: "LINE",
  stop: "Não quero mais lembretes deste pedido", why: "Você está recebendo este e-mail porque fez um pedido no nosso site que ainda não foi pago.", free: "Grátis",
};

export const ship = {
  subject: (b: string, no: string) => `Seu pedido foi enviado | ${b} ${no}`,
  hi: (n: string) => `Olá, ${n},`,
  lead: "Seu pedido está a caminho. Use o código de rastreio abaixo para acompanhar a sua encomenda.",
  note: "As atualizações de rastreio podem levar de 1 a 2 dias para aparecer depois que a etiqueta é criada.",
  order: "Número do pedido", carrier: "Transportadora", tracking: "Código de rastreio", qty: "Qtd.", cta: "Rastrear encomenda", view: "Ver pedido", help: "Alguma dúvida? É só responder a este e-mail.",
  why: "Você está recebendo este e-mail porque o seu pedido no nosso site foi enviado.",
};

export const payinfo = {
  title: { atm: "Dados para transferência bancária", cvs: "Código de pagamento em loja de conveniência", barcode: "Código de barras para loja de conveniência" },
  bank: "Código do banco", account: "Número da conta", code: "Código de pagamento", barcode: "Código de barras", amount: "Valor a pagar", expire: "Pagar até",
  note: { atm: "Transfira o valor exato para a conta acima até o prazo. O pedido é atualizado para pago automaticamente assim que o pagamento for recebido.", cvs: "Digite o código de pagamento no terminal de uma loja de conveniência até o prazo e pague no caixa. O pedido é atualizado para pago automaticamente.", barcode: "Pague com o código de barras no caixa de uma loja de conveniência até o prazo. O pedido é atualizado para pago automaticamente." },
  subject: (b: string) => `Dados de pagamento do seu pedido na ${b}`, hi: (n: string) => `Olá, ${n},`, lead: "Veja abaixo os dados para concluir o seu pagamento até o prazo:", order: "Número do pedido", view: "Ver pedido",
};

/** 對應 src/lib/account-mail.ts 的 COPY.en */
export const account = {
  resetSubject: (b: string) => `Redefina sua senha da ${b}`, hi: (n: string) => `Olá, ${n},`,
  resetLead: "Recebemos um pedido para redefinir sua senha. Use o botão abaixo para escolher uma nova.", resetCta: "Criar nova senha",
  resetNote: "O link vale por 1 hora e só pode ser usado uma vez. Se não foi você que pediu, ignore este e-mail e sua senha continuará a mesma.",
  linkSubject: (b: string) => `Confirme seu e-mail para adicionar pedidos anteriores à sua conta ${b}`,
  linkLead: (n: number) => `Encontramos ${n === 1 ? "1 pedido feito" : `${n} pedidos feitos`} com este e-mail antes de você ter uma conta. Confirme que é você e ${n === 1 ? "ele será adicionado" : "eles serão adicionados"} à sua conta.`,
  linkCta: "Confirmar e adicionar pedidos", linkNote: "O link vale por 7 dias. Se você não criou uma conta no nosso site, ignore este e-mail.",
};
