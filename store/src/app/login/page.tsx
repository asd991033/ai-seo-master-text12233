import type { Metadata } from "next";
import { localize } from "@/config/markets";
import { initMarket } from "@/market/server";
import { redirect } from "next/navigation";
import { t } from "@/i18n";
import { getUser, safeNext } from "@/lib/auth";
import { enabledProviders } from "@/lib/oauth";
import { AuthForm } from "@/components/AuthForm";
import Link from "@/components/Link";
import { findHint } from "@/lib/find-hint";

export async function generateMetadata(): Promise<Metadata> {
  await initMarket();
  return { title: t.auth.login, robots: { index: false, follow: true } };
}

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const m = await initMarket();
  const { next, error } = await searchParams;
  if (await getUser()) redirect(safeNext(next, localize("/account", m)));
  const h = findHint(m.locale);
  return (
    <>
      <AuthForm mode="login" next={next ? safeNext(next) : undefined} providers={enabledProviders()} oauthError={error === "oauth"} />
      <p className="container-x -mt-6 mb-12 text-center text-sm text-mute" data-testid="find-hint">{h.q} <Link href="/orders/find" className="text-forest hover:underline">{h.link} →</Link></p>
    </>
  );
}
