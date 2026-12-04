import { desc, eq, isNotNull, like, or } from "drizzle-orm";
import { db, schema } from "@/db";
import { PhotoInput } from "@/components/PhotoInput";
import { addRealPhotos, removeRealPhoto } from "../photo-actions";

/** 實拍成品照：替商品上傳實際印好的照片，會顯示在商品頁「實拍成品」區塊 */
export default async function AdminPhotos({ searchParams }: { searchParams: Promise<{ sku?: string; q?: string; added?: string }> }) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const [product] = sp.sku ? await db.select().from(schema.products).where(eq(schema.products.sku, sp.sku)) : [];
  const found = q ? await db.select({ sku: schema.products.sku, name: schema.products.name }).from(schema.products).where(or(like(schema.products.sku, `%${q}%`), like(schema.products.name, `%${q}%`))).limit(20) : [];
  const withPhotos = await db.select({ sku: schema.products.sku, name: schema.products.name, photos: schema.products.realPhotos }).from(schema.products).where(isNotNull(schema.products.realPhotos)).orderBy(desc(schema.products.popularity));
  return (
    <>
      <h1 className="text-2xl font-bold">實拍成品照</h1>
      <p className="mt-1 text-sm text-mute">上傳實際印好的成品照片（自己拍或工廠提供），會顯示在商品頁的「實拍成品」區塊，各語言站都會看到。照片會自動縮小並轉正方向。每件商品最多 12 張。</p>
      <form className="mt-5 flex gap-2"><input name="q" defaultValue={q} placeholder="輸入 SKU 或品名搜尋" className="input max-w-sm" /><button className="btn-primary">搜尋</button></form>
      {found.length > 0 && <ul className="mt-3 space-y-1 text-sm">{found.map((f) => <li key={f.sku}><a className="hover:text-forest" href={`/admin/photos?sku=${encodeURIComponent(f.sku)}`}>{f.sku}　{f.name}</a></li>)}</ul>}
      {product && (
        <section className="card mt-6 p-5">
          <div className="font-bold">{product.sku}　{product.name}</div>
          {sp.added && <p className="mt-2 text-sm text-forest">已新增 {sp.added} 張</p>}
          <div className="mt-4 flex flex-wrap gap-3">
            {(product.realPhotos ?? []).map((u) => (
              <form key={u} action={removeRealPhoto} className="relative">
                <input type="hidden" name="id" value={product.id} /><input type="hidden" name="url" value={u} />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={u} alt="" className="h-28 w-28 rounded-xl border border-line object-cover" />
                <button className="absolute top-1 right-1 rounded-full bg-white/90 px-2 text-xs text-danger">刪除</button>
              </form>
            ))}
          </div>
          <form action={addRealPhotos} className="mt-5 space-y-3">
            <input type="hidden" name="id" value={product.id} />
            <PhotoInput name="photos" max={8} label="新增照片（一次最多 8 張）" />
            <button className="btn-primary">上傳</button>
          </form>
        </section>
      )}
      <h2 className="mt-10 text-lg font-bold">已有實拍照的商品（{withPhotos.filter((w) => w.photos?.length).length}）</h2>
      <ul className="mt-3 space-y-1 text-sm">{withPhotos.filter((w) => w.photos?.length).map((w) => <li key={w.sku}><a className="hover:text-forest" href={`/admin/photos?sku=${encodeURIComponent(w.sku)}`}>{w.sku}　{w.name}（{w.photos!.length} 張）</a></li>)}</ul>
    </>
  );
}
