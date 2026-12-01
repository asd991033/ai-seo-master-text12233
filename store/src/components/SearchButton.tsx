"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useHref, useT } from "@/market/client";
import { IconClose, IconSearch } from "./Icons";

/** 頁首的搜尋按鈕：點了打開搜尋框，送出後到商品列表顯示搜尋結果 */
export function SearchButton() {
  const t = useT(), href = useHref(), router = useRouter(), path = usePathname(), sp = useSearchParams();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => setOpen(false), [path, sp]);
  useEffect(() => {
    if (!open) return;
    setQ(sp.get("q") ?? "");
    const id = setTimeout(() => input.current?.focus(), 30);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", esc);
    return () => { clearTimeout(id); window.removeEventListener("keydown", esc); };
  }, [open, sp]);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const kw = q.trim();
    router.push(href(kw ? `/products?q=${encodeURIComponent(kw)}` : "/products"));
    setOpen(false);
  };
  return (
    <>
      <button type="button" className="p-2 hover:opacity-60" aria-label={t.nav.search} title={t.nav.search} aria-expanded={open} onClick={() => setOpen(true)} data-testid="search-open">
        <IconSearch className="h-5 w-5" />
      </button>
      {/* 頁首有毛玻璃效果，fixed 元素會被限制在頁首內，所以搜尋框掛到 body 底下 */}
      {open && createPortal(
        <div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-label={t.nav.search}>
          <div className="absolute inset-0 bg-ink/40" onClick={() => setOpen(false)} />
          <form onSubmit={submit} role="search" className="absolute inset-x-3 top-3 mx-auto flex max-w-2xl items-center gap-2 rounded-[14px] bg-white p-2 pl-4 shadow-2xl sm:top-6">
            <IconSearch className="h-5 w-5 shrink-0 text-mute" />
            <input ref={input} type="search" enterKeyHint="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.nav.search} aria-label={t.nav.search}
              className="h-11 min-w-0 flex-1 bg-transparent text-[16px] outline-none" data-testid="search-input" />
            <button type="submit" className="btn-primary shrink-0 px-4 py-2 text-sm">{t.nav.searchGo}</button>
            <button type="button" className="shrink-0 p-2" aria-label={t.common.close} onClick={() => setOpen(false)}><IconClose /></button>
          </form>
        </div>,
        document.body,
      )}
    </>
  );
}
