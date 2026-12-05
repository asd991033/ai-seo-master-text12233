"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireAdmin } from "@/lib/auth";
import { savePhotos } from "@/lib/photo-upload";
import { queueIndexNow } from "@/lib/indexnow";

const MAX = 12;

/** 替商品上傳實拍成品照 */
export async function addRealPhotos(fd: FormData) {
  await requireAdmin();
  const id = Number(fd.get("id")) || 0;
  const [p] = await db.select({ sku: schema.products.sku, photos: schema.products.realPhotos }).from(schema.products).where(eq(schema.products.id, id));
  if (!p) return;
  const have = p.photos ?? [];
  const added = await savePhotos(fd.getAll("photos"), "real", Math.max(0, MAX - have.length));
  await db.update(schema.products).set({ realPhotos: [...have, ...added] }).where(eq(schema.products.id, id));
  revalidatePath("/admin/photos");
  queueIndexNow();
  redirect(`/admin/photos?sku=${encodeURIComponent(p.sku)}&added=${added.length}`);
}

export async function removeRealPhoto(fd: FormData) {
  await requireAdmin();
  const id = Number(fd.get("id")) || 0, url = String(fd.get("url") ?? "");
  const [p] = await db.select({ sku: schema.products.sku, photos: schema.products.realPhotos }).from(schema.products).where(eq(schema.products.id, id));
  if (!p) return;
  await db.update(schema.products).set({ realPhotos: (p.photos ?? []).filter((u) => u !== url) }).where(eq(schema.products.id, id));
  redirect(`/admin/photos?sku=${encodeURIComponent(p.sku)}`);
}
