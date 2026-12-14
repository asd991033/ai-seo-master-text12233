import { EZWAY_NOTE, EZWAY_STEPS } from "@/lib/ezway-mail";

/** 訂單頁：寄台灣的跨境訂單，教客人完成 EZ WAY 報關申報，並讓客人回報已完成 */
export function EzwayCard({ orderNo, accessKey, shipped, done }: { orderNo: string; accessKey: string | null; shipped: boolean; done: boolean }) {
  if (done) {
    return <p id="ezway" className="card mb-8 border-forest/30 bg-forest/5 p-4 text-sm" data-testid="ezway-done">✓ 已收到你完成 EZ WAY 申報的回報，謝謝！</p>;
  }
  return (
    <div id="ezway" className="card mb-8 border-gold bg-gold/5 p-5 text-sm" data-testid="ezway">
      <div className="font-bold">{shipped ? "請完成 EZ WAY 報關申報，以免包裹被退回" : "出貨前請先準備：EZ WAY 報關申報"}</div>
      <p className="mt-1 text-xs leading-relaxed text-mute">這張訂單會以跨境包裹寄到台灣，依海關規定，報關時需要收件人在「EZ WAY 易利委」App 完成申報，沒有申報的包裹會被海關退回。</p>
      <ol className="mt-3 list-decimal space-y-1.5 pl-5 leading-relaxed">
        {EZWAY_STEPS.map((s) => <li key={s}>{s}</li>)}
      </ol>
      <p className="mt-3 text-xs leading-relaxed text-mute">{EZWAY_NOTE}</p>
      {shipped && (
        <form action="/api/ezway" method="post" className="mt-4">
          <input type="hidden" name="orderNo" value={orderNo} />
          {accessKey && <input type="hidden" name="key" value={accessKey} />}
          <button className="btn-primary px-6 py-3" data-testid="ezway-confirm">我已完成 EZ WAY 申報</button>
        </form>
      )}
    </div>
  );
}
