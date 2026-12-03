"use client";
import { useState } from "react";
import { useMarket } from "@/market/client";

export type FindCopy = { email: string; send: string; sent: string; invalid: string };

/** 輸入下單時的 Email，把訂單連結寄過去 */
export function FindOrders({ copy, defaultEmail = "" }: { copy: FindCopy; defaultEmail?: string }) {
  const market = useMarket();
  const [email, setEmail] = useState(defaultEmail);
  const [state, setState] = useState<"idle" | "busy" | "sent" | "bad">("idle");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setState("bad");
    setState("busy");
    const r = await fetch("/api/orders/find", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, market: market.code }) }).catch(() => null);
    setState(r?.ok ? "sent" : "bad");
  }
  return (
    <form onSubmit={submit} className="mt-6 flex max-w-md flex-col gap-3" data-testid="find-orders">
      <label className="text-sm"><span className="label">{copy.email}</span>
        <input type="email" required value={email} onChange={(e) => { setEmail(e.target.value); setState("idle"); }} autoComplete="email" className="input" />
      </label>
      <button disabled={state === "busy"} className="btn-primary py-3">{copy.send}</button>
      {state === "sent" && <p className="rounded-xl bg-forest/10 px-4 py-3 text-sm text-forest" data-testid="find-sent">{copy.sent}</p>}
      {state === "bad" && <p className="rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger">{copy.invalid}</p>}
    </form>
  );
}
