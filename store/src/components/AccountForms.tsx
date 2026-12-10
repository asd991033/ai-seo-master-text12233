"use client";
import Link from "@/components/Link";
import { useActionState } from "react";
import { useT } from "@/market/client";
import { forgotAction, resetAction, sendLinkAction } from "@/app/actions";

/** 忘記密碼：輸入 Email 寄重設連結 */
export function ForgotForm() {
  const t = useT();
  const [state, action, pending] = useActionState(forgotAction, undefined);
  return (
    <form action={action} className="mx-auto w-full max-w-md space-y-4 rounded-3xl border border-line bg-white p-8 md:p-12" data-testid="forgot-form">
      <h1 className="text-2xl font-bold">{t.auth.forgotTitle}</h1>
      <p className="text-sm leading-relaxed text-mute">{t.auth.forgotLead}</p>
      {state?.ok ? (
        <p className="rounded-xl bg-forest/10 px-4 py-3 text-sm leading-relaxed text-forest" role="status" data-testid="forgot-sent">{state.ok}</p>
      ) : (
        <>
          <label className="block"><span className="label">{t.auth.email}</span><input name="email" type="email" required autoComplete="email" className="input" /></label>
          {state?.error && <p className="text-sm text-danger" role="alert">{state.error}</p>}
          <button type="submit" disabled={pending} className="btn-primary w-full py-3">{t.auth.sendLink}</button>
        </>
      )}
      <p className="text-center text-sm"><Link href="/login" className="text-forest hover:underline">← {t.auth.login}</Link></p>
    </form>
  );
}

/** 重設密碼：輸入兩次新密碼 */
export function ResetForm({ token }: { token: string }) {
  const t = useT();
  const [state, action, pending] = useActionState(resetAction, undefined);
  return (
    <form action={action} className="mx-auto w-full max-w-md space-y-4 rounded-3xl border border-line bg-white p-8 md:p-12" data-testid="reset-form">
      <h1 className="text-2xl font-bold">{t.auth.forgotTitle}</h1>
      <input type="hidden" name="token" value={token} />
      <label className="block"><span className="label">{t.auth.newPassword}</span><input name="password" type="password" required minLength={8} autoComplete="new-password" className="input" /></label>
      <label className="block"><span className="label">{t.auth.confirmPassword}</span><input name="confirm" type="password" required minLength={8} autoComplete="new-password" className="input" /></label>
      {state?.error && <p className="text-sm text-danger" role="alert">{state.error}{state.error === t.auth.badToken && <> <Link href="/forgot" className="underline">{t.auth.forgotTitle}</Link></>}</p>}
      <button type="submit" disabled={pending} className="btn-primary w-full py-3">{t.auth.setPassword}</button>
    </form>
  );
}

/** 會員頁：之前沒登入下的訂單，寄確認信加入帳號 */
export function SendLinkForm({ count }: { count: number }) {
  const t = useT();
  const [state, action, pending] = useActionState(sendLinkAction, undefined);
  return (
    <form action={action} className="card mt-6 flex flex-wrap items-center justify-between gap-4 border-gold bg-gold/5 p-5" data-testid="link-orders">
      <p className="max-w-xl text-sm leading-relaxed">{state?.ok ?? state?.error ?? t.auth.linkFound(count)}</p>
      {!state?.ok && <button type="submit" disabled={pending} className="btn-primary px-6 py-3">{t.auth.linkCta}</button>}
    </form>
  );
}
