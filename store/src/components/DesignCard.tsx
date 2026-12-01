import Link from "@/components/Link";
import { t } from "@/i18n";
import { fmtMoney } from "@/lib/format";
import { responsive } from "@/lib/img";
import type { DesignCard as Card } from "@/lib/design-products";

/** 設計款卡片：示意圖、設計名稱、風格、印製商品與起始價 */
export function DesignCard({ d, compact = false }: { d: Card; compact?: boolean }) {
  return (
    <Link href={`/designs/${d.slug}`} className="group flex flex-col rounded-[14px] border border-line bg-white p-2.5 transition hover:shadow-[0_10px_30px_-14px_rgba(0,0,0,.35)]" data-testid="design-card">
      <div className="relative aspect-square overflow-hidden rounded-[10px] bg-sand">
        {d.image && (
          // eslint-disable-next-line @next/next/no-img-element
          <img {...responsive(d.image, [256, 384, 640], 384)} sizes={compact ? "220px" : "(min-width: 1024px) 300px, 50vw"} alt={t.designs.alt(d.title, d.productName)} loading="lazy" decoding="async" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]" />
        )}
        {d.kind === "gift"
          ? <span className="absolute top-2 left-2 rounded-full bg-ink px-2 py-0.5 text-[10.5px] font-medium text-white">✎ {t.designs.editable}</span>
          : d.style && <span className="absolute top-2 left-2 rounded-full bg-white/90 px-2 py-0.5 text-[10.5px] font-medium backdrop-blur">{d.style}</span>}
      </div>
      <div className="flex flex-1 flex-col px-1.5 pt-3 pb-1">
        <h3 className="line-clamp-1 text-[13.5px] leading-[1.3] font-semibold tracking-normal">{d.title}</h3>
        <div className="mt-0.5 line-clamp-1 text-[11.5px] text-mute">{d.productName}</div>
        {d.fromPrice != null && <div className="mt-1.5 text-[13px] font-semibold">{fmtMoney(d.fromPrice)} {!d.character && <span className="font-normal text-mute">{t.designs.from}</span>}</div>}
      </div>
    </Link>
  );
}
