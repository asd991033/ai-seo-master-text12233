"use client";
import { useState } from "react";
import { useCart, type CartItem } from "@/lib/cart";
import { useMarket } from "@/market/client";
import { localize } from "@/config/markets";

/** 未付款訂單：把商品與設計稿放回購物車，客人改好數量再重新結帳（不必重新排版） */
export function ReorderButton({ items, label, note }: { items: Omit<CartItem, "id">[]; label: string; note: string }) {
  const market = useMarket();
  const [busy, setBusy] = useState(false);
  const go = () => {
    setBusy(true);
    const cart = useCart.getState();
    for (const it of items) {
      // 已經在購物車裡的同一份設計就不重複放
      if (it.designId && cart.items.some((x) => x.designId === it.designId)) continue;
      cart.add(it);
    }
    window.location.href = localize("/cart", market);
  };
  return (
    <div className="card mb-8 flex flex-wrap items-center justify-between gap-4 p-5" data-testid="reorder">
      <p className="max-w-xl text-sm text-mute">{note}</p>
      <button type="button" onClick={go} disabled={busy} className="btn-outline px-6 py-3">{label}</button>
    </div>
  );
}
