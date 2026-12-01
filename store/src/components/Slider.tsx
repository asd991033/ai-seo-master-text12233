"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";

/** 橫向滑塊：手機用手指滑；電腦有左右箭頭（不攔截滑鼠滾輪，頁面照常上下捲） */
export function Slider({ children, testId }: { children: ReactNode; testId?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ left: false, right: false });
  const update = () => { const el = ref.current; if (el) setEdge({ left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 }); };
  useEffect(() => { update(); window.addEventListener("resize", update); return () => window.removeEventListener("resize", update); }, []);
  const go = (d: number) => ref.current?.scrollBy({ left: d * ref.current.clientWidth * 0.85, behavior: "smooth" });
  const arrow = "absolute top-[38%] z-10 hidden h-10 w-10 -translate-y-1/2 place-items-center rounded-full border border-line bg-white text-xl shadow-md hover:border-ink md:grid";
  return (
    <div className="relative">
      <div ref={ref} onScroll={update} className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-4 px-4 pb-2 [scrollbar-width:none] md:mx-0 md:px-0 [&>*]:w-[46%] [&>*]:shrink-0 [&>*]:snap-start sm:[&>*]:w-[31%] lg:[&>*]:w-[23%]" data-testid={testId}>{children}</div>
      {edge.left && <button type="button" aria-label="←" onClick={() => go(-1)} className={`${arrow} -left-4`}>‹</button>}
      {edge.right && <button type="button" aria-label="→" onClick={() => go(1)} className={`${arrow} -right-4`}>›</button>}
    </div>
  );
}
