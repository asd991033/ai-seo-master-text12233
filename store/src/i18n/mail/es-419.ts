/** Textos en español latinoamericano (es-419, México y Chile) de los correos: recordatorio de pago, aviso de envío e instrucciones de pago. */

export const recover = {
  subject: [(b: string) => `Tu pedido en ${b} está pendiente de pago`, (b: string) => `Último recordatorio: tu diseño personalizado sigue guardado | ${b}`],
  hi: (n: string) => `Hola, ${n}:`,
  lead: ["Tu pedido se realizó, pero todavía no hemos recibido el pago. En cuanto pagues, revisaremos tu diseño y empezaremos la producción.", "Los artículos que diseñaste siguen esperándote: este es nuestro último recordatorio. Completa el pago y los fabricaremos exactamente como los aprobaste. Si ya no necesitas este pedido, ignora este correo y no volveremos a escribirte sobre él."],
  order: "Número de pedido", qty: "Cant.", shipping: "Envío", total: "Total", cta: "Completar el pago", help: "¿Problemas con el pago? Responde a este correo o escribe a nuestro", chat: "servicio de atención en línea", line: "LINE",
  stop: "Dejar de recibir recordatorios de este pedido", why: "Recibes este correo porque hiciste un pedido en nuestro sitio que todavía no se ha pagado.", free: "Gratis",
};

export const ship = {
  subject: (b: string, no: string) => `Tu pedido ya va en camino | ${b} ${no}`,
  hi: (n: string) => `Hola, ${n}:`,
  lead: "Tu pedido ya va en camino. Usa el número de rastreo de abajo para seguir tu paquete.",
  note: "El rastreo puede tardar 1–2 días en mostrar actualizaciones después de generar la guía.",
  order: "Número de pedido", carrier: "Empresa de envío", tracking: "Número de rastreo", qty: "Cant.", cta: "Rastrear tu paquete", view: "Ver pedido", help: "¿Tienes alguna pregunta? Solo responde a este correo.",
  why: "Recibes este correo porque tu pedido en nuestro sitio ya fue enviado.",
};

export const payinfo = {
  title: { atm: "Datos para la transferencia bancaria", cvs: "Código de pago en tienda de conveniencia", barcode: "Código de barras para pagar en tienda de conveniencia" },
  bank: "Código del banco", account: "Número de cuenta", code: "Código de pago", barcode: "Código de barras", amount: "Monto a pagar", expire: "Pagar antes de",
  note: { atm: "Transfiere el monto exacto a la cuenta indicada antes de la fecha límite. El pedido se marcará como pagado automáticamente cuando recibamos el pago.", cvs: "Muestra el código de pago en la caja de una tienda de conveniencia antes de la fecha límite y paga ahí. El pedido se marcará como pagado automáticamente.", barcode: "Paga con el código de barras en la caja de una tienda de conveniencia antes de la fecha límite. El pedido se marcará como pagado automáticamente." },
  subject: (b: string) => `Datos de pago de tu pedido en ${b}`, hi: (n: string) => `Hola, ${n}:`, lead: "Estos son los datos para completar el pago antes de la fecha límite:", order: "Número de pedido", view: "Ver pedido",
};
