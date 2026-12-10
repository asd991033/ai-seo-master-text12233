"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "@/components/Link";
import type { Canvas, FabricObject, FabricImage, Textbox } from "fabric";
import { useMarket, useNav, useT } from "@/market/client";
import { AiDesign } from "./AiDesign";
import { metaTrack, track } from "@/lib/track";
import { loadDraft, useCart, type Draft } from "@/lib/cart";
import { analyze, planMockup, renderMockup, type MockupModel, type Placement } from "@/lib/mockup";
import type { HcDesign } from "@/lib/hc3d";

export type DesignerProduct = {
  id: number;
  slug: string;
  sku: string;
  name: string;
  image: string | null;
  colors: { name: string; hex: string; image?: string }[];
  methods: { code: string; name: string; perColor: boolean }[];
  defaultPrints: { positionCode: string; areaCode: string; methodCode: string; colors: number }[];
  /** 允許把設計帶回購物車的 Shopify 商店網域 */
  shopifyDomains: string[];
  positions: {
    code: string; name: string; dielineUrl: string | null; widthMm: number; heightMm: number; pxW: number | null; pxH: number | null;
    mockupUrl: string | null; mockupX: number; mockupY: number; mockupW: number; mockupH: number;
    areas: { code: string; name: string; xMm: number; yMm: number; widthMm: number; heightMm: number }[];
  }[];
};

type Fabric = typeof import("fabric");
type Doc = { canvas: unknown; pxPerMm: number };
type Output = { areaCode: string; json: unknown; pxPerMm: number; print: string | string[]; svg: string; flat: string };
type Sel =
  | { kind: "text"; text: string; fontFamily: string; pt: number; fill: string; bold: boolean; italic: boolean; align: string }
  | { kind: "image"; dpi: number }
  | { kind: "other" };

const MAX_W = 640;
const MAX_H = 600;
const PX_PER_MM_300DPI = 300 / 25.4;
const MAX_PRINT_PX = 4000;
const SAFE_MM = 3;
/** 手機瀏覽器（尤其 iPhone/iPad）單張畫布上限約 1677 萬像素，超過就輸出失敗或變空白。大印刷檔分成數條輸出，伺服器再接回原尺寸 */
const MAX_STRIP_PX = 12_000_000;
type Crop = { ax: number; ay: number; aw: number; ah: number; scale: number; pos: { pxW: number | null } };
const printMultiplier = (q: Crop) => (q.pos.pxW ? Math.min(q.pos.pxW / q.aw, 8000 / Math.max(q.aw, q.ah)) : Math.min(PX_PER_MM_300DPI / q.scale, MAX_PRINT_PX / Math.max(q.aw, q.ah)));
/** 輸出印刷檔（PNG）：小圖一張，大圖切成橫條（由上而下） */
function exportPrint(c: { toDataURL: (o: { format: "png"; left: number; top: number; width: number; height: number; multiplier: number }) => string }, q: Crop): string[] {
  const m = printMultiplier(q), W = Math.floor(q.aw * m + 1e-6), H = Math.floor(q.ah * m + 1e-6);
  const rows = Math.max(1, Math.floor(MAX_STRIP_PX / Math.max(1, W)));
  if (H <= rows) return [c.toDataURL({ format: "png", left: q.ax, top: q.ay, width: q.aw, height: q.ah, multiplier: m })];
  const parts: string[] = [];
  // 每條的高度取整數像素，多給 0.01 px 避免浮點誤差少一列
  for (let y = 0; y < H; y += rows) parts.push(c.toDataURL({ format: "png", left: q.ax, top: q.ay + y / m, width: (W + 0.01) / m, height: (Math.min(rows, H - y) + 0.01) / m, multiplier: m }));
  return parts;
}
const FONTS = [
  { v: "Noto Sans TC", n: "思源黑體" },
  { v: "Noto Serif TC", n: "思源宋體" },
  { v: "LXGW WenKai TC", n: "霞鶩文楷（手寫感）" },
  { v: "Huninn", n: "粉圓體（圓潤可愛）" },
  { v: "Iansui", n: "芫荽（溫暖手寫）" },
  { v: "Cactus Classical Serif", n: "仙人掌明體（典雅明體）" },
  { v: "Chiron Sung HK", n: "昭源宋（經典宋體）" },
  { v: "LXGW Marker Gothic", n: "霞鶩漫黑（麥克筆）" },
  { v: "Great Vibes", n: "Great Vibes（優雅草寫）" },
  { v: "Pacifico", n: "Pacifico（復古手寫）" },
  { v: "Caveat", n: "Caveat（隨性手寫）" },
  { v: "Playfair Display", n: "Playfair Display（典雅襯線）" },
  { v: "DM Serif Display", n: "DM Serif Display（標題襯線）" },
  { v: "Montserrat", n: "Montserrat（現代無襯線）" },
  { v: "Arial", n: "Arial" },
  { v: "Georgia", n: "Georgia" },
  { v: "Courier New", n: "Courier New" },
];

/** 排版器的字型（中文黑體、宋體、文楷，英文手寫與設計字體）。樣式表很大（約 380KB），
 *  所以不放在頁面 <head> 擋住畫面，改由排版器開啟後再載入 */
const FONT_CSS = "https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@400;700&family=Noto+Serif+TC:wght@500;700&family=LXGW+WenKai+TC:wght@400;700&family=Huninn&family=Iansui&family=Cactus+Classical+Serif&family=Chiron+Sung+HK&family=LXGW+Marker+Gothic&family=Great+Vibes&family=Pacifico&family=Playfair+Display:wght@400;700&family=Caveat:wght@500;700&family=Montserrat:wght@500;700&family=DM+Serif+Display&display=swap";

/** 等字型的樣式表（Google Fonts）載入完成；樣式表還沒好時 document.fonts.load 會直接回傳空的，字型就套不上 */
async function fontCssReady() {
  let link = document.querySelector<HTMLLinkElement>('link[href*="fonts.googleapis.com/css2"]');
  if (!link) {
    link = Object.assign(document.createElement("link"), { rel: "stylesheet", href: FONT_CSS });
    document.head.appendChild(link);
  }
  if (link.sheet) return;
  await new Promise<void>((r) => { link.addEventListener("load", () => r(), { once: true }); link.addEventListener("error", () => r(), { once: true }); setTimeout(r, 8000); });
}

/** 載入某個字型的這些字。中文網路字型依字元分段下載，必須帶入實際文字；載不到時重試幾次 */
async function loadFont(family: string, text: string) {
  await fontCssReady();
  const spec = `32px "${family}"`, sample = text || " ";
  for (let i = 0; i < 4; i++) {
    await document.fonts.load(spec, sample).catch(() => []);
    if (document.fonts.check(spec, sample)) return;
    await new Promise((r) => setTimeout(r, 400));
  }
}

/** 載入畫布上文字物件用到的字型 */
async function loadFontsFor(objs: { type?: string; fontFamily?: string; text?: string }[]) {
  await Promise.all(objs.filter((o) => typeof o.text === "string" && o.fontFamily).map((o) => loadFont(o.fontFamily!, o.text!)));
}

/** 判斷底色是否偏暗，用來決定預設文字顏色 */
const isDark = (hex: string) => {
  const m = /^#?([0-9a-f]{6})/i.exec(hex);
  if (!m) return false;
  const n = parseInt(m[1], 16);
  return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) < 110;
};

const loadImg = (src: string, cors = false) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    if (cors) img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`image load failed: ${src}`));
    img.src = src;
  });

/** 存檔時印刷區左上角在畫布上的位置（舊資料沒有這個欄位，當時是 0,0） */
const docOrigin = (canvas: unknown) => {
  const c = (canvas ?? {}) as { __ox?: number; __oy?: number };
  return { x: typeof c.__ox === "number" ? c.__ox : 0, y: typeof c.__oy === "number" ? c.__oy : 0 };
};
/** 可印範圍的裁切形狀：供應商有提供外形（soft_svg）就照外形，否則是矩形 */
function clipFor(fabric: Fabric, q: { ax: number; ay: number; aw: number; ah: number; W: number; view: HcDesign["views"][number] | null }) {
  const svg = q.view?.pa.svg;
  if (svg && q.view) {
    try {
      const k = q.W / q.view.pa.vw;
      const path = new fabric.Path(svg, { absolutePositioned: true });
      // fabric 的 Path 以外框左上為原點：依外框位置放回 view 座標再縮放
      const b = path.getBoundingRect();
      path.set({ left: b.left * k, top: b.top * k, scaleX: k, scaleY: k, originX: "left", originY: "top", strokeWidth: 0 });
      return path;
    } catch { /* 外形解析失敗就用矩形 */ }
  }
  return new fabric.Rect({ left: q.ax, top: q.ay, width: q.aw, height: q.ah, absolutePositioned: true });
}

/** 存檔用效果圖的邊長（px） */
const MOCK_PX = 1600;
/** 每一面平面設計圖的最長邊（px），貼到 3D 效果圖用 */
const FLAT_PX = 2400;

export default function Designer({ product }: { product: DesignerProduct }) {
  const t = useT();
  const market = useMarket();
  const nav = useNav();
  const addToCart = useCart((s) => s.add);
  const [draft, setDraft] = useState<Draft | null | undefined>(undefined);
  const [active, setActive] = useState(0);
  const activeRef = useRef(0);
  activeRef.current = active;
  const [maxW, setMaxW] = useState(MAX_W);
  const [showDieline, setShowDieline] = useState(true);
  const [preview, setPreview] = useState<string | null>(null);
  const [sel, setSel] = useState<Sel | null>(null);
  const [hist, setHist] = useState({ undo: false, redo: false });
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  // 從商品頁下方的按鈕進來時，手機會停在原本捲動的位置（頁面最底部）：開啟時與排版器準備好時都回到最上面
  useEffect(() => { window.scrollTo(0, 0); void fontCssReady(); }, []);
  useEffect(() => { if (ready) window.scrollTo(0, 0); }, [ready]);
  const [model, setModel] = useState<MockupModel | null>(null);
  const [mockState, setMockState] = useState<"idle" | "loading" | "ready" | "none">("idle");
  const [guides, setGuides] = useState({ v: false, h: false });
  const [bg, setBg] = useState<string | null>(null);
  // 換底色時是否所有印刷面一起換（整件衣服同色）
  const [bgAll, setBgAll] = useState(true);
  const [thumbs, setThumbs] = useState<Record<string, string | null>>({});
  const [, setTick] = useState(0);
  /** 供應商排版器的設定（印刷面、刀模、效果圖貼法）；有這份資料就完全照它呈現 */
  const [hc, setHc] = useState<HcDesign | null>(null);
  const [hcState, setHcState] = useState<"loading" | "ready" | "none">("loading");
  const [hcIdx, setHcIdx] = useState(0);
  const [hcBusy, setHcBusy] = useState(false);
  const hcRef = useRef<{ hc: HcDesign; color: HcDesign["colors"][number]; idx: number } | null>(null);
  const hcJob = useRef<{ running: boolean; want: number | null }>({ running: false, want: null });
  const faceCache = useRef(new Map<string, { src: unknown; out: HTMLCanvasElement }>());

  const stageWrap = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const fabricRef = useRef<Fabric | null>(null);
  const canvasRef = useRef<Canvas | null>(null);
  const docs = useRef<Record<string, Doc>>({});
  const flats = useRef<Record<string, HTMLCanvasElement>>({});
  const mockRef = useRef<HTMLCanvasElement>(null);
  const baseImg = useRef<HTMLImageElement | null>(null);
  const modelRef = useRef<MockupModel | null>(null);
  const planRef = useRef<Placement[]>([]);
  const editItem = useRef<string | null>(null);
  const shopify = useRef<{ shop: string; variant: string; qty: number } | null>(null);
  /** 角色送禮款：只能改文字，角色圖案鎖住（parent 是原本設計款的設計稿） */
  const ipLock = useRef<{ parent: string; slug?: string; title?: string } | null>(null);
  const [locked, setLocked] = useState(false);
  /** 自動排版時順便輸出其他角度的效果圖（設計款圖庫用） */
  const wantAngles = useRef(false);
  const outputs = useRef<Record<string, Output>>({});
  const loading = useRef(false);
  const history = useRef<{ stack: string[]; index: number }>({ stack: [], index: -1 });
  const currentCode = useRef<string | null>(null);

  useEffect(() => {
    // 依版面算出排版區可用寬度（桌機為三欄，中間欄 = 內容寬 − 左右欄）
    const inner = Math.min(window.innerWidth, 1152) - 48;
    setMaxW(Math.max(260, Math.min(MAX_W, (window.innerWidth >= 1024 ? inner - 560 : inner) - 36)));
    // 從購物車「重新編輯」進來：載回原本的設計
    const sp = new URLSearchParams(window.location.search);
    // 從 Shopify 商品頁進來：排完後把設計帶回 Shopify 購物車
    const shop = (sp.get("shop") ?? "").toLowerCase();
    if (sp.get("shopify") && /^\d+$/.test(sp.get("variant") ?? "") && product.shopifyDomains.includes(shop)) {
      shopify.current = { shop, variant: sp.get("variant")!, qty: Math.max(1, Math.floor(Number(sp.get("qty")) || 1)) };
      document.documentElement.dataset.embed = "1";
      const colorName = product.colors.find((c) => c.name === sp.get("color"))?.name ?? product.colors[0]?.name ?? null;
      return setDraft({ slug: product.slug, qty: shopify.current.qty, colorName, sizeName: sp.get("size"), prints: product.defaultPrints });
    }
    // 從線上客服「我要自己調整」進來：載回客服排好的版面繼續改
    let load: string | null = null;
    try {
      // 角色送禮款只在「從設計款頁載入那份設計」時才鎖住（避免殘留的暫存鎖到一般排版）
      const raw = sessionStorage.getItem(`design-ip:${product.slug}`);
      sessionStorage.removeItem(`design-ip:${product.slug}`);
      const v = raw ? JSON.parse(raw) as { parent?: string; slug?: string; title?: string } : null;
      if (v?.parent && /^[0-9a-f]{24}$/.test(v.parent) && sessionStorage.getItem(`design-load:${product.slug}`) === v.parent) { ipLock.current = { parent: v.parent, slug: v.slug, title: v.title }; setLocked(true); }
    } catch { /* 沒有暫存 */ }
    try { load = sessionStorage.getItem(`design-load:${product.slug}`); if (load) sessionStorage.removeItem(`design-art:${product.slug}`); } catch { /* 沒有暫存 */ }
    if (load && /^[\w-]{6,40}$/.test(load)) {
      // 載入完成才清掉暫存（開發模式會執行兩次，太早清掉第二次就讀不到）
      const clear = () => { try { sessionStorage.removeItem(`design-load:${product.slug}`); } catch { /* 無妨 */ } };
      fetch(`/api/designs/${load}`)
        .then((r) => (r.ok ? r.json() : Promise.reject()))
        .then((j: { data: Record<string, { json: Doc }> }) => {
          for (const [code, d] of Object.entries(j.data)) if (d.json?.canvas) docs.current[code] = { canvas: d.json.canvas, pxPerMm: d.json.pxPerMm };
          clear();
          setDraft(loadDraft(product.slug));
        })
        .catch(() => { clear(); setDraft(loadDraft(product.slug)); });
      return;
    }
    const edit = sp.get("edit"), itemId = sp.get("item");
    const item = edit && itemId ? useCart.getState().items.find((x) => x.id === itemId && x.designId === edit && x.slug === product.slug) : null;
    if (!item) return setDraft(loadDraft(product.slug));
    fetch(`/api/designs/${edit}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((j: { data: Record<string, { json: Doc }> }) => {
        for (const [code, d] of Object.entries(j.data)) if (d.json?.canvas) docs.current[code] = { canvas: d.json.canvas, pxPerMm: d.json.pxPerMm };
        editItem.current = item.id;
        if (item.ipParent) { ipLock.current = { parent: item.ipParent, slug: item.designSlug, title: item.name }; setLocked(true); }
        setDraft({ slug: product.slug, qty: item.qty, colorName: item.colorName, sizeName: item.sizeName, prints: item.prints });
      })
      .catch(() => setDraft(loadDraft(product.slug)));
  }, [product.slug]);

  useEffect(() => {
    let off = false;
    fetch(`/api/hc-design/${encodeURIComponent(product.sku)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((j: HcDesign | null) => { if (off) return; const ok = !!j && j.colors?.some((c) => c.details.some((d) => d.parts.some((x) => x.type === 0 || x.type === 2))); setHc(ok ? j : null); setHcState(ok ? "ready" : "none"); })
      .catch(() => { if (!off) setHcState("none"); });
    return () => { off = true; };
  }, [product.sku]);

  /** 客戶在商品頁選了哪些位置 / 面積 */
  const selected = useMemo(
    () =>
      (draft?.prints ?? []).flatMap((s) => {
        const pos = product.positions.find((p) => p.code === s.positionCode);
        const area = pos?.areas.find((a) => a.code === s.areaCode);
        const method = product.methods.find((m) => m.code === s.methodCode);
        return pos && area ? [{ pos, area, method, colors: s.colors }] : [];
      }),
    [draft, product],
  );
  const cur = selected[active];
  const color = product.colors.find((c) => c.name === draft?.colorName);
  const colorHex = color?.hex ?? "#ffffff";
  /** 沒有專屬示意圖與刀模的商品：用商品照片自動產生示意圖 */
  const baseUrl = color?.image ?? product.image;
  /** 供應商資料裡對應目前顏色的那一組（先比色碼，再比順序） */
  const hcColor = useMemo(() => {
    if (!hc) return null;
    const hex = colorHex.replace("#", "").toLowerCase();
    const idx = product.colors.findIndex((c) => c.name === draft?.colorName);
    return hc.colors.find((c) => c.hex && c.hex.toLowerCase() === hex) ?? hc.colors[idx] ?? hc.colors[0] ?? null;
  }, [hc, colorHex, product.colors, draft?.colorName]);
  const hcDetails = useMemo(() => (hcColor?.details ?? []).map((d, i) => ({ d, i })).filter((x) => x.d.parts.some((p) => p.type === 0 || p.type === 2)), [hcColor]);
  const hcMode = !!hc && !!hcColor && hcDetails.length > 0;
  const auto = hcState === "none" && !!baseUrl && selected.length > 0 && selected.every((s) => !s.pos.mockupUrl && !s.pos.dielineUrl);
  const stageBg = cur?.pos.pxW ? "#ffffff" : colorHex;

  const geom = useCallback(
    (i: number) => {
      const { pos, area } = selected[i];
      const view = hc ? hc.views[product.positions.findIndex((x) => x.code === pos.code)] ?? null : null;
      if (view) {
        // 供應商的座標：整個畫面是正方形的「view」，印刷區在其中的固定位置。照這個比例排，位置才會和他們一致
        const pa = view.pa, mm = area.widthMm / pa.w, side = pa.vw * mm;
        const scale = Math.min(maxW / side, MAX_H / side);
        return { pos, area, view, scale, W: side * scale, H: side * scale, ax: pa.x * mm * scale, ay: pa.y * mm * scale, aw: pa.w * mm * scale, ah: pa.h * mm * scale };
      }
      const scale = Math.min(maxW / pos.widthMm, MAX_H / pos.heightMm);
      return { pos, area, view: null as HcDesign["views"][number] | null, scale, W: pos.widthMm * scale, H: pos.heightMm * scale, ax: area.xMm * scale, ay: area.yMm * scale, aw: area.widthMm * scale, ah: area.heightMm * scale };
    },
    [selected, maxW, hc, product.positions],
  );
  const g = cur ? geom(active) : null;
  const gRef = useRef(g);
  gRef.current = g;

  // ---------- 畫布工具 ----------
  const snapshot = () => {
    const json = canvasRef.current!.toJSON() as Record<string, unknown>;
    delete json.clipPath;
    return json;
  };

  const refreshSel = useCallback(() => {
    const canvas = canvasRef.current;
    const o = canvas?.getActiveObject();
    if (!o || !g) return setSel(null);
    if (o.isType("textbox", "i-text", "text")) {
      const tb = o as Textbox;
      setSel({
        kind: "text", text: tb.text ?? "", fontFamily: tb.fontFamily, fill: typeof tb.fill === "string" ? tb.fill : "#000000",
        pt: Math.round(((tb.fontSize * (tb.scaleY ?? 1)) / g.scale) * 2.835 * 10) / 10,
        bold: tb.fontWeight === "bold" || tb.fontWeight === 700, italic: tb.fontStyle === "italic", align: tb.textAlign,
      });
    } else if (o.isType("image")) {
      const img = o as FabricImage;
      const inches = img.getScaledWidth() / g.scale / 25.4;
      const isSvg = /\.svg($|\?)/i.test(img.getSrc());
      setSel({ kind: "image", dpi: isSvg ? 999 : Math.round(img.width / inches) });
    } else setSel({ kind: "other" });
  }, [g]);

  const hasContent = () => {
    const c = canvasRef.current;
    return !!c && (c.getObjects().length > 0 || !!c.backgroundColor);
  };
  /** 目前印刷面的設計（只裁印刷範圍） */
  const cropCanvas = useCallback(
    (i: number, max = 900) => {
      const q = geom(i);
      return canvasRef.current!.toCanvasElement(Math.min(max / 450, max / Math.max(q.aw, q.ah)), { left: q.ax, top: q.ay, width: q.aw, height: q.ah });
    },
    [geom],
  );
  /** 把各印刷面的設計貼到商品照片上 */
  const drawMock = useCallback(
    (target: HTMLCanvasElement | null, live: boolean, size = 800) => {
      const m = modelRef.current, base = baseImg.current;
      if (!target || !m || !base || !m.regions.length) return false;
      const designOf = (code: string) => (live && code === currentCode.current ? (hasContent() ? cropCanvas(activeRef.current) : null) : flats.current[code] ?? null);
      const designs = product.positions.map((pos) => designOf(pos.code));
      renderMockup(target, base, m, planRef.current, designs, size);
      return true;
    },
    [cropCanvas, product.positions],
  );

  /** 供應商相容的效果圖：把各面的設計放進他們的座標，再照他們的設定（平面四角或 3D 模型）渲染 */
  const renderHc = useCallback(
    async (live: boolean, size: number, idx?: number): Promise<HTMLCanvasElement | null> => {
      const ref = hcRef.current;
      if (!ref) return null;
      const { renderDetail, faceSquare } = await import("@/lib/hc3d");
      const det = ref.color.details[idx ?? ref.idx] ?? ref.color.details[0];
      if (!det) return null;
      const faces: Record<number, CanvasImageSource> = {};
      const tex = size >= 1200 ? 3072 : size >= 700 ? 1536 : 640;
      for (const [pi, pos] of product.positions.entries()) {
        const view = ref.hc.views[pi] ?? ref.hc.views.find((v) => v.name === pos.name);
        if (!view) continue;
        const isLive = live && pos.code === currentCode.current;
        const flat = isLive ? (hasContent() ? cropCanvas(activeRef.current) : null) : flats.current[pos.code] ?? null;
        if (!flat) continue;
        // 沒在編輯的面內容不會變，沿用上次算好的，3D 貼圖也就不必重傳
        const key = `${view.id}:${tex}`, hit = isLive ? undefined : faceCache.current.get(key);
        if (hit && hit.src === flat) { faces[view.id] = hit.out; continue; }
        const out = await faceSquare(ref.hc, view, flat, tex);
        if (!isLive) faceCache.current.set(key, { src: flat, out });
        faces[view.id] = out;
      }
      return renderDetail(det, ref.hc, faces, size, tex);
    },
    [cropCanvas, product.positions],
  );
  /** 排隊渲染：同時間只跑一張，期間有新的變更就在結束後補畫最新的 */
  const requestHc = useCallback(
    (size: number) => {
      const job = hcJob.current;
      job.want = size;
      if (job.running) return;
      job.running = true;
      (async () => {
        while (job.want !== null) {
          const sz = job.want, started = performance.now();
          job.want = null;
          try {
            const c = await renderHc(true, sz);
            const target = mockRef.current;
            if (c && target) { target.width = c.width; target.height = c.height; target.getContext("2d")!.drawImage(c, 0, 0); target.dataset.rendered = String(Date.now()); }
          } catch { /* 模型載入失敗時保留上一張 */ }
          // 讓出主執行緒給拖曳與觸控：畫一張花多久，就至少休息多久，渲染最多只佔一半的時間
          await new Promise((r) => setTimeout(r, Math.min(250, Math.max(30, performance.now() - started))));
        }
        job.running = false;
        setHcBusy(false);
      })();
    },
    [renderHc],
  );

  /** 更新某一面的平面預覽縮圖 */
  const refreshThumb = useCallback(
    (i: number) => {
      const s0 = selected[i];
      if (!s0 || !canvasRef.current) return;
      const q = geom(i);
      const url = hasContent()
        ? canvasRef.current.toDataURL({ format: "png", left: q.ax, top: q.ay, width: q.aw, height: q.ah, multiplier: Math.min(2, 520 / Math.max(q.aw, q.ah)) })
        : null;
      setThumbs((t0) => (t0[s0.pos.code] === url ? t0 : { ...t0, [s0.pos.code]: url }));
    },
    [geom, selected],
  );

  const updatePreview = useRef<ReturnType<typeof setTimeout> | null>(null);
  const schedulePreview = useCallback(() => {
    if (updatePreview.current) clearTimeout(updatePreview.current);
    updatePreview.current = setTimeout(() => {
      const c = canvasRef.current;
      if (!c) return;
      if (hcRef.current) requestHc(900);
      else if (modelRef.current) drawMock(mockRef.current, true);
      else setPreview(hasContent() ? c.toDataURL({ format: "png", multiplier: 1 }) : null);
      refreshThumb(activeRef.current);
    }, 120);
  }, [drawMock, refreshThumb, requestHc]);

  /** 拖曳、縮放、旋轉的過程中即時更新示意圖（用較小的尺寸換取流暢度） */
  const liveBusy = useRef(false);
  const livePreview = useCallback(() => {
    if (hcRef.current) return requestHc(420);
    if (liveBusy.current || !modelRef.current) return;
    liveBusy.current = true;
    requestAnimationFrame(() => {
      drawMock(mockRef.current, true, 520);
      liveBusy.current = false;
    });
  }, [drawMock, requestHc]);

  const pushHistory = useCallback(() => {
    const h = history.current;
    h.stack = h.stack.slice(0, h.index + 1);
    h.stack.push(JSON.stringify(snapshot()));
    if (h.stack.length > 40) h.stack.shift();
    h.index = h.stack.length - 1;
    setHist({ undo: h.index > 0, redo: false });
  }, []);

  const applyClip = useCallback(
    (i: number) => {
      const fabric = fabricRef.current!;
      const q = geom(i);
      canvasRef.current!.clipPath = clipFor(fabric, q);
    },
    [geom],
  );

  /** 把目前位置的內容存成 JSON 與輸出檔 */
  const capture = useCallback(
    (i: number) => {
      const canvas = canvasRef.current;
      if (!canvas || !selected[i]) return;
      const q = geom(i);
      canvas.discardActiveObject();
      const json = snapshot() as Record<string, unknown>;
      json.__ox = q.ax; json.__oy = q.ay;
      docs.current[q.pos.code] = { canvas: json, pxPerMm: q.scale };
      if (!hasContent()) {
        delete outputs.current[q.pos.code];
        delete flats.current[q.pos.code];
        return;
      }
      // 存起來的平面圖用於存檔效果圖（3D 貼圖），解析度要夠，否則整圈印刷的杯子會糊
      flats.current[q.pos.code] = cropCanvas(i, FLAT_PX);
      // 有供應商指定像素尺寸時照尺寸輸出，否則以 300 dpi 輸出
      const parts = exportPrint(canvas, q);
      outputs.current[q.pos.code] = {
        areaCode: q.area.code,
        json,
        pxPerMm: q.scale,
        print: parts.length === 1 ? parts[0] : parts,
        svg: canvas.toSVG({ viewBox: { x: q.ax, y: q.ay, width: q.aw, height: q.ah }, width: `${q.area.widthMm}mm`, height: `${q.area.heightMm}mm` }),
        flat: canvas.toDataURL({ format: "png", multiplier: Math.min(2, 1000 / Math.max(q.W, q.H)) }),
      };
    },
    [geom, selected, cropCanvas],
  );

  const loadPosition = useCallback(
    async (i: number, json?: unknown) => {
      const canvas = canvasRef.current!;
      const q = geom(i);
      loading.current = true;
      canvas.clear();
      canvas.setDimensions({ width: q.W, height: q.H });
      const doc: Doc | undefined = json ? { canvas: json, pxPerMm: q.scale } : docs.current[q.pos.code];
      if (doc) {
        await canvas.loadFromJSON(doc.canvas as Record<string, unknown>);
        // 存檔裡的文字用到的字型要先載入（尤其中文），否則畫面與輸出的印刷檔會變成預設字型
        await loadFontsFor(canvas.getObjects() as never);
        canvas.getObjects().forEach((o) => { if ("initDimensions" in o && typeof (o as Textbox).initDimensions === "function") { (o as Textbox).set({ objectCaching: false, dirty: true }); (o as Textbox).initDimensions(); } });
        // 設計是在不同畫面大小下存的：等比例換算到目前的畫布
        const k = q.scale / doc.pxPerMm;
        if (Math.abs(k - 1) > 1e-3) {
          canvas.getObjects().forEach((o) => { o.set({ left: o.left * k, top: o.top * k, scaleX: o.scaleX * k, scaleY: o.scaleY * k }); o.setCoords(); });
        }
        // 印刷區在畫布上的位置可能和存檔時不同（例如改成供應商的座標後），把內容移到新的位置
        const o0 = docOrigin(doc.canvas);
        const dx = q.ax - o0.x * k, dy = q.ay - o0.y * k;
        if (Math.abs(dx) > 0.01 || Math.abs(dy) > 0.01) canvas.getObjects().forEach((o) => { o.set({ left: o.left + dx, top: o.top + dy }); o.setCoords(); });
      }
      // 角色送禮款：圖案鎖住不能選、不能動，只能改文字
      if (ipLock.current) canvas.getObjects().forEach((o) => { if (!o.isType("textbox", "i-text", "text")) o.set({ selectable: false, evented: false, hoverCursor: "default" }); });
      applyClip(i);
      canvas.requestRenderAll();
      loading.current = false;
      currentCode.current = q.pos.code;
      setSel(null);
      setBg(typeof canvas.backgroundColor === "string" && canvas.backgroundColor ? canvas.backgroundColor : null);
      setTick((n) => n + 1);
      schedulePreview();
    },
    [geom, applyClip, schedulePreview],
  );

  // ---------- 商品照片 → 示意圖模型 ----------
  useEffect(() => {
    if (!auto || !baseUrl) return;
    let cancelled = false;
    setMockState("loading");
    loadImg(baseUrl, true)
      .then((img) => {
        if (cancelled) return;
        const m = analyze(img);
        baseImg.current = img;
        modelRef.current = m.regions.length ? m : null;
        planRef.current = planMockup(product.positions.map((x) => x.name), m.regions);
        setModel(modelRef.current);
        setMockState(m.regions.length ? "ready" : "none");
      })
      .catch(() => { if (!cancelled) setMockState("none"); });
    return () => { cancelled = true; };
  }, [auto, baseUrl, product.positions]);
  useEffect(() => { if (model && ready) drawMock(mockRef.current, true); }, [model, ready, drawMock]);
  useEffect(() => {
    if (!hcMode || !hc || !hcColor) { hcRef.current = null; return; }
    const idx = hcColor.details[hcIdx]?.parts.some((p) => p.type === 0 || p.type === 2) ? hcIdx : hcDetails.find((x) => x.d.master)?.i ?? hcDetails[0].i;
    if (idx !== hcIdx) { setHcIdx(idx); return; }
    hcRef.current = { hc, color: hcColor, idx };
    if (ready) { setHcBusy(true); requestHc(900); }
  }, [hcMode, hc, hcColor, hcIdx, hcDetails, ready, requestHc]);
  // 切到另一個印刷面時，如果目前這張效果圖看不到那一面（例如後片），自動換成看得到的那張
  useEffect(() => {
    if (!hcMode || !hc || !cur) return;
    const view = hc.views[product.positions.findIndex((x) => x.code === cur.pos.code)];
    if (!view) return;
    const shows = (d: HcDesign["colors"][number]["details"][number]) => d.parts.some((p) => (p.type === 0 && p.view === view.id) || (p.type === 2 && (p.d3?.uv ?? []).some((u: { faces: { v: number }[] }) => u.faces.some((f) => f.v === view.id))));
    setHcIdx((now) => {
      const d = hcColor?.details[now];
      if (d && shows(d)) return now;
      return hcDetails.find((x) => shows(x.d))?.i ?? now;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, hcMode]);

  // ---------- 初始化 fabric ----------
  /** 不切換畫面，直接把某一面存檔的內容算出預覽與輸出檔（重新編輯時的其他面、整件換底色時都用這個） */
  /** light：只算示意圖用的小圖（換底色時用，避免畫面卡住），完整的印刷檔留到儲存時再算 */
  const pendingFull = useRef(new Set<string>());
  const bakeFace = async (i: number, light = false) => {
    const fabric = fabricRef.current;
    const q = geom(i), doc = docs.current[q.pos.code];
    if (!fabric || !doc || !((doc.canvas as { objects?: unknown[] }).objects?.length || (doc.canvas as { background?: string }).background)) return;
    const sc = new fabric.StaticCanvas(undefined, { width: q.W, height: q.H });
    await sc.loadFromJSON(doc.canvas as Record<string, unknown>);
    await loadFontsFor(sc.getObjects() as never);
    sc.getObjects().forEach((o) => { if ("initDimensions" in o && typeof (o as Textbox).initDimensions === "function") { (o as Textbox).set({ objectCaching: false, dirty: true }); (o as Textbox).initDimensions(); } });
    const k = q.scale / doc.pxPerMm;
    if (Math.abs(k - 1) > 1e-3) sc.getObjects().forEach((o) => { o.set({ left: o.left * k, top: o.top * k, scaleX: o.scaleX * k, scaleY: o.scaleY * k }); o.setCoords(); });
    const o0 = docOrigin(doc.canvas);
    const dx = q.ax - o0.x * k, dy = q.ay - o0.y * k;
    if (Math.abs(dx) > 0.01 || Math.abs(dy) > 0.01) sc.getObjects().forEach((o) => { o.set({ left: o.left + dx, top: o.top + dy }); o.setCoords(); });
    sc.clipPath = clipFor(fabric, q);
    sc.renderAll();
    const json = sc.toJSON() as Record<string, unknown>;
    delete json.clipPath;
    json.__ox = q.ax; json.__oy = q.ay;
    docs.current[q.pos.code] = { canvas: json, pxPerMm: q.scale };
    const crop = { left: q.ax, top: q.ay, width: q.aw, height: q.ah };
    if (light) pendingFull.current.add(q.pos.code);
    else {
      pendingFull.current.delete(q.pos.code);
      const parts = exportPrint(sc, q);
      outputs.current[q.pos.code] = {
        areaCode: q.area.code, json, pxPerMm: q.scale,
        print: parts.length === 1 ? parts[0] : parts,
        svg: sc.toSVG({ viewBox: { x: q.ax, y: q.ay, width: q.aw, height: q.ah }, width: `${q.area.widthMm}mm`, height: `${q.area.heightMm}mm` }),
        flat: sc.toDataURL({ format: "png", multiplier: Math.min(2, 1000 / Math.max(q.W, q.H)) }),
      };
    }
    flats.current[q.pos.code] = sc.toCanvasElement(Math.min(FLAT_PX / 450, FLAT_PX / Math.max(q.aw, q.ah)), crop);
    const thumb = sc.toDataURL({ format: "png", ...crop, multiplier: Math.min(2, 520 / Math.max(q.aw, q.ah)) });
    setThumbs((t0) => ({ ...t0, [q.pos.code]: thumb }));
    sc.dispose();
  };

  useEffect(() => {
    if (hcState === "loading" || !selected.length || !host.current || canvasRef.current) return;
    let disposed = false;
    (async () => {
      const fabric = await import("fabric");
      if (disposed || !host.current) return;
      fabricRef.current = fabric;
      const el = document.createElement("canvas");
      host.current.appendChild(el);
      const canvas = new fabric.Canvas(el, { preserveObjectStacking: true, controlsAboveOverlay: true, selection: true });
      fabric.FabricObject.ownDefaults.cornerColor = "#111111";
      fabric.FabricObject.ownDefaults.borderColor = "#111111";
      fabric.FabricObject.ownDefaults.cornerStyle = "circle";
      fabric.FabricObject.ownDefaults.transparentCorners = false;
      canvasRef.current = canvas;
      await loadPosition(0);
      history.current = { stack: [JSON.stringify(snapshot())], index: 0 };
      // 重新編輯：把其他面原本的設計也先算出預覽與輸出檔，沒點開的面才不會在儲存時遺失
      for (let i = 1; i < selected.length; i++) await bakeFace(i);
      (window as unknown as { __designer?: Canvas }).__designer = canvas;
      setReady(true);
      Promise.all(FONTS.slice(0, 2).map((f) => document.fonts.load(`16px "${f.v}"`))).then(() => canvas.requestRenderAll(), () => {});
    })();
    return () => {
      disposed = true;
      canvasRef.current?.dispose();
      canvasRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected.length > 0, hcState !== "loading"]);

  // 事件綁定（依賴目前位置的幾何）
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !ready) return;
    const changed = () => {
      if (loading.current) return;
      pushHistory();
      schedulePreview();
      refreshSel();
      setTick((n) => n + 1);
    };
    // 拖曳時靠近印刷範圍中心會自動吸附並顯示參考線
    const moving = (e: { target: FabricObject }) => {
      const fabric = fabricRef.current, q = gRef.current, o = e.target;
      if (!fabric || !q || !o) return;
      const c = o.getCenterPoint(), cx = q.ax + q.aw / 2, cy = q.ay + q.ah / 2;
      const v = Math.abs(c.x - cx) < 6, h = Math.abs(c.y - cy) < 6;
      if (v || h) o.setPositionByOrigin(new fabric.Point(v ? cx : c.x, h ? cy : c.y), "center", "center");
      setGuides((g0) => (g0.v === v && g0.h === h ? g0 : { v, h }));
    };
    const offs = [
      canvas.on("object:added", changed),
      canvas.on("object:removed", changed),
      canvas.on("object:modified", changed),
      canvas.on("object:moving", moving as never),
      canvas.on("object:moving", livePreview),
      canvas.on("object:scaling", livePreview),
      canvas.on("object:rotating", livePreview),
      canvas.on("object:resizing", livePreview),
      canvas.on("text:changed", livePreview),
      canvas.on("mouse:up", () => setGuides({ v: false, h: false })),
      canvas.on("text:changed", () => schedulePreview()),
      canvas.on("selection:created", refreshSel),
      canvas.on("selection:updated", refreshSel),
      canvas.on("selection:cleared", refreshSel),
    ];
    return () => offs.forEach((off) => off());
  }, [ready, pushHistory, schedulePreview, refreshSel, livePreview]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      const o = canvasRef.current?.getActiveObject() as (FabricObject & { isEditing?: boolean }) | undefined;
      if (o?.isEditing) return;
      if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); act("delete"); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); travel(e.shiftKey ? 1 : -1); }
      else if (o && e.key.startsWith("Arrow")) {
        e.preventDefault();
        const d = e.shiftKey ? 10 : 1;
        o.set({ left: o.left + (e.key === "ArrowLeft" ? -d : e.key === "ArrowRight" ? d : 0), top: o.top + (e.key === "ArrowUp" ? -d : e.key === "ArrowDown" ? d : 0) });
        o.setCoords();
        canvasRef.current!.requestRenderAll();
        canvasRef.current!.fire("object:modified", { target: o } as never);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // 雙指縮放與旋轉（觸控裝置）
  useEffect(() => {
    if (!ready) return;
    const stage = host.current;
    let start: { dist: number; ang: number; sx: number; sy: number; rot: number; o: FabricObject } | null = null;
    const measure = (e: TouchEvent) => {
      const [a, b] = [e.touches[0], e.touches[1]];
      return { dist: Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY), ang: (Math.atan2(b.clientY - a.clientY, b.clientX - a.clientX) * 180) / Math.PI };
    };
    const onStart = (e: TouchEvent) => {
      const canvas = canvasRef.current;
      const o = canvas?.getActiveObject() as (FabricObject & { isEditing?: boolean }) | undefined;
      if (e.touches.length !== 2 || !o || o.isEditing || !stage?.contains(e.target as Node)) return;
      const m = measure(e);
      if (m.dist > 0) start = { ...m, sx: o.scaleX, sy: o.scaleY, rot: o.angle, o };
    };
    const onMove = (e: TouchEvent) => {
      if (!start || e.touches.length !== 2) return;
      // 攔下事件，避免畫布把它當成單指拖曳
      e.preventDefault();
      e.stopPropagation();
      const fabric = fabricRef.current!, canvas = canvasRef.current!, { o } = start;
      const m = measure(e), k = Math.max(0.05, m.dist / start.dist), c = o.getCenterPoint();
      o.set({ scaleX: start.sx * k, scaleY: start.sy * k });
      o.rotate(start.rot + (m.ang - start.ang));
      o.setPositionByOrigin(new fabric.Point(c.x, c.y), "center", "center");
      o.setCoords();
      canvas.requestRenderAll();
    };
    const onEnd = () => {
      if (!start) return;
      const { o } = start;
      start = null;
      // 畫布會把「手指放開」當成點了一下文字而進入打字模式：手勢結束後退出
      setTimeout(() => {
        const tb = o as FabricObject & { isEditing?: boolean; exitEditing?: () => void };
        if (tb.isEditing) tb.exitEditing?.();
        canvasRef.current?.requestRenderAll();
        canvasRef.current?.fire("object:modified", { target: o } as never);
      }, 0);
    };
    window.addEventListener("touchstart", onStart, { capture: true, passive: true });
    window.addEventListener("touchmove", onMove, { capture: true, passive: false });
    window.addEventListener("touchend", onEnd, { capture: true });
    window.addEventListener("touchcancel", onEnd, { capture: true });
    return () => {
      window.removeEventListener("touchstart", onStart, { capture: true });
      window.removeEventListener("touchmove", onMove, { capture: true });
      window.removeEventListener("touchend", onEnd, { capture: true });
      window.removeEventListener("touchcancel", onEnd, { capture: true });
    };
  }, [ready]);

  async function switchTo(i: number) {
    if (i === active || !canvasRef.current) return;
    capture(active);
    setActive(i);
    await loadPosition(i);
    history.current = { stack: [JSON.stringify(snapshot())], index: 0 };
    setHist({ undo: false, redo: false });
  }

  async function travel(dir: 1 | -1) {
    const h = history.current;
    const next = h.index + dir;
    if (next < 0 || next >= h.stack.length) return;
    h.index = next;
    await loadPosition(active, JSON.parse(h.stack[next]));
    setHist({ undo: h.index > 0, redo: h.index < h.stack.length - 1 });
  }

  // ---------- 動作 ----------
  /** 加一段文字；content 沒給就用預設文字。slot：放在印刷範圍的垂直位置（中心比例 y、高度比例 h） */
  function addText(content?: string, slot: { y: number; h: number } = { y: 0.5, h: 1 }, geo?: ReturnType<typeof geom>, style: { font?: string; color?: string; size?: number; width?: number; bold?: boolean; x?: number } = {}) {
    const fabric = fabricRef.current, canvas = canvasRef.current, g = geo ?? gRef.current;
    if (!fabric || !canvas || !g) return;
    const text = content || t.designer.defaultText;
    const w = style.width ?? 0.9;
    const auto = Math.max(12, Math.min(g.ah * slot.h * 0.18 * (slot.h < 1 ? 3 : 1), g.aw * 0.14, content ? (g.aw * w) / Math.max(2, text.length * 0.62) : Infinity));
    // size：字高佔印刷範圍高度的比例（0.02~0.5）；沒指定就依文字長度自動
    const fontSize = style.size ? Math.max(8, g.ah * style.size) : auto;
    const font = FONTS.some((f) => f.v === style.font) ? style.font! : FONTS[0].v;
    const tb = new fabric.Textbox(text, {
      left: g.ax + g.aw * (style.x ?? 0.5), top: g.ay + g.ah * slot.y, originX: "center", originY: "center", width: content ? g.aw * w : Math.min(g.aw * w, fontSize * 6),
      // 文字不用物件快取：字型晚一點載入時，快取的舊圖（預設字型）會被用在示意圖上
      objectCaching: false,
      fontSize, fontFamily: font, fontWeight: style.bold ? "bold" : "normal",
      fill: style.color && /^#[0-9a-f]{6}$/i.test(style.color) ? style.color : isDark((typeof canvas.backgroundColor === "string" && canvas.backgroundColor) || bg || stageBg) ? "#ffffff" : "#1f1e1b", textAlign: "center",
    });
    canvas.add(tb);
    canvas.setActiveObject(tb);
    canvas.requestRenderAll();
    refreshSel();
  }

  // 從線上客服帶過來的設計：設計器準備好後自動放到印刷面上（只放一次）。
  // 客戶在客服按了「幫我排版並加入購物車」時（design-auto），再自動加上文字、存檔、加入購物車並前往結帳
  const artPlaced = useRef(false);
  /** 最後一次存檔失敗的原因（回報給線上客服） */
  const saveErr = useRef<string | null>(null);
  /** 在線上客服的隱藏排版框裡執行時，把結果傳回聊天視窗（同網域） */
  const chatPost = (msg: Record<string, unknown>) => { try { if (window.parent !== window) window.parent.postMessage(msg, window.location.origin); } catch { /* 不在框裡 */ } };
  const [autoMsg, setAutoMsg] = useState<string | null>(null);
  useEffect(() => {
    if (!ready || !g || artPlaced.current) return;
    artPlaced.current = true;
    type TextSpec = { text: string; font?: string; color?: string; x?: number; y?: number; size?: number; width?: number; bold?: boolean };
    type Face = { code: string; art?: string; text?: string; tc?: string; bg?: string | null; fit?: string | null; pos?: string; size?: number; texts?: TextSpec[] };
    let art: string | null = null, auto: { text?: string; chat?: boolean; bg?: string | null; fit?: string | null; faces?: Face[]; angles?: boolean } | null = null;
    try {
      art = sessionStorage.getItem(`design-art:${product.slug}`); sessionStorage.removeItem(`design-art:${product.slug}`);
      auto = JSON.parse(sessionStorage.getItem(`design-auto:${product.slug}`) ?? "null"); sessionStorage.removeItem(`design-auto:${product.slug}`);
    } catch { /* 沒有暫存 */ }
    const okUrl = (u?: string | null): u is string => !!u && /^\/files\/uploads\/[A-Za-z0-9_-]+\.(?:png|jpe?g|webp)$/.test(u);
    if (!auto) { if (okUrl(art)) placeImage(art).catch(() => {}); return; }
    wantAngles.current = auto.angles === true;
    // 每一面各自排（例如 A面放 Logo、B面放文字）；舊格式只有一面
    const faces: Face[] = auto.faces?.length ? auto.faces : [{ code: selected[0]?.pos.code ?? "", art: okUrl(art) ? art : undefined, text: auto.text, bg: auto.bg, fit: auto.fit }];
    setAutoMsg(t.chat.autoRunning);
    if (auto.chat) chatPost({ type: "kindmark-layout-stage", stage: "designer" });
    (async () => {
      try {
        const canvas = canvasRef.current!;
        let cur = active;
        for (const f of faces) {
          const i = selected.findIndex((x) => x.pos.code === f.code);
          if (i < 0) continue;
          if (i !== cur) { capture(cur); setActive(i); await loadPosition(i); cur = i; }
          const q = geom(i);
          if (f.bg && /^#[0-9a-f]{6}$/i.test(f.bg)) { canvas.backgroundColor = f.bg; setBg(f.bg); }
          const text = f.text?.trim().slice(0, 40) ?? "";
          // 放的位置與大小：可指定 top / bottom / left / right；細長的印刷範圍（例如圍巾）預設放在下段，
          // 戴起來垂在前面才看得到（正中間會在脖子後面）
          const tall = !!q && q.ah / q.aw > 1.8;
          const pos = f.pos ?? (tall ? "bottom" : "center");
          const size = f.size && f.size >= 10 && f.size <= 100 ? f.size / 100 : 0.8;
          const cy = pos === "top" ? (tall ? 0.2 : 0.3) : pos === "bottom" ? (tall ? 0.8 : 0.7) : 0.5;
          const cx = pos === "left" ? 0.3 : pos === "right" ? 0.7 : 0.5;
          const band = tall && pos !== "center" ? 0.3 : 1;
          if (okUrl(f.art)) await placeImage(f.art, text ? { y: cy - 0.1 * band, h: 0.68 * band, x: cx, w: size } : { y: cy, h: band * (pos === "center" ? 1 : 0.8), x: cx, w: size }, q, f.fit === "cover" && !text);
          if (text) addText(text, okUrl(f.art) ? { y: cy + 0.37 * band, h: 0.2 * band } : { y: cy, h: band }, q, f.tc && /^#[0-9a-f]{6}$/i.test(f.tc) ? { color: f.tc } : undefined);
          // 設計款的可改文字：每段文字有自己的字型、顏色、位置與大小（存成可編輯的文字物件，客戶可以改字）
          for (const x of f.texts ?? []) {
            if (!x.text?.trim()) continue;
            await loadFont(x.font ?? FONTS[0].v, x.text);
            addText(x.text.slice(0, 60), { y: x.y ?? 0.5, h: 0.2 }, q, { font: x.font, color: x.color, size: x.size, width: x.width, bold: x.bold, x: x.x });
          }
          canvas.discardActiveObject();
          canvas.requestRenderAll();
          capture(i);
        }
        // 回到第一面再存檔（存檔會以目前這一面為準重新擷取）
        if (cur !== 0 && selected.length) { setActive(0); await loadPosition(0); cur = 0; }
        // 等所有字型（含中文分段字檔）下載完、重畫一次再存，示意圖與印刷檔才會是選定的字體
        await document.fonts.ready;
        await loadFontsFor(canvasRef.current!.getObjects() as never);
        canvasRef.current!.getObjects().forEach((o) => { if ("initDimensions" in o) (o as Textbox).set({ dirty: true }); });
        canvasRef.current!.requestRenderAll();
        await new Promise((r) => setTimeout(r, 1500));
        capture(cur);
        setAutoMsg(t.chat.autoDone);
        if (auto.chat) chatPost({ type: "kindmark-layout-stage", stage: "saving" });
        // 線上客服在背景排版（chat）：存好後把設計交回聊天視窗給客戶確認；
        // 一般自動流程：成功會直接跳到結帳頁；失敗就收起提示，讓客戶看到錯誤訊息並可手動調整
        if (!(await save(auto.chat ? "chat" : "/checkout"))) { setAutoMsg(null); if (auto.chat) chatPost({ type: "kindmark-layout", ok: false, reason: saveErr.current ?? "save failed" }); }
      } catch (e) {
        setAutoMsg(null);
        if (auto.chat) chatPost({ type: "kindmark-layout", ok: false, reason: (e as Error)?.message ?? "error" });
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, !!g, product.slug]);

  /** 把一張圖（上傳的或 AI 生成的）放到目前印刷面的正中間 */
  async function placeImage(url: string, slot: { y: number; h: number; x?: number; w?: number } = { y: 0.5, h: 0.8 }, geo?: ReturnType<typeof geom>, cover = false) {
    const fabric = fabricRef.current, canvas = canvasRef.current, g = geo ?? gRef.current;
    if (!fabric || !canvas || !g) return;
    const img = await fabric.FabricImage.fromURL(url);
    const w = img.width || 300, h = img.height || 300;
    // cover：鋪滿整個印刷範圍；否則放在範圍內 80%
    const s = cover ? Math.max(g.aw / w, g.ah / h) : Math.min((g.aw * (slot.w ?? 0.8)) / w, (g.ah * slot.h) / h);
    img.set({ left: g.ax + g.aw * (cover ? 0.5 : slot.x ?? 0.5), top: g.ay + (cover ? g.ah / 2 : g.ah * slot.y), originX: "center", originY: "center", scaleX: s, scaleY: s });
    canvas.add(img);
    canvas.setActiveObject(img);
    canvas.requestRenderAll();
    refreshSel();
  }

  /** AI 設計：功能有開才顯示按鈕；目前選取的若是上傳的圖片，可以直接拿來換風格 */
  // Meta 像素：開啟排版頁送一次 CustomizeProduct
  useEffect(() => { metaTrack("CustomizeProduct", { content_ids: [product.sku], content_type: "product" }); }, [product.sku]);
  const [aiOn, setAiOn] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  useEffect(() => { fetch("/api/ai-image").then((r) => r.json()).then((j) => setAiOn(!!j.enabled)).catch(() => {}); }, []);
  const selectedUploadUrl = (() => {
    const o = canvasRef.current?.getActiveObject() as { type?: string; getSrc?: () => string } | undefined;
    const src = o && typeof o.getSrc === "function" ? o.getSrc() : "";
    // 一律用站內路徑（畫布上的網址可能是完整網址）
    try { const u = new URL(src, window.location.href); return /^\/files\/uploads\//.test(u.pathname) ? u.pathname : null; } catch { return null; }
  })();

  /** 自動去掉白底的圖：去背後網址 → 原圖網址（給「復原白底」用） */
  const originals = useRef(new Map<string, string>());
  const [bgNotice, setBgNotice] = useState(false);
  /** 把選取的圖片換成另一張（位置、大小、角度保留） */
  async function replaceSelected(url: string) {
    const fabric = fabricRef.current, canvas = canvasRef.current;
    const o = canvas?.getActiveObject() as FabricImage | undefined;
    if (!fabric || !canvas || !o) return;
    const img = await fabric.FabricImage.fromURL(url);
    const w = o.getScaledWidth(), h = o.getScaledHeight(), c = o.getCenterPoint();
    const k = Math.min(w / (img.width || 1), h / (img.height || 1));
    img.set({ originX: "center", originY: "center", left: c.x, top: c.y, scaleX: k, scaleY: k, angle: o.angle ?? 0, flipX: o.flipX, flipY: o.flipY });
    const at = canvas.getObjects().indexOf(o);
    canvas.remove(o);
    canvas.insertAt(Math.max(0, at), img);
    canvas.setActiveObject(img);
    canvas.requestRenderAll();
    canvas.fire("object:modified", { target: img } as never);
  }
  async function restoreWhite() {
    const src = selectedUploadUrl && originals.current.get(selectedUploadUrl);
    if (!src) return;
    await replaceSelected(src);
    setBgNotice(false);
  }

  /** 去背：把選取的圖片送去 AI 去背，換成透明背景的 PNG（位置、大小、角度保留） */
  const [cutBusy, setCutBusy] = useState(false);
  async function cutoutSelected() {
    const fabric = fabricRef.current, canvas = canvasRef.current;
    const o = canvas?.getActiveObject() as FabricImage | undefined;
    if (!fabric || !canvas || !o || !selectedUploadUrl || cutBusy) return;
    setCutBusy(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.set("mode", "cutout");
      fd.set("imageUrl", selectedUploadUrl);
      const res = await fetch("/api/ai-image", { method: "POST", body: fd });
      const json = (await res.json().catch(() => null)) as { url?: string; error?: string } | null;
      if (!res.ok || !json?.url) throw new Error(json?.error || t.designer.cutoutFailed);
      await replaceSelected(json.url);
      metaTrack("AIDesignGenerate", { style: "去背", mode: "cutout" }, undefined, true);
    } catch (e) {
      setError((e as Error).message || t.designer.cutoutFailed);
    } finally {
      setCutBusy(false);
    }
  }

  async function addImage(file: File | undefined) {
    const fabric = fabricRef.current, canvas = canvasRef.current;
    if (ipLock.current) return;
    if (!file || !fabric || !canvas || !g) return;
    setBusy(t.product.uploading);
    setError(null);
    try {
      const fd = new FormData();
      fd.set("kind", "image");
      fd.set("file", file);
      const res = await fetch("/api/uploads", { method: "POST", body: fd });
      // 伺服器出錯時回應可能不是 JSON（Safari 會丟出看不懂的英文錯誤），統一換成看得懂的訊息
      const json = (await res.json().catch(() => null)) as { url?: string; error?: string; original?: string } | null;
      if (!res.ok || !json?.url) throw new Error(json?.error || t.designer.uploadFailed);
      if (json.original) originals.current.set(json.url, json.original);
      await placeImage(json.url);
      setBgNotice(!!json.original);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  async function act(kind: "delete" | "duplicate" | "forward" | "backward" | "centerH" | "centerV" | "fit" | "cover" | "flipH" | "flipV") {
    const canvas = canvasRef.current;
    const o = canvas?.getActiveObject();
    if (!canvas || !o || !g) return;
    const center = o.getCenterPoint();
    const fabric = fabricRef.current!;
    switch (kind) {
      case "delete":
        canvas.getActiveObjects().forEach((x) => canvas.remove(x));
        canvas.discardActiveObject();
        break;
      case "duplicate": {
        const copy = await o.clone();
        copy.set({ left: (o.left ?? 0) + 12, top: (o.top ?? 0) + 12 });
        canvas.add(copy);
        canvas.setActiveObject(copy);
        break;
      }
      case "forward": canvas.bringObjectForward(o); break;
      case "backward": canvas.sendObjectBackwards(o); break;
      case "centerH": o.setPositionByOrigin(new fabric.Point(g.ax + g.aw / 2, center.y), "center", "center"); break;
      case "centerV": o.setPositionByOrigin(new fabric.Point(center.x, g.ay + g.ah / 2), "center", "center"); break;
      case "flipH": o.set("flipX", !o.flipX); break;
      case "flipV": o.set("flipY", !o.flipY); break;
      case "fit":
      case "cover": {
        const k = (kind === "fit" ? Math.min : Math.max)(g.aw / o.getScaledWidth(), g.ah / o.getScaledHeight());
        o.set({ scaleX: (o.scaleX ?? 1) * k, scaleY: (o.scaleY ?? 1) * k });
        o.setPositionByOrigin(new fabric.Point(g.ax + g.aw / 2, g.ay + g.ah / 2), "center", "center");
        break;
      }
    }
    o.setCoords();
    canvas.requestRenderAll();
    if (kind !== "delete" && kind !== "duplicate") canvas.fire("object:modified", { target: o } as never);
  }

  /** 整件換底色：其他印刷面也套用同一個底色（拖曳選色時會連續觸發，所以稍等一下再算） */
  const bgTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bgRun = useRef(0);
  function spreadBackground(value: string | null) {
    if (bgTimer.current) clearTimeout(bgTimer.current);
    const run = ++bgRun.current;
    bgTimer.current = setTimeout(async () => {
      const fabric = fabricRef.current;
      if (!fabric) return;
      for (let i = 0; i < selected.length; i++) {
        // 又選了新的顏色就放棄這一輪，交給新的那一輪
        if (run !== bgRun.current) return;
        if (i === activeRef.current) continue;
        const q = geom(i), code = q.pos.code;
        const doc = docs.current[code] ?? { canvas: { version: fabric.version, objects: [], __ox: q.ax, __oy: q.ay } as Record<string, unknown>, pxPerMm: q.scale };
        const cv = doc.canvas as { objects?: unknown[]; background?: string };
        if (value) cv.background = value; else delete cv.background;
        docs.current[code] = doc;
        if (value || cv.objects?.length) {
          await bakeFace(i, true);
          // 讓出主執行緒，連續算好幾個面時畫面才不會凍住
          await new Promise((r) => setTimeout(r, 0));
        }
        else {
          delete outputs.current[code];
          delete flats.current[code];
          pendingFull.current.delete(code);
          setThumbs((t0) => ({ ...t0, [code]: null }));
        }
      }
      schedulePreview();
    }, 400);
  }

  function setBackground(value: string | null) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.backgroundColor = value ?? "";
    setBg(value);
    canvas.requestRenderAll();
    pushHistory();
    schedulePreview();
    if (bgAll && selected.length > 1) spreadBackground(value);
  }

  function pick(o: FabricObject) {
    const canvas = canvasRef.current!;
    canvas.setActiveObject(o);
    canvas.requestRenderAll();
    refreshSel();
  }

  function toggleVisible(o: FabricObject) {
    const canvas = canvasRef.current!;
    o.set("visible", !o.visible);
    if (!o.visible) canvas.discardActiveObject();
    canvas.requestRenderAll();
    canvas.fire("object:modified", { target: o } as never);
  }

  function setText(patch: Partial<{ text: string; fontFamily: string; fill: string; bold: boolean; italic: boolean; align: string; pt: number }>) {
    const canvas = canvasRef.current;
    const o = canvas?.getActiveObject() as Textbox | undefined;
    if (!canvas || !o || !g) return;
    if (patch.text !== undefined) {
      // 從輸入框改字（手機在畫布上雙擊不會跳出鍵盤）：先結束畫布上的編輯狀態再換內容
      if (o.isEditing) o.exitEditing();
      o.set("text", patch.text);
      o.initDimensions();
      setSel((x) => (x && x.kind === "text" ? { ...x, text: patch.text! } : x));
    }
    if (patch.fontFamily) o.set("fontFamily", patch.fontFamily);
    if (patch.fill) o.set("fill", patch.fill);
    if (patch.bold !== undefined) o.set("fontWeight", patch.bold ? "bold" : "normal");
    if (patch.italic !== undefined) o.set("fontStyle", patch.italic ? "italic" : "normal");
    if (patch.align) o.set("textAlign", patch.align);
    if (patch.pt && patch.pt > 0) o.set("fontSize", ((patch.pt / 2.835) * g.scale) / (o.scaleY ?? 1));
    o.setCoords();
    const done = () => { canvas.requestRenderAll(); canvas.fire("object:modified", { target: o } as never); };
    if (patch.fontFamily || (patch.text !== undefined && o.fontFamily)) loadFont(patch.fontFamily ?? o.fontFamily, o.text || " ").then(() => { o.set({ objectCaching: false, dirty: true }); o.initDimensions(); done(); }, done);
    else done();
  }

  /** 把排版結果合成到示意圖（或刀模）上，供購物車與後台預覽 */
  async function composite(i: number, flat: string): Promise<string> {
    const { pos } = selected[i];
    const c = document.createElement("canvas");
    if (hcRef.current) {
      // 存檔用：優先用這一面有出現的效果圖
      const ref = hcRef.current, view = ref.hc.views[product.positions.findIndex((x) => x.code === pos.code)];
      const { detailViews } = await import("@/lib/hc3d");
      // 每一面用哪一張效果圖：目前那張看得到就用它，否則找看得到這一面的那張
      const detailFor = (code: string) => {
        const v = ref.hc.views[product.positions.findIndex((x) => x.code === code)];
        if (!v) return -1;
        if (detailViews(ref.color.details[ref.idx]).includes(v.id)) return ref.idx;
        return ref.color.details.findIndex((d) => detailViews(d).includes(v.id));
      };
      const idx = view ? detailFor(pos.code) : -1;
      // 這張效果圖已經用在前面的面（例如鑰匙圈正反面共用一張、只看得到正面）或根本沒有：改用這一面自己的平面示意，避免兩面看起來一樣
      const shared = selected.slice(0, i).some((s0) => detailFor(s0.pos.code) === idx);
      if (idx >= 0 && !shared) {
        // 商品頁大圖在手機高解析螢幕會放大 2–3 倍：存檔的效果圖用 1600px
        const out = await renderHc(false, MOCK_PX, idx).catch(() => null);
        if (out) return out.toDataURL("image/jpeg", 0.9);
      }
    }
    if (auto && drawMock(c, false, MOCK_PX)) return c.toDataURL("image/jpeg", 0.88);
    const ctx = c.getContext("2d")!;
    const design = await loadImg(flat);
    if (pos.mockupUrl) {
      const base = await loadImg(pos.mockupUrl);
      const ratio = (base.naturalHeight || 800) / (base.naturalWidth || 800);
      c.width = MOCK_PX;
      c.height = Math.round(MOCK_PX * ratio);
      ctx.drawImage(base, 0, 0, c.width, c.height);
      ctx.drawImage(design, pos.mockupX * c.width, pos.mockupY * c.height, pos.mockupW * c.width, pos.mockupH * c.height);
    } else {
      c.width = MOCK_PX;
      c.height = Math.round((MOCK_PX * pos.heightMm) / pos.widthMm);
      ctx.fillStyle = stageBg;
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(design, 0, 0, c.width, c.height);
      if (pos.dielineUrl) ctx.drawImage(await loadImg(pos.dielineUrl), 0, 0, c.width, c.height);
    }
    return c.toDataURL("image/jpeg", 0.88);
  }

  async function save(next: "/cart" | "/checkout" | "chat" = "/cart") {
    if (!draft || !canvasRef.current) return;
    setError(null);
    capture(active);
    if (!Object.keys(outputs.current).length && !pendingFull.current.size) { saveErr.current = "empty design"; return setError(t.designer.empty); }
    setBusy(t.designer.saving);
    try {
      // 換底色時只先算了小圖的面，這裡補算完整的印刷檔
      for (const [i, s0] of selected.entries()) if (i !== active && pendingFull.current.has(s0.pos.code)) await bakeFace(i);
      pendingFull.current.delete(selected[active]?.pos.code ?? "");
      if (!Object.keys(outputs.current).length) { setBusy(null); { saveErr.current = "empty design"; return setError(t.designer.empty); } }
      const positions: Record<string, Omit<Output, "flat"> & { mockup: string }> = {};
      let previewImg: string | null = null;
      for (const [i, s] of selected.entries()) {
        const out = outputs.current[s.pos.code];
        if (!out) continue;
        const { flat, ...rest } = out;
        const mockup = await composite(i, flat);
        previewImg ??= mockup;
        positions[s.pos.code] = { ...rest, mockup };
      }
      const res = await fetch("/api/designs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ productId: product.id, positions, preview: previewImg, ...(shopify.current ? { source: "shopify" } : {}), ...(ipLock.current ? { parentId: ipLock.current.parent } : {}) }) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? t.designer.saveFailed);
      if (next === "chat") {
        // 線上客服的排版預覽：不加入購物車，把設計編號和示意圖交回聊天視窗
        // 其他角度：供應商的每張效果圖都畫一次（存檔用過的那幾張除外）
        const angles: string[] = [];
        if (wantAngles.current && hcRef.current) {
          const ref = hcRef.current, { detailViews } = await import("@/lib/hc3d");
          const usedViews = new Set(selected.map((s0) => ref.hc.views[product.positions.findIndex((x) => x.code === s0.pos.code)]?.id).filter((v): v is number => v != null));
          const used = new Set(selected.map((s0) => { const v = ref.hc.views[product.positions.findIndex((x) => x.code === s0.pos.code)]; return v ? (detailViews(ref.color.details[ref.idx]).includes(v.id) ? ref.idx : ref.color.details.findIndex((d) => detailViews(d).includes(v.id))) : -1; }));
          for (const [i, d] of ref.color.details.entries()) {
            if (used.has(i) || angles.length >= 5 || !detailViews(d).some((v) => usedViews.has(v))) continue;
            const out = await renderHc(false, MOCK_PX, i).catch(() => null);
            if (out) angles.push(out.toDataURL("image/jpeg", 0.88));
          }
        }
        chatPost({ type: "kindmark-layout", ok: true, designId: json.id, previewUrl: json.previewUrl, previews: json.mockups, angles, faces: Object.keys(positions).map((code) => product.positions.find((x) => x.code === code)?.name ?? code), slug: product.slug, sku: product.sku, draft });
        return true;
      }
      if (shopify.current) {
        // 帶著設計編號回到 Shopify 購物車；店家在訂單上會看到設計編號與檔案連結
        const { shop, variant, qty } = shopify.current;
        const q = new URLSearchParams({ id: variant, quantity: String(qty), return_to: "/cart" });
        q.set(`properties[${t.designer.propDesign}]`, json.id);
        q.set(`properties[${t.designer.propFiles}]`, `${window.location.origin}/d/${json.id}`);
        window.location.href = `https://${shop}/cart/add?${q.toString()}`;
        return;
      }
      if (editItem.current) useCart.getState().replace(editItem.current, { designId: json.id, previewUrl: json.previewUrl });
      else {
        const lock = ipLock.current;
        addToCart({ productId: product.id, slug: product.slug, sku: product.sku, name: lock?.title ?? product.name, image: product.image, colorName: draft.colorName, sizeName: draft.sizeName ?? null, qty: draft.qty, prints: draft.prints, designId: json.id, previewUrl: json.previewUrl, ...(lock ? { ip: true, ipParent: lock.parent, ...(lock.slug ? { designSlug: lock.slug } : {}) } : {}) });
        // 加入購物車事件（GA4／Google Ads 與 Meta）：先向伺服器算這一行的金額（最多等 1.5 秒），算不到就不帶金額照樣送出
        const added = useCart.getState().items.at(-1);
        let value: number | undefined, unit: number | undefined;
        try {
          const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 1500);
          const r = await fetch("/api/quote", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items: [added], zoneCode: null, market: market.code }), signal: ctl.signal });
          clearTimeout(timer);
          const line = (await r.json())?.lines?.[0];
          if (line?.ok) { value = line.quote.total; unit = line.quote.unitAllIn; }
        } catch { /* 金額算不到不影響加入購物車 */ }
        track("add_to_cart", { currency: market.currency, ...(value !== undefined ? { value } : {}), items: [{ item_id: product.sku, item_name: product.name, quantity: draft.qty, ...(unit !== undefined ? { price: unit } : {}) }] });
        metaTrack("AddToCart", { content_ids: [product.sku], content_type: "product", contents: [{ id: product.sku, quantity: draft.qty }], ...(value !== undefined ? { value } : {}), currency: market.currency });
      }
      nav.push(next);
      return true;
    } catch (e) {
      saveErr.current = (e as Error).message || "save failed";
      setError((e as Error).message || t.designer.saveFailed);
      setBusy(null);
      await loadPosition(active);
    }
  }

  // ---------- 畫面 ----------
  if (draft === undefined || hcState === "loading") return <div ref={stageWrap} className="container-x py-20 text-center text-mute">{t.common.loading}</div>;
  if (!draft || !selected.length || !cur || !g) {
    return (
      <div className="container-x py-20 text-center">
        <p className="text-mute">{t.designer.noDraft}</p>
        <Link href={`/products/${product.slug}`} className="btn-primary mt-6">{t.designer.toProduct}</Link>
      </div>
    );
  }

  const activeObj = canvasRef.current?.getActiveObject();
  const layers = (canvasRef.current?.getObjects() ?? [])
    .filter((o) => !locked || o.isType("textbox", "i-text", "text"))
    .map((o, i) => ({
      o,
      label: o.isType("textbox", "i-text", "text") ? `${t.designer.layerText}：${(o as Textbox).text.replace(/\s+/g, " ").slice(0, 14)}` : `${t.designer.layerImage} ${i + 1}`,
    }))
    .reverse();
  /** 目前這一面有沒有出現在商品照片上 */
  const faceTiles = selected.length > 1 && (
                  <div className="mt-4 border-t border-line pt-3" data-testid="face-tiles">
                    <div className="mb-2 text-xs font-medium">{t.designer.allFaces}</div>
                    <div className="grid grid-cols-3 gap-2">
                      {selected.map((s0, i) => (
                        <button key={s0.pos.code} type="button" onClick={() => switchTo(i)} className={`rounded-lg border p-1.5 text-left transition ${i === active ? "border-forest ring-1 ring-forest" : "border-line hover:border-ink"}`}>
                          <div className="grid aspect-square place-items-center overflow-hidden rounded bg-sand">
                            {thumbs[s0.pos.code] ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={thumbs[s0.pos.code]!} alt="" className="max-h-full max-w-full bg-white shadow-sm" />
                            ) : (
                              <span className="text-[10px] text-mute">{((docs.current[s0.pos.code]?.canvas as { objects?: unknown[] } | undefined)?.objects?.length ?? 0) > 0 ? t.designer.doneFace : t.designer.emptyFace}</span>
                            )}
                          </div>
                          <div className="mt-1 truncate text-[11px]">{s0.pos.name}</div>
                        </button>
                      ))}
                    </div>
                  </div>
                );
  const inPhoto = planRef.current.some((pl) => product.positions[pl.pos]?.code === cur.pos.code);
  const tool = "btn-ghost w-full justify-start rounded-lg px-3 py-2";
  const mini = "rounded-lg border border-line bg-white px-2.5 py-1.5 text-xs hover:border-ink disabled:opacity-40";

  return (
    <div className="container-x py-6">
      <div className="flex flex-wrap items-center gap-3">
        {shopify.current ? (
          <a href={`https://${shopify.current.shop}/products/${product.slug}`} className="text-sm text-mute hover:text-ink">← {t.designer.back}</a>
        ) : (
          <Link href={`/products/${product.slug}`} className="text-sm text-mute hover:text-ink">← {t.designer.back}</Link>
        )}
        <h1 className="text-xl font-bold">{t.designer.title}｜{product.name}</h1>
        <button type="button" onClick={() => save()} disabled={!!busy || !ready} className="btn-primary ml-auto" data-testid="save-design">{busy ?? (editItem.current ? t.designer.saveEdit : t.designer.save)}</button>
      </div>
      {error && <p className="mt-3 rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger" role="alert">{error}</p>}
      {autoMsg && (
        <div className="fixed inset-0 z-[60] grid place-items-center bg-white/80 p-6 backdrop-blur-sm" role="status" data-testid="auto-layout">
          <div className="card max-w-sm p-6 text-center">
            <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-2 border-line border-t-ink" />
            <p className="text-sm font-medium">{autoMsg}</p>
          </div>
        </div>
      )}
      <AiDesign open={aiOpen} onClose={() => setAiOpen(false)} onUse={(u) => placeImage(u)} selectedUrl={aiOpen ? selectedUploadUrl : null} />

      <div className="mt-4 flex flex-wrap gap-2" role="tablist">
        {selected.map((s, i) => (
          <button key={s.pos.code} role="tab" aria-selected={i === active} type="button" onClick={() => switchTo(i)} className={i === active ? "chip-on" : "chip"}>
            {s.pos.name}・{s.area.name}
          </button>
        ))}
      </div>

      <div className="mt-4 grid gap-5 lg:grid-cols-[220px_minmax(0,1fr)_300px]">
        {/* 工具列 */}
        <aside className="max-lg:contents lg:space-y-4">
          <div className="card grid grid-cols-2 gap-2 p-3 max-lg:order-1 lg:block lg:space-y-2">
            {/* AI 設計放在最上面，用漸層底色和說明文字讓客戶一眼看到 */}
            {locked && <p className="col-span-2 rounded-lg bg-sand px-3 py-2 text-xs leading-relaxed text-mute" data-testid="ip-lock-note">{t.designer.ipLocked}</p>}
            {aiOn && !locked && (
              <button type="button" onClick={() => setAiOpen(true)} disabled={!ready} data-testid="ai-open"
                className="col-span-2 flex w-full items-center gap-3 rounded-xl bg-gradient-to-r from-[#6d28d9] via-[#c026d3] to-[#f97316] px-4 py-3 text-left text-white shadow-md lg:gap-2 lg:px-3 transition hover:brightness-110 disabled:opacity-50">
                <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/20 text-lg lg:h-7 lg:w-7 lg:text-sm">✦</span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 text-[15px] font-bold whitespace-nowrap">{t.designer.ai.open}<span className="rounded-full bg-white px-1.5 py-0.5 text-[10px] leading-none font-bold text-[#c026d3]">NEW</span></span>
                  <span className="mt-0.5 block text-xs leading-snug opacity-90">{t.designer.ai.tagline}</span>
                </span>
                <span aria-hidden className="text-lg lg:hidden">→</span>
              </button>
            )}
            <button type="button" className={tool} onClick={() => addText()} disabled={!ready}>Ｔ　{t.designer.addText}</button>
            {!locked && <button type="button" className={tool} onClick={() => fileInput.current?.click()} disabled={!ready}>▣　{t.designer.addImage}</button>}
            <input ref={fileInput} type="file" accept=".png,.jpg,.jpeg,.webp,.svg" className="sr-only" onChange={(e) => addImage(e.target.files?.[0])} data-testid="image-input" />
            <div className={`col-span-2 flex items-center gap-2 px-1 py-1 text-sm ${locked ? "hidden" : ""}`}>
              <span className="flex-1">{t.designer.bg}</span>
              <input type="color" aria-label={t.designer.bg} className="h-8 w-10 rounded border border-line" value={bg ?? "#ffffff"} onChange={(e) => setBackground(e.target.value)} disabled={!ready} />
              <button type="button" className={mini} onClick={() => setBackground(null)} disabled={!bg}>{t.designer.clearBg}</button>
            </div>
            {selected.length > 1 && (
              <label className="col-span-2 flex items-center gap-2 px-1 text-xs text-mute">
                <input type="checkbox" checked={bgAll} onChange={(e) => setBgAll(e.target.checked)} />
                {t.designer.bgAll}
              </label>
            )}
            <div className="col-span-2 flex gap-2 pt-1">
              <button type="button" className={mini} onClick={() => travel(-1)} disabled={!hist.undo}>↶ {t.designer.undo}</button>
              <button type="button" className={mini} onClick={() => travel(1)} disabled={!hist.redo}>↷ {t.designer.redo}</button>
            </div>
          </div>

          <div className="card p-3 text-sm max-lg:order-4">
            <div className="mb-2 font-medium">{t.designer.layers}</div>
            {!sel && <p className="text-xs text-mute">{t.designer.selectHint}</p>}
            {sel?.kind === "text" && (
              <div className="space-y-2">
                <label className="block"><span className="label">{t.designer.textContent}</span>
                  <textarea rows={2} value={sel.text} onChange={(e) => setText({ text: e.target.value })} className="input resize-none text-[15px]" />
                </label>
                <label className="block"><span className="label">{t.designer.font}</span>
                  <select className="input" value={sel.fontFamily} onChange={(e) => setText({ fontFamily: e.target.value })}>
                    {FONTS.map((f) => <option key={f.v} value={f.v}>{/[\u3400-\u9fff]/.test(f.n) && t.common.save === "Save" ? f.v : f.n}</option>)}
                  </select>
                </label>
                <div className="flex gap-2">
                  <label className="block flex-1"><span className="label">{t.designer.fontSize} (pt)</span>
                    <input type="number" min={4} step={1} className="input" value={sel.pt} onChange={(e) => setText({ pt: Number(e.target.value) })} />
                  </label>
                  <label className="block"><span className="label">{t.designer.fill}</span>
                    <input type="color" className="h-9 w-12 rounded border border-line" value={sel.fill} onChange={(e) => setText({ fill: e.target.value })} />
                  </label>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button type="button" className={mini} aria-pressed={sel.bold} onClick={() => setText({ bold: !sel.bold })}><b>B</b></button>
                  <button type="button" className={mini} aria-pressed={sel.italic} onClick={() => setText({ italic: !sel.italic })}><i>I</i></button>
                  {(["left", "center", "right"] as const).map((a) => (
                    <button key={a} type="button" className={`${mini} ${sel.align === a ? "border-forest" : ""}`} onClick={() => setText({ align: a })}>{{ left: "⇤", center: "↔", right: "⇥" }[a]}</button>
                  ))}
                </div>
              </div>
            )}
            {sel?.kind === "image" && sel.dpi < 999 && (
              <p className={`text-xs ${sel.dpi < 150 ? "text-danger" : "text-mute"}`}>{sel.dpi < 150 ? t.designer.lowDpi(sel.dpi) : t.designer.okDpi(sel.dpi)}</p>
            )}
            {sel && selectedUploadUrl && originals.current.has(selectedUploadUrl) && (
              <div className={`mt-3 rounded-lg p-2.5 text-xs ${bgNotice ? "bg-forest/10" : "bg-sand"}`} data-testid="white-bg">
                <span>{t.designer.whiteBgRemoved}</span>
                <button type="button" onClick={restoreWhite} className="ml-2 font-bold underline">{t.designer.whiteBgRestore}</button>
              </div>
            )}
            {sel && aiOn && selectedUploadUrl && (
                <button type="button" onClick={cutoutSelected} disabled={cutBusy} data-testid="cutout"
                  className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border-2 border-ink bg-white px-3 py-2 text-sm font-bold hover:bg-sand disabled:opacity-50">
                  {cutBusy ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-line border-t-ink" /> : <span aria-hidden>✂</span>}
                  {cutBusy ? t.designer.cutoutBusy : t.designer.cutout}
                </button>
            )}
            {sel && (
              <div className="mt-3 grid grid-cols-2 gap-1.5">
                <button type="button" className={mini} onClick={() => act("centerH")}>{t.designer.centerH}</button>
                <button type="button" className={mini} onClick={() => act("centerV")}>{t.designer.centerV}</button>
                <button type="button" className={mini} onClick={() => act("forward")}>{t.designer.forward}</button>
                <button type="button" className={mini} onClick={() => act("backward")}>{t.designer.backward}</button>
                <button type="button" className={mini} onClick={() => act("fit")}>{t.designer.fit}</button>
                <button type="button" className={mini} onClick={() => act("cover")}>{t.designer.cover}</button>
                <button type="button" className={mini} onClick={() => act("flipH")}>{t.designer.flipH}</button>
                <button type="button" className={mini} onClick={() => act("flipV")}>{t.designer.flipV}</button>
                <button type="button" className={mini} onClick={() => act("duplicate")}>{t.designer.duplicate}</button>
                <button type="button" className={`${mini} col-span-2 text-danger`} onClick={() => act("delete")}>{t.designer.delete}</button>
              </div>
            )}
          </div>
          {layers.length > 0 && (
            <div className="card p-3 text-sm max-lg:order-5">
              <div className="mb-2 font-medium">{t.designer.layersTitle}</div>
              <ul className="space-y-1">
                {layers.map(({ o, label }, i) => (
                  <li key={i} className={`flex items-center gap-1 rounded-lg border px-2 py-1 ${activeObj === o ? "border-forest bg-forest/5" : "border-line"}`}>
                    <button type="button" className="min-w-0 flex-1 truncate text-left text-xs" onClick={() => pick(o)}>{label}</button>
                    <button type="button" className="px-1 text-xs text-mute hover:text-ink" title={o.visible ? t.designer.hide : t.designer.show} onClick={() => toggleVisible(o)}>{o.visible ? "◉" : "○"}</button>
                    <button type="button" className="px-1 text-sm text-mute hover:text-danger" title={t.designer.delete} aria-label={`${t.designer.delete} ${label}`} onClick={() => { const c = canvasRef.current; if (c) { c.remove(o); c.discardActiveObject(); c.requestRenderAll(); refreshSel(); } }} data-testid="layer-delete">✕</button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {cur.method?.perColor && <p className="max-lg:order-6 rounded-lg bg-gold/10 p-3 text-xs leading-relaxed text-gold">{t.designer.colorLimit(cur.colors, cur.method.name)}</p>}
          <p className="text-xs leading-relaxed text-mute max-lg:order-7">{t.designer.tips}</p>
        </aside>

        {/* 排版區：底色 → fabric 畫布 → 刀模 → 印刷範圍標示 */}
        <section ref={stageWrap} className="min-w-0 max-lg:order-2" data-testid="dropzone"
          onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) e.preventDefault(); }}
          onDrop={(e) => { const f = e.dataTransfer.files?.[0]; if (f) { e.preventDefault(); addImage(f); } }}>
          {/* 選取物件時，畫布上方的快速工具列：文字可選字體、字級、顏色；任何物件都能直接刪除（手機不用往下找面板） */}
          {sel && (
            <div className="sticky top-[76px] z-20 mb-2 flex flex-wrap items-center gap-1.5 rounded-[12px] border border-line bg-white/95 p-2 shadow-md backdrop-blur" data-testid="quickbar">
              {sel.kind === "text" && (
                <>
                  <textarea aria-label={t.designer.textContent} rows={sel.text.includes("\n") ? 2 : 1} value={sel.text} onChange={(e) => setText({ text: e.target.value })}
                    className="input min-h-9 w-full resize-none py-1.5 text-[15px]" placeholder={t.designer.defaultText} data-testid="quick-text" />
                  <select aria-label={t.designer.font} className="input h-9 w-auto max-w-[11rem] py-1 text-[13px]" value={sel.fontFamily} onChange={(e) => setText({ fontFamily: e.target.value })} style={{ fontFamily: sel.fontFamily }} data-testid="quick-font">
                    {FONTS.map((f) => <option key={f.v} value={f.v} style={{ fontFamily: f.v }}>{/[\u3400-\u9fff]/.test(f.n) && t.common.save === "Save" ? f.v : f.n}</option>)}
                  </select>
                  <button type="button" className={mini} aria-label={`${t.designer.fontSize} -`} onClick={() => setText({ pt: Math.max(4, Math.round(sel.pt * 0.9)) })}>A−</button>
                  <button type="button" className={mini} aria-label={`${t.designer.fontSize} +`} onClick={() => setText({ pt: Math.round(sel.pt * 1.1) + 1 })}>A＋</button>
                  <input type="color" aria-label={t.designer.fill} className="h-9 w-10 rounded border border-line" value={sel.fill} onChange={(e) => setText({ fill: e.target.value })} />
                  <button type="button" className={mini} aria-pressed={sel.bold} onClick={() => setText({ bold: !sel.bold })}><b>B</b></button>
                </>
              )}
              <button type="button" className="ml-auto flex h-9 items-center gap-1 rounded-lg border border-danger/40 bg-white px-3 text-[13px] font-medium text-danger hover:bg-danger/5" onClick={() => act("delete")} data-testid="quick-delete">🗑 {t.designer.delete}</button>
            </div>
          )}
          <div className="card flex justify-center overflow-auto bg-sand p-4">
            <div className="relative shrink-0 shadow-sm" style={{ width: g.W, height: g.H, background: stageBg }} data-testid="stage">
              {g.view && hcColor?.views.find((v) => v.id === g.view!.id)?.image && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={hc!.base + hcColor.views.find((v) => v.id === g.view!.id)!.image} alt="" className="pointer-events-none absolute inset-0 h-full w-full select-none" data-testid="hc-view" />
              )}
              <div ref={host} className="absolute inset-0" />
              {g.view?.pa.svg && (
                <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox={`0 0 ${g.view.pa.vw} ${g.view.pa.vw}`} data-testid="hc-dieline">
                  <path d={g.view.pa.svg} fill="none" stroke="#E6007E" strokeWidth={g.view.pa.vw / 400} strokeDasharray={`${g.view.pa.vw / 80} ${g.view.pa.vw / 130}`} />
                </svg>
              )}
              {showDieline && cur.pos.dielineUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={cur.pos.dielineUrl} alt="" className="pointer-events-none absolute inset-0 h-full w-full" data-testid="dieline" />
              )}
              {guides.v && <div className="pointer-events-none absolute top-0 bottom-0 w-px bg-[#E6007E]" style={{ left: g.ax + g.aw / 2 }} />}
              {guides.h && <div className="pointer-events-none absolute right-0 left-0 h-px bg-[#E6007E]" style={{ top: g.ay + g.ah / 2 }} />}
              <div className="pointer-events-none absolute border border-dashed border-gold" style={{ left: g.ax, top: g.ay, width: g.aw, height: g.ah }}>
                <span className={`absolute rounded bg-gold px-1.5 text-[10px] leading-4 whitespace-nowrap text-white ${g.ay < 20 ? "top-1 left-1" : "-top-5 left-0"}`}>{cur.pos.pxW ? `${t.designer.printPx} ${cur.pos.pxW} × ${cur.pos.pxH} px` : `${t.designer.printArea} ${cur.area.widthMm} × ${cur.area.heightMm} mm`}</span>
                {!cur.pos.pxW && Math.min(cur.area.widthMm, cur.area.heightMm) >= 20 && (
                  <div className="absolute border border-dotted border-forest/50" style={{ inset: SAFE_MM * g.scale }} />
                )}
              </div>
            </div>
          </div>
          {auto && <p className="mt-3 text-xs leading-relaxed text-mute">{t.designer.fullArea}</p>}
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-mute">
            {cur.pos.dielineUrl && <label className="flex items-center gap-2 text-ink">
              <input type="checkbox" checked={showDieline} onChange={(e) => setShowDieline(e.target.checked)} className="accent-[var(--color-forest)]" />{t.designer.showDieline}
            </label>}
            {cur.pos.dielineUrl && <Legend style={{ borderTop: "2px solid #E6007E" }} label={t.designer.legendCut} />}
            {cur.pos.dielineUrl && <Legend style={{ borderTop: "2px dashed #00A0C6" }} label={t.designer.legendFold} />}
            <Legend style={{ borderTop: "2px dashed var(--color-gold)" }} label={t.designer.legendArea} />
            {!cur.pos.pxW && <Legend style={{ borderTop: "2px dotted var(--color-forest)" }} label={t.designer.legendSafe} />}
          </div>
        </section>

        {/* 示意圖 */}
        <aside className="max-lg:order-3">
          <div className="card p-3">
            <div className="mb-2 text-sm font-medium">{t.designer.mockup}</div>
            {hcMode && hc && hcColor ? (
              <>
                <div className="relative">
                  <canvas ref={mockRef} className="block w-full rounded-lg bg-white" data-testid="mockup-canvas" />
                  {hcBusy && <span className="absolute inset-x-0 bottom-2 text-center text-xs text-mute">{t.designer.analyzing}</span>}
                </div>
                <div className="mt-3 grid grid-cols-5 gap-1.5" data-testid="hc-details">
                  {hcDetails.map(({ d, i }) => (
                    <button key={i} type="button" onClick={() => { setHcBusy(true); setHcIdx(i); }} className={`overflow-hidden rounded-md border bg-white ${i === hcIdx ? "border-forest ring-1 ring-forest" : "border-line hover:border-ink"}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={(d.effect || d.image).startsWith("http") ? d.effect || d.image : hc.base + (d.effect || d.image)} alt="" className="aspect-square w-full object-cover" loading="lazy" />
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-xs leading-relaxed text-mute">{t.designer.hcNote}</p>
                {faceTiles}
              </>
            ) : auto ? (
              <>
                {/* 目前這一面不在商品照片上：先顯示這一面實際會印出來的畫面 */}
                {mockState === "ready" && !inPhoto && (
                  <div className="mb-3" data-testid="face-flat">
                    <div className="grid place-items-center rounded-lg bg-sand p-4">
                      <div className="w-full overflow-hidden rounded bg-white shadow-md" style={{ aspectRatio: `${g.aw} / ${g.ah}`, maxHeight: 320, maxWidth: (320 * g.aw) / g.ah }}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {thumbs[cur.pos.code] && <img src={thumbs[cur.pos.code]!} alt="" className="h-full w-full" />}
                      </div>
                    </div>
                    <div className="mt-2 text-xs font-medium">{t.designer.flatOf(cur.pos.name)}</div>
                  </div>
                )}
                {mockState === "ready" ? (
                  <div className={inPhoto ? "" : "flex items-center gap-3 rounded-lg border border-line p-2"}>
                    <canvas ref={mockRef} className={`block rounded-lg ${inPhoto ? "w-full" : "w-24 shrink-0"}`} data-testid="mockup-canvas" />
                    {!inPhoto && <span className="text-xs leading-relaxed text-mute">{t.designer.notInPhoto(cur.pos.name)}</span>}
                  </div>
                ) : (
                  <div className="relative">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={baseUrl!} alt={product.name} className="block w-full rounded-lg" />
                    {mockState === "loading" && <span className="absolute inset-x-0 bottom-2 text-center text-xs text-mute">{t.designer.analyzing}</span>}
                  </div>
                )}
                <p className="mt-2 text-xs leading-relaxed text-mute">{mockState === "none" ? t.designer.flatNote : t.designer.mockSim}</p>
                {faceTiles}
              </>
            ) : (
              <>
                <div className="relative overflow-hidden rounded-lg" style={cur.pos.mockupUrl ? undefined : { aspectRatio: `${cur.pos.widthMm} / ${cur.pos.heightMm}`, background: stageBg }} data-testid="mockup">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {cur.pos.mockupUrl && <img src={cur.pos.mockupUrl} alt="" className="block w-full" />}
                  {preview && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={preview} alt="" className="absolute" data-testid="mockup-design"
                      style={cur.pos.mockupUrl
                        ? { left: `${cur.pos.mockupX * 100}%`, top: `${cur.pos.mockupY * 100}%`, width: `${cur.pos.mockupW * 100}%`, height: `${cur.pos.mockupH * 100}%` }
                        : { inset: 0, width: "100%", height: "100%" }} />
                  )}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {!cur.pos.mockupUrl && cur.pos.dielineUrl && <img src={cur.pos.dielineUrl} alt="" className="absolute inset-0 h-full w-full" />}
                </div>
                <p className="mt-2 text-xs leading-relaxed text-mute">{cur.pos.mockupUrl ? t.designer.mockupNote : t.designer.noMockup}</p>
              </>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

function Legend({ style, label }: { style: React.CSSProperties; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="inline-block w-5" style={style} />
      {label}
    </span>
  );
}
