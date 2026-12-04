import type { Metadata } from "next";
import { JsonLd } from "@/components/JsonLd";
import { alts, baseUrl, organizationLd, websiteLd } from "@/lib/seo";
import { currentPath, initMarket } from "@/market/server";
import { MarketProvider } from "@/market/client";
import "./globals.css";
import localFont from "next/font/local";
import { site } from "@/config/site";
import { t } from "@/i18n";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { Analytics } from "@/components/Analytics";
import { MetaPixel } from "@/components/MetaPixel";
import { ChatWidget } from "@/components/ChatWidget";
import { marketReady } from "@/lib/market-ready";

/**
 * 英文字型 Inter 放在站內（不再向 Google Fonts 下載），中文用各裝置內建的黑體
 * （iPhone／Mac 蘋方、Windows 微軟正黑、Android 思源黑體），第一次進站少下載約 1 MB 的字型。
 */
const inter = localFont({
  src: [{ path: "./fonts/inter-latin.woff2", weight: "100 900", style: "normal" }, { path: "./fonts/inter-latin-ext.woff2", weight: "100 900", style: "normal" }],
  variable: "--font-inter", display: "swap", fallback: [],
});

export async function generateMetadata(): Promise<Metadata> {
  const m = await initMarket();
  return {
    title: { default: `${site.brand}｜${t.home.eyebrow}`, template: `%s｜${site.brand}` },
    description: t.home.lead,
    metadataBase: new URL(baseUrl()),
    alternates: alts(currentPath()),
    openGraph: { siteName: site.brand, locale: m.lang.replace("-", "_"), type: "website", images: ["/eg/hero-2.jpg"] },
    twitter: { card: "summary_large_image" },
    // 新語系站翻譯完成前先不讓搜尋引擎收錄
    robots: marketReady(m) ? { index: true, follow: true, googleBot: { "max-image-preview": "large", "max-snippet": -1 } } : { index: false, follow: true },
    // Google Search Console 的網站驗證碼
    ...(process.env.GOOGLE_SITE_VERIFICATION ? { verification: { google: process.env.GOOGLE_SITE_VERIFICATION } } : {}),
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const m = await initMarket();
  return (
    <html lang={m.lang} className={inter.variable}>
      <body className="flex min-h-screen flex-col">
        <MarketProvider code={m.code} lang={m.locale}>
          <Header />
          <main className="flex-1">{children}</main>
          <Footer />
          <ChatWidget />
        </MarketProvider>
        <Analytics />
        <MetaPixel />
        <JsonLd data={organizationLd()} />
        <JsonLd data={websiteLd()} />
      </body>
    </html>
  );
}
