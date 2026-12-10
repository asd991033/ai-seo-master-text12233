"use server";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { createSession, destroySession, getUser, hashPassword, safeNext, verifyPassword } from "@/lib/auth";
import { claimGuestOrders, consumeToken, createToken, guestOrderCount, recentlySent } from "@/lib/account-tokens";
import { accountMail } from "@/lib/account-mail";
import { mailEnabled, sendMail } from "@/lib/mail";
import { site } from "@/config/site";
import type { Market } from "@/config/markets";
import { dictFor } from "@/i18n";
import { initMarket } from "@/market/server";
import { localize } from "@/config/markets";

export type FormState = { error?: string; ok?: string } | undefined;

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

export async function loginAction(_: FormState, fd: FormData): Promise<FormState> {
  const m = await initMarket(), t = dictFor(m);
  const email = str(fd, "email").toLowerCase();
  const password = String(fd.get("password") ?? "");
  const [user] = await db.select().from(schema.users).where(eq(schema.users.email, email)).limit(1);
  if (user && user.passwordHash.startsWith("oauth$")) return { error: t.auth.useSocial };
  if (!user || !verifyPassword(password, user.passwordHash)) return { error: t.auth.badLogin };
  await createSession(user.id);
  redirect(safeNext(fd.get("next"), user.role === "admin" ? "/admin" : localize("/account", m)));
}

export async function registerAction(_: FormState, fd: FormData): Promise<FormState> {
  const m = await initMarket(), t = dictFor(m);
  const email = str(fd, "email").toLowerCase();
  const password = String(fd.get("password") ?? "");
  const name = str(fd, "name");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !name) return { error: t.auth.invalid };
  if (password.length < 8) return { error: t.auth.weakPassword };
  const [exists] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, email)).limit(1);
  if (exists) return { error: t.auth.emailTaken };
  const [user] = await db
    .insert(schema.users)
    .values({ email, passwordHash: hashPassword(password), name, phone: str(fd, "phone") || null, company: str(fd, "company") || null })
    .returning();
  await createSession(user.id);
  // 之前沒登入、用這個 Email 下過單：寄確認信，點了才把訂單加入帳號（避免有人用別人的 Email 註冊就看到別人的訂單）
  await sendLinkMail(user, m).catch((e) => console.error("[account] link mail failed", (e as Error).message));
  redirect(safeNext(fd.get("next"), localize("/account", m)));
}

export async function logoutAction() {
  const m = await initMarket();
  await destroySession();
  redirect(m.prefix || "/");
}

const origin = () => (process.env.SITE_URL ?? "").replace(/\/$/, "");
const isTestMail = (e: string) => /@example\.(com|org|net)$|\.local$|\.invalid$/i.test(e);

/** 寄「確認 Email、把之前的訂單加入帳號」的信。回傳之前的訂單筆數（0 就不寄） */
async function sendLinkMail(user: { id: number; email: string; name: string }, m: Market): Promise<number> {
  const n = await guestOrderCount(user.email);
  if (!n || !mailEnabled() || isTestMail(user.email) || (await recentlySent(user.id, "link"))) return n;
  const token = await createToken(user.id, "link");
  const mail = accountMail("link", { locale: m.locale, lang: m.lang, name: user.name, url: `${origin()}${localize("/account/link", m)}?token=${token}`, brand: site.brand, count: n });
  await sendMail({ to: user.email, subject: mail.subject, html: mail.html, text: mail.text });
  return n;
}

/** 忘記密碼：寄重設連結。不論 Email 有沒有註冊都回一樣的訊息（不透露誰是會員） */
export async function forgotAction(_: FormState, fd: FormData): Promise<FormState> {
  const m = await initMarket(), t = dictFor(m);
  const email = str(fd, "email").toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: t.auth.invalid };
  const [user] = await db.select().from(schema.users).where(eq(schema.users.email, email)).limit(1);
  if (user && mailEnabled() && !isTestMail(email) && !(await recentlySent(user.id, "reset"))) {
    try {
      const token = await createToken(user.id, "reset");
      const mail = accountMail("reset", { locale: m.locale, lang: m.lang, name: user.name, url: `${origin()}${localize("/reset", m)}?token=${token}`, brand: site.brand });
      await sendMail({ to: user.email, subject: mail.subject, html: mail.html, text: mail.text });
    } catch (e) { console.error("[account] reset mail failed", (e as Error).message); }
  }
  return { ok: t.auth.forgotSent };
}

/** 用重設連結設定新密碼：其他裝置的登入全部登出，順便把之前沒登入下的訂單加入帳號（能收信就代表 Email 是本人的） */
export async function resetAction(_: FormState, fd: FormData): Promise<FormState> {
  const m = await initMarket(), t = dictFor(m);
  const password = String(fd.get("password") ?? ""), confirm = String(fd.get("confirm") ?? "");
  if (password.length < 8) return { error: t.auth.weakPassword };
  if (password !== confirm) return { error: t.auth.mismatch };
  const userId = await consumeToken(str(fd, "token"), "reset");
  const [user] = userId ? await db.select().from(schema.users).where(eq(schema.users.id, userId)) : [];
  if (!user) return { error: t.auth.badToken };
  await db.update(schema.users).set({ passwordHash: hashPassword(password) }).where(eq(schema.users.id, user.id));
  await db.delete(schema.sessions).where(eq(schema.sessions.userId, user.id));
  const linked = await claimGuestOrders(user.id, user.email);
  await createSession(user.id);
  redirect(`${localize("/account", m)}?reset=1${linked ? `&linked=${linked}` : ""}`);
}

/** 會員頁：重寄「把之前的訂單加入帳號」的確認信 */
export async function sendLinkAction(_: FormState): Promise<FormState> {
  const m = await initMarket(), t = dictFor(m);
  const user = await getUser();
  if (!user) return { error: t.auth.badToken };
  try { await sendLinkMail(user, m); } catch (e) { console.error("[account] link mail failed", (e as Error).message); return { error: t.auth.invalid }; }
  return { ok: t.auth.linkSent };
}
