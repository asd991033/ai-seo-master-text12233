"use client";
import { useEffect, useRef, useState } from "react";
import { LANGS, LANG_COOKIE } from "@/config/languages";
import { marketOf } from "@/config/markets";
import { useMarket } from "@/market/client";

const SHORT: Record<string, string> = { "zh-TW": "中文", "es-419": "ES", "pt-BR": "PT", "pt-PT": "PT", "de-CH": "DE" };

/** 頁首的語言選單：只換顯示語言，幣別與運費仍照目前的國家站 */
export function LanguageSwitcher() {
  const m = useMarket();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, [open]);
  const pick = (locale: string) => {
    const native = marketOf(m.code).locale;
    const secure = location.protocol === "https:" ? "; secure" : "";
    // 選回這個國家站本來的語言就清掉設定
    document.cookie = locale === native || (native === "de-CH" && locale === "de")
      ? `${LANG_COOKIE}=; path=/; max-age=0`
      : `${LANG_COOKIE}=${encodeURIComponent(locale)}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax${secure}`;
    location.reload();
  };
  const cur = m.locale === "de-CH" ? "de" : m.locale;
  return (
    <div ref={box} className="relative" data-testid="lang-switch">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-haspopup="listbox" aria-expanded={open} aria-label="Language / 語言" title="Language / 語言"
        className="flex items-center gap-1 rounded-[10px] px-2 py-1.5 text-xs font-medium whitespace-nowrap hover:bg-sand">
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></svg>
        <span>{SHORT[cur] ?? cur.slice(0, 2).toUpperCase()}</span>
      </button>
      {open && (
        <ul role="listbox" className="absolute right-0 top-full z-50 mt-2 max-h-[70vh] w-56 overflow-auto rounded-[14px] border border-line bg-white p-2 text-[13px] shadow-xl">
          {LANGS.map((l) => (
            <li key={l.locale}>
              <button type="button" role="option" aria-selected={l.locale === cur} lang={l.tag} onClick={() => pick(l.locale)}
                className={`w-full rounded-[10px] px-3 py-2 text-left hover:bg-sand ${l.locale === cur ? "font-semibold" : ""}`}>
                {l.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
