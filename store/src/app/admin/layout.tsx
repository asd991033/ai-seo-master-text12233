import Link from "@/components/Link";
import { requireAdmin } from "@/lib/auth";
import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";

export const dynamic = "force-dynamic";
export const metadata = { title: "管理後台" };

const NAV = [
  ["/admin", "總覽"], ["/admin/orders", "訂單"], ["/admin/products", "產品"], ["/admin/import", "批量匯入"], ["/admin/reviews", "評價"], ["/admin/photos", "實拍照"], ["/admin/chats", "線上客服"], ["/admin/blog", "部落格"], ["/admin/pricing", "定價設定"], ["/admin/methods", "印刷方式"], ["/admin/shipping", "運費設定"], ["/admin/storage", "儲存空間"],
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  // 等待真人客服處理的對話數，顯示在選單上
  const [w] = await db.select({ n: sql<number>`count(*)` }).from(schema.chatSessions).where(eq(schema.chatSessions.needsHuman, true)).catch(() => [{ n: 0 }]);
  const waiting = Number(w?.n ?? 0);
  return (
    <div className="container-x py-8">
      <nav className="mb-8 flex flex-wrap gap-2 border-b border-line pb-4">
        {NAV.map(([href, label]) => (
          <Link key={href} href={href} className="chip">
            {label}
            {href === "/admin/chats" && waiting > 0 && <span className="ml-1.5 rounded-full bg-danger px-1.5 text-[11px] font-bold text-white">{waiting}</span>}
          </Link>
        ))}
      </nav>
      {children}
    </div>
  );
}
