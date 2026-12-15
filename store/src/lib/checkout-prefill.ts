/** 線上客服在對話中幫客戶整理好的收件資料（存在這個分頁的 sessionStorage，結帳頁自動帶入） */
export type CheckoutPrefill = Partial<Record<"name" | "phone" | "email" | "company" | "taxId" | "postcode" | "city" | "region" | "address" | "note" | "recipientIdNo" | "recipientType", string>>;
export const prefillKey = (market: string) => `checkout-prefill-${market}`;
