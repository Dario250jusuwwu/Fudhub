"use client";
import { useState } from "react";
import Link from "next/link";
import type { ProductOption } from "@/lib/types";
import { formatMT, round2 } from "@/lib/money";
import { QuickAdd } from "@/components/QuickAdd";

export function ProductConfigurator({ productId, name, basePrice, options }: { productId: string; name: string; basePrice: number; options: ProductOption[] }) {
  const [qty, setQty] = useState(1);
  const [chosen, setChosen] = useState<string[]>([]);
  const [notes, setNotes] = useState("");
  const unit = basePrice + options.filter((o) => chosen.includes(o.name)).reduce((a, o) => a + Number(o.price), 0);
  return (
    <div className="space-y-4">
      {options.length > 0 && (
        <fieldset>
          <legend className="label">Personalizar</legend>
          <div className="flex flex-wrap gap-2">
            {options.map((o) => {
              const on = chosen.includes(o.name);
              return (
                <button type="button" key={o.name} aria-pressed={on} onClick={() => setChosen((c) => on ? c.filter((x) => x !== o.name) : [...c, o.name])}
                  className={`btn-sm btn ${on ? "bg-brand-yellow text-brand-black" : "border border-white/20"}`}>
                  {o.name}{Number(o.price) > 0 ? ` +${formatMT(o.price)}` : ""}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}
      <div>
        <label className="label" htmlFor="notes">Observações</label>
        <input id="notes" className="input" maxLength={300} placeholder="Ex.: sem cebola" value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>
      <div className="flex items-center gap-3">
        <span className="label mb-0">Quantidade</span>
        <button className="btn-ghost btn-sm w-11" onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="Menos">−</button>
        <span className="text-xl font-bold w-8 text-center" aria-live="polite">{qty}</span>
        <button className="btn-ghost btn-sm w-11" onClick={() => setQty((q) => Math.min(50, q + 1))} aria-label="Mais">+</button>
        <span className="ml-auto text-lg font-bold">{formatMT(round2(unit * qty))}</span>
      </div>
      <QuickAdd productId={productId} name={name} quantity={qty} options={chosen} notes={notes || undefined} big />
      <Link href="/carrinho" className="btn-ghost w-full">Ver carrinho</Link>
    </div>
  );
}
