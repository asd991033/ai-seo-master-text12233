import type { Metadata } from "next";
import Link from "@/components/Link";
import { initMarket } from "@/market/server";
import { getUser } from "@/lib/auth";
import { tr } from "@/lib/tr";
import { FindOrders } from "@/components/FindOrders";
import { isPlaceholderEmail } from "@/lib/oauth";

const ZH = {
  title: "查詢訂單", lead: "輸入下單時填寫的 Email，我們會把這個信箱下過的所有訂單連結寄給你。點連結就能看訂單進度、付款與物流，不需要登入。",
  email: "下單時的 Email", send: "寄送訂單連結", sent: "已送出。如果這個 Email 有訂單，幾分鐘內會收到信（也請看一下垃圾郵件匣）。",
  invalid: "請輸入正確的 Email，或稍後再試。", help: "還是找不到？用右下角的線上客服告訴我們訂單大概的時間與商品，我們幫你查。", login: "會員登入",
};
const EN = {
  title: "Find my order", lead: "Enter the email address you used when ordering and we will email you links to all orders placed with it. Open a link to see progress, payment and tracking, no sign-in needed.",
  email: "Email used for the order", send: "Email me my order links", sent: "Sent. If there are orders for this email, you will receive a message within a few minutes (please also check your spam folder).",
  invalid: "Please enter a valid email address, or try again later.", help: "Still can't find it? Message us through the chat in the corner with roughly when you ordered and what, and we will look it up.", login: "Sign in",
};

async function copy() {
  const m = await initMarket();
  if (m.locale === "zh-TW") return ZH;
  return Object.fromEntries(Object.entries(EN).map(([k, v]) => [k, tr(v, m.locale)])) as typeof EN;
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await copy()).title, robots: { index: false } };
}

export default async function FindOrderPage() {
  const c = await copy();
  const user = await getUser();
  return (
    <div className="container-x max-w-2xl py-12">
      <h1 className="text-3xl font-bold">{c.title}</h1>
      <p className="mt-3 text-sm leading-relaxed text-mute">{c.lead}</p>
      <FindOrders copy={{ email: c.email, send: c.send, sent: c.sent, invalid: c.invalid }} defaultEmail={user && !isPlaceholderEmail(user.email) ? user.email : ""} />
      <p className="mt-8 text-sm text-mute">{c.help}</p>
      {!user && <p className="mt-3 text-sm"><Link href="/login" className="text-forest hover:underline">{c.login} →</Link></p>}
    </div>
  );
}
