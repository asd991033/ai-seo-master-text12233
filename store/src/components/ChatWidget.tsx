"use client";
import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import Link from "@/components/Link";
import { useMarket, useT } from "@/market/client";
import { imgUrl } from "@/lib/img";
import { prefillKey } from "@/lib/checkout-prefill";
import { saveDraft, type Draft } from "@/lib/cart";
import { bulkUrl } from "@/config/markets";

type Card = { sku: string; name: string; price: string | null; url: string; image: string | null };
type Action = { label: string; url: string; kind?: "pay" | "order" | "design" | "external" };
/** 背景排版：running 進行中、done 完成（有示意圖與設計編號）、failed 失敗 */
type Layout = { reason?: string; state: "running" | "done" | "failed"; url: string; sku: string; name: string; color?: string; size?: string; designId?: string; previewUrl?: string; previews?: string[]; faces?: string[]; draft?: Draft | null };
type Choice = { label: string; text: string };
type Msg = { role: "user" | "assistant" | "staff"; sid?: number; text: string; photo?: string; choices?: Choice[]; products?: Card[]; images?: string[]; actions?: Action[]; layout?: Layout; error?: boolean };
/** mode：ai 由 AI 回覆；human 已轉真人客服（AI 暫停）。lastStaff：已收到的真人客服訊息編號 */
type Saved = { sessionId: string; messages: Msg[]; mode?: "ai" | "human"; waiting?: boolean; lastStaff?: number; unread?: number };

const PHOTO_TAG = /\n?\[photo: (\/files\/uploads\/[A-Za-z0-9_-]+\.(?:png|jpe?g|webp))\]/;
const DESIGN_TAG = /\n?\[design: ([\w-]{6,40})\]/;
/** 客戶打字回覆時，附上畫面上最新、還沒按確認的排版（客人常直接打「OK／可以」而不按按鈕） */
const PREVIEW_TAG = /\n?\[preview: ([\w-]{6,40})\]/;
/** 背景排版最多等多久 */
const LAYOUT_TIMEOUT = 150_000;
/** 自己調整：同一個商品頁，帶著設計圖但不自動執行 */
const manualUrl = (u: string) => { const [p, q = ""] = u.split("?"); const sp = new URLSearchParams(q); sp.delete("auto"); sp.delete("chat"); const r = sp.toString(); return r ? `${p}?${r}` : p; };
const newId = () => { try { return crypto.randomUUID(); } catch { return `${Date.now()}-${Math.random().toString(36).slice(2)}`; } };

/** 很小的 Markdown：粗體、站內／https 連結、項目符號與換行。只產生 React 元素，不插入 HTML */
function Rich({ text }: { text: string }) {
  const inline = (s: string, key: string): ReactNode[] =>
    s.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\((?:\/[^\s)]*|https:\/\/[^\s)]+)\))/g).map((part, i) => {
      const b = /^\*\*([^*]+)\*\*$/.exec(part);
      if (b) return <strong key={`${key}-${i}`}>{b[1]}</strong>;
      const l = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
      if (l) return l[2].startsWith("/") ? <Link key={`${key}-${i}`} href={l[2]} className="underline underline-offset-2">{l[1]}</Link> : <a key={`${key}-${i}`} href={l[2]} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">{l[1]}</a>;
      return <Fragment key={`${key}-${i}`}>{part}</Fragment>;
    });
  const lines = text.split("\n");
  const out: ReactNode[] = [];
  let list: ReactNode[] = [];
  const flush = (k: number) => { if (list.length) { out.push(<ul key={`ul-${k}`} className="my-1 list-disc space-y-0.5 pl-5">{list}</ul>); list = []; } };
  lines.forEach((line, k) => {
    const li = /^\s*(?:[-*•]|\d+[.)])\s+(.*)$/.exec(line);
    if (li) { list.push(<li key={k}>{inline(li[1], `l${k}`)}</li>); return; }
    flush(k);
    const h = /^#{1,4}\s+(.*)$/.exec(line);
    out.push(line.trim() ? <p key={k} className={h ? "font-bold" : undefined}>{inline(h ? h[1] : line, `p${k}`)}</p> : <div key={k} className="h-1.5" />);
  });
  flush(lines.length);
  return <div className="space-y-1">{out}</div>;
}

/** 橫向捲動列：手機用手指滑；電腦版有左右箭頭，滑鼠滾輪也會左右捲 */
function HScroll({ children, testId }: { children: ReactNode; testId?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ left: false, right: false });
  const update = () => { const el = ref.current; if (el) setEdge({ left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 }); };
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    update();
    // 滑鼠滾輪（上下）轉成左右捲；已經捲到底就讓外層照常上下捲
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      const max = el.scrollWidth - el.clientWidth;
      if ((e.deltaY > 0 && el.scrollLeft >= max - 1) || (e.deltaY < 0 && el.scrollLeft <= 0)) return;
      e.preventDefault();
      el.scrollLeft += e.deltaY;
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);
  const go = (d: number) => ref.current?.scrollBy({ left: d * ref.current.clientWidth * 0.8, behavior: "smooth" });
  const arrow = "absolute top-1/2 z-10 hidden h-9 w-9 -translate-y-1/2 place-items-center rounded-full border border-line bg-white text-lg shadow-md hover:border-ink sm:grid";
  return (
    <div className="relative">
      <div ref={ref} onScroll={update} className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:thin]" data-testid={testId}>{children}</div>
      {edge.left && <button type="button" aria-label="←" onClick={() => go(-1)} className={`${arrow} -left-2`}>‹</button>}
      {edge.right && <button type="button" aria-label="→" onClick={() => go(1)} className={`${arrow} -right-2`} data-testid="hscroll-next">›</button>}
    </div>
  );
}

/** 右下角的線上客服：問答、找商品、AI 設計、查訂單，並把客戶帶進排版下單 */
export function ChatWidget() {
  const t = useT(), c = t.chat, m = useMarket(), path = usePathname();
  const [enabled, setEnabled] = useState(false);
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<Saved>({ sessionId: "", messages: [] });
  const [input, setInput] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  /** 上傳的白底圖自動去背時，原圖網址（可一鍵改用原圖） */
  const [photoOrig, setPhotoOrig] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [inFrame, setInFrame] = useState(false);
  const [styles, setStyles] = useState<{ id: string; zh: string; en: string }[]>([]);
  /** 客戶在商品卡上勾選的商品（依訊息位置記錄） */
  const [picked, setPicked] = useState<Record<number, string[]>>({});
  const togglePick = (i: number, sku: string) => setPicked((x) => { const cur = x[i] ?? []; return { ...x, [i]: cur.includes(sku) ? cur.filter((y) => y !== sku) : [...cur, sku] }; });
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const key = `kindmark-chat-${m.code}`;

  // 在背景排版框裡（iframe）不顯示客服
  useEffect(() => { try { setInFrame(window.self !== window.top); } catch { setInFrame(true); } }, []);
  // 網址帶 ?chat=1（例如提醒信裡的「線上客服」連結）時直接打開客服視窗
  useEffect(() => { try { if (new URLSearchParams(location.search).get("chat") === "1") setOpen(true); } catch { /* 忽略 */ } }, []);
  useEffect(() => { fetch("/api/chat").then((r) => r.json()).then((j) => { setEnabled(!!j.enabled); setStyles(Array.isArray(j.styles) ? j.styles : []); }).catch(() => {}); }, []);
  useEffect(() => {
    let saved: Saved | null = null;
    try { saved = JSON.parse(localStorage.getItem(key) ?? "null"); } catch { /* 讀不到就重新開始 */ }
    // 重新整理時還在進行的排版已經中斷，改成失敗讓客戶重試或自己調整
    if (saved?.messages) saved.messages = saved.messages.map((x) => (x.layout?.state === "running" ? { ...x, layout: { ...x.layout, state: "failed" } } : x));
    setState(saved?.sessionId ? saved : { sessionId: newId(), messages: [] });
  }, [key]);
  useEffect(() => { if (state.sessionId) try { localStorage.setItem(key, JSON.stringify({ ...state, messages: state.messages.slice(-40) })); } catch { /* 存不了不影響對話 */ } }, [state, key]);
  // 同步真人客服：視窗開著每 4 秒，關著且已轉真人時每 15 秒（有新回覆時按鈕顯示紅點）
  useEffect(() => {
    if (!enabled || inFrame || !state.sessionId) return;
    if (!open && state.mode !== "human" && !state.waiting) return;
    let off = false;
    const tick = async () => {
      try {
        const r = await fetch(`/api/chat/sync?sessionId=${encodeURIComponent(state.sessionId)}&after=${state.lastStaff ?? 0}`, { cache: "no-store" });
        const j = (await r.json()) as { mode?: "ai" | "human"; needsHuman?: boolean; messages?: { id: number; text: string }[] };
        if (off) return;
        const fresh = (j.messages ?? []).filter((x) => x.id > (state.lastStaff ?? 0));
        if (fresh.length || (j.mode && j.mode !== state.mode) || (j.needsHuman !== undefined && j.needsHuman !== !!state.waiting)) {
          setState((s) => ({
            ...s,
            mode: j.mode ?? s.mode,
            waiting: j.needsHuman ?? s.waiting,
            lastStaff: fresh.length ? fresh[fresh.length - 1].id : s.lastStaff,
            unread: open ? 0 : (s.unread ?? 0) + fresh.length,
            messages: [...s.messages, ...fresh.filter((x) => !s.messages.some((y) => y.sid === x.id)).map((x) => ({ role: "staff" as const, sid: x.id, text: x.text }))],
          }));
        }
      } catch { /* 下次再試 */ }
    };
    tick();
    const t = setInterval(tick, open ? 4000 : 15000);
    return () => { off = true; clearInterval(t); };
  }, [enabled, inFrame, open, state.sessionId, state.mode, state.waiting, state.lastStaff]);
  useEffect(() => { if (open && state.unread) setState((s) => ({ ...s, unread: 0 })); }, [open, state.unread]);
  useEffect(() => { listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" }); }, [state.messages, busy, open]);
  // 手機版視窗是全螢幕：換頁（例如點了商品卡）就收起來，才看得到新頁面
  useEffect(() => { if (window.matchMedia("(max-width: 639px)").matches) setOpen(false); }, [path]);
  // 手機：開啟時鎖住後面的頁面不捲動，視窗大小跟著可視區域（鍵盤彈出時自動縮小，輸入框留在鍵盤上方）
  useEffect(() => {
    if (!open || !window.matchMedia("(max-width: 639px)").matches) return;
    const html = document.documentElement, body = document.body;
    const prev = [html.style.overflow, body.style.overflow, body.style.overscrollBehavior];
    html.style.overflow = "hidden"; body.style.overflow = "hidden"; body.style.overscrollBehavior = "none";
    const vv = window.visualViewport;
    const fit = () => {
      const el = panelRef.current;
      if (!el || !vv) return;
      el.style.height = `${vv.height}px`;
      el.style.top = `${vv.offsetTop}px`;
      el.style.bottom = "auto";
      listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
    };
    fit();
    vv?.addEventListener("resize", fit);
    vv?.addEventListener("scroll", fit);
    return () => {
      [html.style.overflow, body.style.overflow, body.style.overscrollBehavior] = prev;
      vv?.removeEventListener("resize", fit);
      vv?.removeEventListener("scroll", fit);
    };
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!enabled || inFrame || /^\/(?:[a-z]{2}\/)?admin(\/|$)/.test(path ?? "")) return null;

  const setLayout = (url: string, patch: Partial<Layout>) =>
    setState((s) => ({ ...s, messages: s.messages.map((x) => (x.layout?.url === url ? { ...x, layout: { ...x.layout, ...patch } } : x)) }));

  /** 我要自己調整：直接進排版頁，載入客服排好的版面（沒有排版資料時才退回商品頁） */
  function adjust(e: React.MouseEvent, l: Layout) {
    if (!l.designId || !l.draft) return;
    e.preventDefault();
    try {
      saveDraft(l.draft);
      sessionStorage.setItem(`design-load:${l.draft.slug}`, l.designId);
    } catch { window.location.href = manualUrl(l.url); return; }
    window.location.href = l.url.split("?")[0].replace(/\/products\//, "/design/");
  }

  /** 在隱藏的排版器裡跑一次自動排版，完成後把示意圖放回對話 */
  function runLayout(job: Layout) {
    frameRef.current?.remove();
    const f = document.createElement("iframe");
    f.src = job.url;
    f.setAttribute("aria-hidden", "true");
    f.tabIndex = -1;
    // 放在畫面範圍內（透明、點不到、在最底層）：iPhone Safari 會把畫面外的框降速，排版會來不及完成
    Object.assign(f.style, { position: "fixed", left: "0", top: "0", width: "100vw", height: "100vh", opacity: "0", pointerEvents: "none", border: "0", zIndex: "-1" });
    let stage = "load";
    frameRef.current = f;
    let done = false;
    const finish = (patch: Partial<Layout>) => {
      if (done) return;
      done = true;
      window.removeEventListener("message", onMsg);
      clearTimeout(timer);
      setTimeout(() => { f.remove(); if (frameRef.current === f) frameRef.current = null; }, 500);
      setLayout(job.url, patch);
      // 記到後台的對話紀錄（看得到 AI 排好的圖）
      fetch("/api/chat/layout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sessionId: state.sessionId, sku: job.sku, designId: patch.designId, reason: patch.reason }) }).catch(() => { /* 只是紀錄 */ });
    };
    const onMsg = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== f.contentWindow) return;
      const d = e.data as { type?: string; ok?: boolean; designId?: string; previewUrl?: string; previews?: string[]; faces?: string[]; draft?: Draft | null; stage?: string; reason?: string };
      if (d?.type === "kindmark-layout-stage") { stage = d.stage ?? stage; return; }
      if (d?.type !== "kindmark-layout") return;
      finish(d.ok && d.designId ? { state: "done", designId: d.designId, previewUrl: d.previewUrl, previews: d.previews, faces: d.faces, draft: d.draft ?? null } : { state: "failed", reason: `${stage}: ${d.reason ?? "error"}`.slice(0, 160) });
    };
    const timer = setTimeout(() => finish({ state: "failed", reason: `timeout at ${stage}` }), LAYOUT_TIMEOUT);
    f.addEventListener("error", () => finish({ state: "failed", reason: "frame load error" }));
    window.addEventListener("message", onMsg);
    document.body.appendChild(f);
  }

  async function upload(file: File | undefined) {
    if (!file) return;
    setBusy(c.uploading);
    try {
      const fd = new FormData();
      fd.set("kind", "image");
      fd.set("file", file);
      const res = await fetch("/api/uploads", { method: "POST", body: fd });
      const json = (await res.json().catch(() => null)) as { url?: string; error?: string; original?: string } | null;
      if (!res.ok || !json?.url) throw new Error(json?.error || c.failed);
      setPhoto(json.url);
      setPhotoOrig(json.original ?? null);
    } catch (e) {
      setState((s) => ({ ...s, messages: [...s.messages, { role: "assistant", text: (e as Error).message, error: true }] }));
    } finally {
      setBusy(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function send(textIn?: string) {
    const text = (textIn ?? input).trim();
    if ((!text && !photo) || busy) return;
    let body = (text || c.photo) + (photo ? `\n[photo: ${photo}]` : "");
    if (!DESIGN_TAG.test(body)) {
      const lastLayout = [...state.messages].reverse().find((x) => x.layout?.state === "done" && x.layout.designId)?.layout?.designId;
      if (lastLayout && !state.messages.some((x) => x.role === "user" && x.text.includes(`[design: ${lastLayout}]`))) body += `\n[preview: ${lastLayout}]`;
    }
    const userMsg: Msg = { role: "user", text: body };
    const messages = [...state.messages, userMsg];
    setState((s) => ({ ...s, messages }));
    setInput("");
    setPhoto(null);
    setPhotoOrig(null);
    setBusy(c.thinking);
    const el = document.querySelector<HTMLElement>("[data-chat-product]");
    try {
      const res = await fetch("/api/chat", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          market: m.code, sessionId: state.sessionId,
          page: { path: window.location.pathname, sku: el?.dataset.sku ?? null, name: el?.dataset.name ?? null },
          // AI 做的圖也放進對話紀錄，模型才知道確切的圖片網址（不會自己編）
          messages: messages.filter((x) => !x.error).slice(-16).map((x) => ({ role: x.role, text: x.text + (x.images ?? []).map((u) => `\n[image: ${u}]`).join("") + (x.products?.length ? `\n[products shown: ${x.products.map((p) => `${p.sku} ${p.name}`).join("; ")}]` : "") + (x.layout?.sku ? `\n[layout preview: ${x.layout.sku} ${x.layout.name}${x.layout.color ? ` | colour: ${x.layout.color}` : ""}${x.layout.size ? ` | size: ${x.layout.size}` : ""}]` : "") })),
          // 整段對話出現過的所有圖片（較早的訊息不會送出，但圖片仍要能用）
          images: [...new Set(messages.flatMap((x) => [...x.text.matchAll(/\[photo: (\/files\/uploads\/[\w-]+\.(?:png|jpe?g|webp))\]/g)].map((r) => r[1]).concat(x.images ?? [])))].slice(-30),
        }),
      });
      const json = (await res.json().catch(() => null)) as (Omit<Msg, "role" | "layout"> & { error?: string; prefill?: Record<string, string> | null; layout?: { url: string; sku: string; name: string; color?: string; size?: string } | null }) | null;
      if (res.ok && (json as { human?: boolean } | null)?.human) {
        // 真人客服處理中：訊息已送到後台，回覆會由同步帶進來
        setState((s) => ({ ...s, mode: "human" }));
        return;
      }
      if (!res.ok || !json?.text) throw new Error(json?.error || c.failed);
      if ((json as { handoff?: string | null }).handoff) setState((s) => ({ ...s, waiting: true }));
      if (json.prefill) {
        // 客服整理好的收件資料：結帳頁會自動帶入
        try { const k = prefillKey(m.code); sessionStorage.setItem(k, JSON.stringify({ ...JSON.parse(sessionStorage.getItem(k) ?? "{}"), ...json.prefill })); } catch { /* 存不了就讓客戶自己填 */ }
      }
      const layout: Layout | undefined = json.layout ? { ...json.layout, state: "running" } : undefined;
      setState((s) => ({ ...s, messages: [...s.messages, { role: "assistant", text: json.text, choices: json.choices, products: json.products, images: json.images, actions: json.actions, layout }] }));
      if (layout) runLayout(layout);
    } catch (e) {
      setState((s) => ({ ...s, messages: [...s.messages, { role: "assistant", text: (e as Error).message || c.failed, error: true }] }));
    } finally {
      setBusy(null);
    }
  }

  const reset = () => setState({ sessionId: newId(), messages: [], mode: "ai", lastStaff: 0, unread: 0 });

  /** 客戶自己切換：找真人客服／改回 AI 客服 */
  async function switchMode(mode: "ai" | "human") {
    setState((s) => ({ ...s, ...(mode === "human" ? { waiting: true, messages: [...s.messages, { role: "assistant" as const, text: c.humanNotice }] } : { mode: "ai" as const, waiting: false }) }));
    try { await fetch("/api/chat/mode", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sessionId: state.sessionId, mode, market: m.code }) }); } catch { /* 下次同步會更正 */ }
  }

  return (
    <>
      {!open && (
        <button type="button" onClick={() => setOpen(true)} data-testid="chat-open" aria-label={c.open}
          className={`fixed z-40 ${/\/design\//.test(path ?? "") ? "max-lg:hidden" : "flex"} items-center gap-1.5 bg-ink font-medium text-white shadow-lg transition hover:bg-black max-lg:top-1/2 max-lg:right-0 max-lg:-translate-y-1/2 max-lg:rounded-l-xl max-lg:px-2 max-lg:py-3 max-lg:flex-col max-lg:text-[13px] lg:right-6 lg:bottom-6 lg:flex lg:gap-2 lg:rounded-full lg:px-4 lg:py-3 lg:text-sm`}>
          <span aria-hidden className="text-base">✦</span>
          {/* 手機：貼在右側中間的直式標籤（中文一字一行，英文顯示簡短的 Chat） */}
          <span className="flex flex-col items-center leading-[1.15] lg:hidden">{m.locale !== "zh-TW" ? <span className="text-[11px]">{({ ja: "チャット", ko: "채팅", th: "แชท", sv: "Chatt", pl: "Czat" } as Record<string, string>)[m.locale] ?? "Chat"}</span> : [...c.open].map((ch, k) => <span key={k}>{ch}</span>)}</span>
          <span className="hidden lg:inline">{c.open}</span>
          {!!state.unread && <span className="absolute -top-1.5 grid h-5 min-w-5 max-lg:-left-1.5 lg:-right-1 place-items-center rounded-full bg-danger px-1 text-[11px] font-bold text-white" data-testid="chat-unread">{state.unread}</span>}
        </button>
      )}
      {open && (
        <div ref={panelRef} role="dialog" aria-label={c.title} data-testid="chat-panel"
          className="fixed inset-x-0 top-0 bottom-0 z-50 flex flex-col overflow-hidden overscroll-contain bg-white sm:inset-auto sm:right-4 sm:bottom-4 sm:h-[min(640px,calc(100vh-2rem))] sm:w-[400px] sm:overflow-hidden sm:rounded-2xl sm:border sm:border-line sm:shadow-2xl">
          <div className="flex shrink-0 items-center gap-3 border-b border-line px-4 py-3">
            <span aria-hidden className="grid h-9 w-9 place-items-center rounded-full bg-ink text-white">✦</span>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-bold">{c.title}</div>
              <div className="truncate text-xs text-mute">{c.subtitle}</div>
            </div>
            {state.messages.length > 0 && <button type="button" onClick={reset} className="rounded-lg px-2 py-1 text-xs text-mute hover:text-ink">{c.clear}</button>}
            <button type="button" onClick={() => setOpen(false)} aria-label={c.close} className="rounded-lg px-2 py-1 text-xl leading-none text-mute hover:text-ink">×</button>
          </div>

          <div ref={listRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain bg-sand/40 px-4 py-4 text-[14px] leading-relaxed" data-testid="chat-list">
            <div className="max-w-[88%] rounded-2xl rounded-tl-sm bg-white px-3.5 py-2.5 shadow-sm"><Rich text={c.hello} /></div>
            {state.messages.length === 0 && (
              <div className="flex flex-wrap gap-2" data-testid="chat-chips">
                {c.chips.map((x) => <button key={x} type="button" onClick={() => send(x)} className="rounded-full border border-ink/20 bg-white px-3.5 py-2 text-[13px] font-medium hover:border-ink">✦ {x}</button>)}
                <a href={bulkUrl(m.code)} target="_blank" rel="noopener" className="rounded-full border border-ink bg-ink px-3.5 py-2 text-[13px] font-medium text-white" data-testid="chat-bulk">🏢 {t.nav.bulk} ↗</a>
              </div>
            )}
            {state.messages.map((msg, i) => {
              const ph = PHOTO_TAG.exec(msg.text)?.[1];
              const confirmed = DESIGN_TAG.test(msg.text);
              const shown = msg.text.replace(PHOTO_TAG, "").replace(DESIGN_TAG, "").replace(PREVIEW_TAG, "").trim();
              return msg.role === "user" ? (
                <div key={i} className="ml-auto max-w-[85%] space-y-1.5 text-right">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {ph && <img src={ph} alt={c.photo} className="ml-auto max-h-40 rounded-xl border border-line" />}
                  {shown && shown !== c.photo && <div className="inline-block rounded-2xl rounded-tr-sm bg-ink px-3.5 py-2.5 text-left whitespace-pre-wrap text-white">{confirmed ? "✓ " : ""}{shown}</div>}
                </div>
              ) : msg.role === "staff" ? (
                <div key={i} className="max-w-[92%]" data-testid="chat-staff">
                  <div className="mb-1 text-[11px] font-bold text-forest">👤 {c.staff}</div>
                  <div className="rounded-2xl rounded-tl-sm border-2 border-forest/40 bg-white px-3.5 py-2.5 shadow-sm"><Rich text={msg.text} /></div>
                </div>
              ) : (
                <div key={i} className="max-w-[92%] space-y-2">
                  <div className={`rounded-2xl rounded-tl-sm px-3.5 py-2.5 shadow-sm ${msg.error ? "bg-danger/10 text-danger" : "bg-white"}`}><Rich text={msg.text} /></div>
                  {!!msg.images?.length && msg.images.map((u) => (
                    <a key={u} href={u} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-xl border border-line bg-white" title={c.openImage}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={u} alt="" className="max-h-72 w-full object-contain" data-testid="chat-image" />
                    </a>
                  ))}
                  {!!msg.choices?.length && i === state.messages.length - 1 && (
                    <div className="flex flex-wrap gap-2" data-testid="chat-choices">
                      {msg.choices.map((x) => <button key={x.text} type="button" disabled={!!busy} onClick={() => send(x.text)} className="rounded-full border border-ink/25 bg-white px-3.5 py-2 text-[13px] font-medium hover:border-ink disabled:opacity-40">{x.label}</button>)}
                    </div>
                  )}
                  {!!msg.products?.length && (
                    <div className="space-y-2">
                    <HScroll testId="chat-products">
                      {msg.products.map((p) => {
                        const on = (picked[i] ?? []).includes(p.sku);
                        return (
                        <div key={p.sku} className={`relative w-36 shrink-0 overflow-hidden rounded-xl border bg-white ${on ? "border-ink ring-2 ring-ink/20" : "border-line hover:border-ink"}`}>
                        {/* 勾選：選好後可以一次交給客服繼續設計、下單 */}
                        <button type="button" role="checkbox" aria-checked={on} aria-label={`${c.pick}：${p.name}`} onClick={() => togglePick(i, p.sku)} data-testid="chat-pick"
                          className={`absolute top-1.5 right-1.5 z-10 grid h-7 w-7 place-items-center rounded-full border-2 text-sm font-bold shadow ${on ? "border-ink bg-ink text-white" : "border-white bg-white/90 text-transparent hover:text-mute"}`}>✓</button>
                        <Link href={p.url} onClick={() => { if (window.matchMedia("(max-width: 639px)").matches) setOpen(false); }} data-testid="chat-product" className="block">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          {p.image && <img src={imgUrl(p.image, 256)} alt={p.name} loading="lazy" className="aspect-square w-full object-cover" />}
                          <div className="p-2">
                            <div className="line-clamp-2 text-xs leading-snug font-medium">{p.name}</div>
                            {p.price && <div className="mt-1 text-xs text-mute">{p.price} {c.from}</div>}
                          </div>
                        </Link>
                        </div>
                        );
                      })}
                    </HScroll>
                    {(picked[i] ?? []).length > 0 ? (
                      <button type="button" disabled={!!busy} data-testid="chat-pick-go"
                        onClick={() => { const list = msg.products!.filter((p) => picked[i].includes(p.sku)); setPicked((x) => ({ ...x, [i]: [] })); send(c.pickedMsg(list.map((p) => `${p.name}（${p.sku}）`).join("、"))); }}
                        className="btn-primary w-full py-2.5 text-sm font-bold">{c.pickGo((picked[i] ?? []).length)}</button>
                    ) : (
                      <p className="text-[11px] text-mute">{c.pickHint}</p>
                    )}
                    </div>
                  )}
                  {msg.layout && (
                    <div className="overflow-hidden rounded-xl border border-line bg-white" data-testid="chat-layout">
                      {msg.layout.state === "running" && (
                        <div className="flex items-center gap-3 p-4 text-sm text-mute" role="status">
                          <span className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-line border-t-ink" />{c.layoutRunning}
                        </div>
                      )}
                      {msg.layout.state === "done" && (
                        <>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          {(msg.layout.previews?.length ?? 0) > 1 ? (
                            // 多面：每一面一張示意圖，標上 A面／B面
                            <div className="grid grid-cols-2 gap-1 bg-sand p-1">
                              {msg.layout.previews!.map((u, k) => (
                                <a key={u} href={u} target="_blank" rel="noopener noreferrer" className="relative block bg-white">
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img src={u} alt={msg.layout!.faces?.[k] ?? ""} className="w-full object-contain" data-testid="chat-layout-img" />
                                  {msg.layout!.faces?.[k] && <span className="absolute top-1 left-1 rounded bg-ink/80 px-1.5 py-0.5 text-[11px] text-white">{msg.layout!.faces[k]}</span>}
                                </a>
                              ))}
                            </div>
                          ) : msg.layout.previewUrl && <a href={msg.layout.previewUrl} target="_blank" rel="noopener noreferrer"><img src={msg.layout.previewUrl} alt={msg.layout.name} className="w-full bg-sand object-contain" data-testid="chat-layout-img" /></a>}
                          <div className="space-y-2 p-3">
                            <div className="text-xs text-mute">{c.layoutReady}：{msg.layout.name}</div>
                            <button type="button" disabled={!!busy} onClick={() => send(`${c.confirmText}\n[design: ${msg.layout!.designId}]`)} className="btn-primary w-full py-3 text-[15px] font-bold" data-testid="chat-layout-ok">✓ {c.confirmLayout}</button>
                            <a href={manualUrl(msg.layout.url)} onClick={(e) => adjust(e, msg.layout!)} className="btn-outline w-full py-2.5 text-sm" data-testid="chat-layout-adjust">✎ {c.adjust}</a>
                          </div>
                        </>
                      )}
                      {msg.layout.state === "failed" && (
                        <div className="space-y-2 p-3 text-sm">
                          <p className="text-danger">{c.layoutFailed}</p>
                          {msg.layout.reason && <p className="text-[10px] text-mute" data-testid="layout-reason">({msg.layout.reason})</p>}
                          <div className="flex gap-2">
                            <button type="button" onClick={() => { setLayout(msg.layout!.url, { state: "running" }); runLayout({ ...msg.layout!, state: "running" }); }} className="btn-outline flex-1 py-2 text-sm">↻ {c.retry}</button>
                            <a href={manualUrl(msg.layout.url)} className="btn-outline flex-1 py-2 text-sm">✎ {c.adjust}</a>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                  {!!msg.actions?.length && (
                    <div className="space-y-2">
                      {msg.actions.map((a) =>
                        a.kind === "pay" ? (
                          // 付款按鈕：整列、醒目
                          <a key={a.url} href={a.url} className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0a7d3b] px-4 py-4 text-base font-bold text-white shadow-md transition hover:bg-[#086a32]" data-testid="chat-pay">
                            <span aria-hidden>🔒</span>{a.label}<span aria-hidden>→</span>
                          </a>
                        ) : a.kind === "external" ? (
                          <a key={a.url} href={a.url} target="_blank" rel="noopener" className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-ink bg-white px-4 py-3 text-sm font-bold hover:bg-ink hover:text-white" data-testid="chat-external">🏢 {a.label} ↗</a>
                        ) : a.kind === "order" ? (
                          <a key={a.url} href={a.url} className="btn-outline flex w-full py-2.5 text-sm" data-testid="chat-order">{a.label}</a>
                        ) : (
                          // 用整頁載入：同一個商品頁也會重新讀取 ?art= 把設計帶進去
                          <a key={a.url} href={a.url} className="btn-primary inline-flex py-2 text-sm" data-testid="chat-action">✦ {a.label}</a>
                        ),
                      )}
                      {msg.actions.some((a) => a.kind === "pay") && <p className="text-xs text-mute">{c.payNote}</p>}
                    </div>
                  )}
                </div>
              );
            })}
            {busy && <div className="inline-flex items-center gap-2 rounded-2xl bg-white px-3.5 py-2.5 text-mute shadow-sm" role="status"><span className="animate-pulse">●●●</span>{busy}</div>}
          </div>

          <div className="shrink-0 border-t border-line bg-white px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            {state.mode === "human" ? (
              <div className="mb-2 flex items-center gap-2 rounded-lg bg-forest/10 px-3 py-2 text-xs" data-testid="chat-human">
                <span className="flex-1">👤 {c.humanBanner}</span>
                <button type="button" onClick={() => switchMode("ai")} className="shrink-0 underline">{c.backToAi}</button>
              </div>
            ) : null}
            {state.messages.length > 0 && (
              // 常駐的快捷按鈕：對話中隨時可以一鍵切換需求
              <div className="-mx-3 mb-2 flex gap-2 overflow-x-auto px-3 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0" data-testid="chat-quick">
                {c.chips.map((x) => <button key={x} type="button" disabled={!!busy} onClick={() => send(x)} className="shrink-0 rounded-full border border-line bg-white px-3 py-1.5 text-xs whitespace-nowrap hover:border-ink disabled:opacity-40">{x}</button>)}
                <a href={bulkUrl(m.code)} target="_blank" rel="noopener" className="shrink-0 rounded-full border border-ink bg-ink px-3 py-1.5 text-xs whitespace-nowrap text-white">🏢 {t.nav.bulk} ↗</a>
              </div>
            )}
            {photo && (
              <div className="mb-2 space-y-2 text-xs">
                <div className="flex items-center gap-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photo} alt={c.photo} className="h-12 w-12 rounded-lg border border-line bg-[repeating-conic-gradient(#eee_0_25%,#fff_0_50%)] bg-[length:12px_12px] object-contain" />
                  <span className="flex-1 text-mute">
                    {photoOrig && <span className="mb-0.5 block text-forest" data-testid="chat-whitebg">{c.whiteBg} <button type="button" onClick={() => { setPhoto(photoOrig); setPhotoOrig(null); }} className="font-bold underline">{c.useOriginal}</button></span>}
                    {c.pickStyle}
                  </span>
                  <button type="button" onClick={() => { setPhoto(null); setPhotoOrig(null); }} className="text-mute underline">{c.remove}</button>
                </div>
                {styles.length > 0 && (
                  // 照片換風格：一鍵選風格（也可以直接打字描述想怎麼改）
                  <div className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0" data-testid="chat-styles">
                    <button type="button" disabled={!!busy} onClick={() => send(c.cutoutMsg)} className="shrink-0 rounded-full border-2 border-ink bg-white px-3 py-1.5 text-xs font-bold whitespace-nowrap disabled:opacity-40" data-testid="chat-cutout">✂ {c.cutout}</button>
                    <button type="button" disabled={!!busy} onClick={() => send(c.originalMsg)} className="shrink-0 rounded-full border border-ink/40 bg-white px-3 py-1.5 text-xs whitespace-nowrap disabled:opacity-40">{c.original}</button>
                    {styles.map((s) => <button key={s.id} type="button" disabled={!!busy} onClick={() => send(c.styleMsg(m.locale !== "zh-TW" ? s.en : s.zh))} className="shrink-0 rounded-full bg-ink px-3 py-1.5 text-xs whitespace-nowrap text-white disabled:opacity-40">{m.locale !== "zh-TW" ? s.en : s.zh}</button>)}
                  </div>
                )}
              </div>
            )}
            <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex items-end gap-2">
              <button type="button" onClick={() => fileRef.current?.click()} disabled={!!busy} aria-label={c.upload} title={c.upload} className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line text-lg hover:border-ink disabled:opacity-40">＋</button>
              <input ref={fileRef} type="file" accept=".png,.jpg,.jpeg,.webp" className="sr-only" onChange={(e) => upload(e.target.files?.[0])} data-testid="chat-file" />
              <textarea value={input} onChange={(e) => setInput(e.target.value)} rows={1} maxLength={1000} placeholder={c.placeholder} data-testid="chat-input"
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }}
                className="input max-h-32 min-h-10 min-w-0 flex-1 resize-none py-2 text-base sm:text-sm" />
              <button type="submit" disabled={!!busy || (!input.trim() && !photo)} className="btn-primary h-10 shrink-0 px-4 py-0 text-sm" data-testid="chat-send">{c.send}</button>
            </form>
            <p className="mt-2 text-[10.5px] text-mute">{c.note}</p>
          </div>
        </div>
      )}
    </>
  );
}
