"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { sendMergedToSupplier, sendOrderToSupplier, syncOrderFromSupplier } from "@/lib/supplier";

/** 後台手動送單（自動送單失敗、或需要改郵遞區號／物流時使用） */
export async function sendToSupplier(fd: FormData) {
  await requireAdmin();
  const id = Number(fd.get("id")) || 0;
  if (id) await sendOrderToSupplier(id, { postcode: String(fd.get("postcode") ?? ""), logistics: String(fd.get("logistics") ?? ""), idNo: String(fd.get("idNo") ?? ""), manual: true });
  revalidatePath(`/admin/orders/${id}`);
}

/** 後台手動同步供應商的狀態與物流單號 */
export async function syncSupplier(fd: FormData) {
  await requireAdmin();
  const id = Number(fd.get("id")) || 0;
  if (id) await syncOrderFromSupplier(id, { manual: true });
  revalidatePath(`/admin/orders/${id}`);
}

/** 合併送單：同一位客人、同地址的幾張已付款訂單合成一張 HiCustom 訂單 */
export async function mergeToSupplier(fd: FormData) {
  await requireAdmin();
  const id = Number(fd.get("id")) || 0;
  const r = await sendMergedToSupplier(String(fd.get("orderNos") ?? "").split(","), { logistics: String(fd.get("logistics") ?? "") });
  revalidatePath(`/admin/orders/${id}`);
  redirect(`/admin/orders/${id}?merge=${encodeURIComponent(r.message)}`);
}
