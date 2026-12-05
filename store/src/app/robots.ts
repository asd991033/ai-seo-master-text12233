import { marketList } from "@/config/markets";
import type { MetadataRoute } from "next";
import { baseUrl } from "@/lib/seo";

// 注意：robots 是前綴比對，"/design" 會連 "/designs"（設計款專區）一起擋掉，所以要寫 "/design/"
const PRIVATE = ["/admin", "/api", "/cart", "/checkout", "/account", "/design/", "/orders", "/d/", "/login", "/register"];
/** AI 搜尋與問答引擎的爬蟲：明確允許，讓它們能讀取並引用商品與文章內容 */
const AI_BOTS = ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-SearchBot", "Claude-User", "PerplexityBot", "Perplexity-User", "Google-Extended", "Applebot-Extended", "Bingbot", "CCBot"];

const ALL_PRIVATE = [...PRIVATE, ...marketList.filter((m) => m.prefix).map((m) => m.prefix.slice(1)).flatMap((c) => PRIVATE.filter((x) => !/^\/(admin|api|d\/)/.test(x)).map((x) => `/${c}${x}`))];

/** 站內搜尋與排序的組合幾乎無限（頁面本身已 noindex），不讓爬蟲進去浪費爬取額度；?for=、?type=、單獨的 ?category= 仍可爬 */
const PARAMS = ["/*?q=", "/*&q=", "/*?sort=", "/*&sort="];

export default function robots(): MetadataRoute.Robots {
  const base = baseUrl();
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: [...ALL_PRIVATE, ...PARAMS] }, { userAgent: AI_BOTS, allow: ["/", "/llms.txt"], disallow: [...ALL_PRIVATE, ...PARAMS] }],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
