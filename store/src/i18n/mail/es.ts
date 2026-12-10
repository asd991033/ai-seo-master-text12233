/** Textos en español (España) de los correos: recordatorio de pago, aviso de envío e instrucciones de pago. */

export const recover = {
  subject: [(b: string) => `Tu pedido en ${b} está pendiente de pago`, (b: string) => `Último recordatorio: tu diseño personalizado sigue guardado | ${b}`],
  hi: (n: string) => `Hola, ${n}:`,
  lead: ["Tu pedido se ha realizado, pero todavía no hemos recibido el pago. En cuanto pagues, revisaremos tu diseño y empezaremos la producción.", "Los artículos que diseñaste siguen esperándote: este es nuestro último recordatorio. Completa el pago y los fabricaremos exactamente como los aprobaste. Si ya no necesitas este pedido, ignora este correo y no volveremos a escribirte sobre él."],
  order: "Número de pedido", qty: "Cant.", shipping: "Envío", total: "Total", cta: "Completar el pago", help: "¿Problemas con el pago? Responde a este correo o escribe a nuestro", chat: "servicio de atención online", line: "LINE",
  stop: "Dejar de recibir recordatorios de este pedido", why: "Recibes este correo porque realizaste un pedido en nuestra web que aún no se ha pagado.", free: "Gratis",
};

export const ship = {
  subject: (b: string, no: string) => `Tu pedido ya está en camino | ${b} ${no}`,
  hi: (n: string) => `Hola, ${n}:`,
  lead: "Tu pedido ya está en camino. Usa el número de seguimiento de abajo para seguir tu paquete.",
  note: "El seguimiento puede tardar 1–2 días en mostrar actualizaciones después de crear la etiqueta.",
  order: "Número de pedido", carrier: "Transportista", tracking: "Número de seguimiento", qty: "Cant.", cta: "Seguir tu paquete", view: "Ver pedido", help: "¿Tienes alguna pregunta? Solo tienes que responder a este correo.",
  why: "Recibes este correo porque tu pedido en nuestra web se ha enviado.",
};

export const payinfo = {
  title: { atm: "Datos para la transferencia bancaria", cvs: "Código de pago en tienda de conveniencia", barcode: "Código de barras para pagar en tienda de conveniencia" },
  bank: "Código del banco", account: "Número de cuenta", code: "Código de pago", barcode: "Código de barras", amount: "Importe a pagar", expire: "Pagar antes de",
  note: { atm: "Transfiere el importe exacto a la cuenta indicada antes de la fecha límite. El pedido se marcará como pagado automáticamente cuando recibamos el pago.", cvs: "Introduce el código de pago en el terminal de una tienda de conveniencia antes de la fecha límite y paga en caja. El pedido se marcará como pagado automáticamente.", barcode: "Paga con el código de barras en la caja de una tienda de conveniencia antes de la fecha límite. El pedido se marcará como pagado automáticamente." },
  subject: (b: string) => `Datos de pago de tu pedido en ${b}`, hi: (n: string) => `Hola, ${n}:`, lead: "Estos son los datos para completar el pago antes de la fecha límite:", order: "Número de pedido", view: "Ver pedido",
};

/** 對應 src/lib/account-mail.ts 的 COPY.en */
export const account = {
  resetSubject: (b: string) => `Restablece tu contraseña de ${b}`, hi: (n: string) => `Hola, ${n}:`,
  resetLead: "Hemos recibido una solicitud para restablecer tu contraseña. Usa el botón de abajo para elegir una nueva.", resetCta: "Crear una nueva contraseña",
  resetNote: "El enlace es válido durante 1 hora y solo se puede usar una vez. Si no lo has solicitado tú, ignora este correo y tu contraseña no cambiará.",
  linkSubject: (b: string) => `Confirma tu correo para añadir tus pedidos anteriores a tu cuenta de ${b}`,
  linkLead: (n: number) => `Hemos encontrado ${n === 1 ? "1 pedido realizado" : `${n} pedidos realizados`} con este correo antes de que tuvieras cuenta. Confirma que eres tú y ${n === 1 ? "se añadirá" : "se añadirán"} a tu cuenta.`,
  linkCta: "Confirmar y añadir pedidos", linkNote: "El enlace es válido durante 7 días. Si no has creado una cuenta en nuestra web, ignora este correo.",
};
