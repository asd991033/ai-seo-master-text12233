import type { Metadata } from "next";
import { initMarket } from "@/market/server";
import { t } from "@/i18n";
import { ForgotForm } from "@/components/AccountForms";

export async function generateMetadata(): Promise<Metadata> {
  await initMarket();
  return { title: t.auth.forgotTitle, robots: { index: false, follow: false } };
}

export default async function Page() {
  await initMarket();
  return <div className="container-x py-10 md:py-16"><ForgotForm /></div>;
}
