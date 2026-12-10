import type { NextConfig } from "next";

const config: NextConfig = {
  serverExternalPackages: ["@libsql/client", "exceljs", "sharp"],
  experimental: { serverActions: { bodySizeLimit: "8mb" } },
  // 商品圖縮圖（src/lib/img.ts）：只允許站內與供應商 HiCustom 的圖片，縮好的圖快取一天
  images: {
    remotePatterns: [{ protocol: "https", hostname: "**.hicustom.com" }],
    // 站內圖片；情境封面網址帶 ?v=內容雜湊（換圖後快取才會更新）
    localPatterns: [{ pathname: "/lifestyle/**" }, { pathname: "/eg/**", search: "" }, { pathname: "/brand/**", search: "" }, { pathname: "/showcase/**", search: "" }, { pathname: "/files/designs/**", search: "" }],
    imageSizes: [128, 256, 384],
    deviceSizes: [640, 828, 1080],
    minimumCacheTTL: 86400,
  },
  // 公開資料夾的圖片（情境圖、首頁圖）讓瀏覽器快取一天，之後在背景更新，不必每次重新確認
  // 常被猜到但不存在的網址：導到對應的頁面（含各國子目錄）
  async redirects() {
    const map: [string, string][] = [["faq", "guide#faq"], ["shipping", "guide"], ["contact", "about"], ["delivery", "guide"]];
    return map.flatMap(([from, to]) => [
      { source: `/${from}`, destination: `/${to}`, permanent: true },
      { source: `/:m(us|sg|my|au|ae|uk)/${from}`, destination: `/:m/${to}`, permanent: true },
    ]);
  },
  async headers() {
    const cache = [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }];
    return ["/lifestyle/:path*", "/eg/:path*", "/brand/:path*", "/showcase/:path*", "/samples/:path*", "/draco/:path*"].map((source) => ({ source, headers: cache }));
  },
};

export default config;
