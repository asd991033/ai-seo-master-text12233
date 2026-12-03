import "server-only";
import { tr } from "@/lib/tr";
import type { Locale } from "@/config/markets";

/** 會員中心、登入頁的「找不到訂單？」提示（以訪客身分結帳的訂單不在會員帳號底下） */
export function findHint(locale: Locale) {
  if (locale === "zh-TW") return { q: "找不到訂單？", a: "以訪客身分結帳的訂單不會出現在會員帳號裡。輸入下單時的 Email，我們把訂單連結寄給你", link: "查詢訂單" };
  return { q: tr("Can't find your order?", locale), a: tr("Orders placed as a guest don't appear in your account. Enter the email you used and we will send you the order links", locale), link: tr("Find my order", locale) };
}
