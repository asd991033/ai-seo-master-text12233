import type { Metadata } from "next";
import Link from "@/components/Link";
import { initMarket } from "@/market/server";
import { t } from "@/i18n";
import { peekToken } from "@/lib/account-tokens";
import { ResetForm } from "@/components/AccountForms";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  await initMarket();
  return { title: t.auth.forgotTitle, robots: { index: false, follow: false } };
}

export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  await initMarket();
  const token = String((await searchParams).token ?? "");
  const ok = !!(await peekToken(token, "reset"));
  return (
    <div className="container-x py-10 md:py-16">
      {ok ? <ResetForm token={token} /> : (
        <div className="mx-auto max-w-md space-y-4 rounded-3xl border border-line bg-white p-8 text-center md:p-12" data-testid="reset-bad">
          <h1 className="text-2xl font-bold">{t.auth.forgotTitle}</h1>
          <p className="text-sm text-mute">{t.auth.badToken}</p>
          <Link href="/forgot" className="btn-primary inline-flex px-6 py-3">{t.auth.sendLink}</Link>
        </div>
      )}
    </div>
  );
}
