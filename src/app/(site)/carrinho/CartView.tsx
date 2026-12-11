"use client";
import Link from "next/link";
import { useCart } from "@/components/CartProvider";
import type { Product } from "@/lib/types";
import { formatMT } from "@/lib/money";
import { computeQuote } from "@/lib/pricing";

export function CartView({ products, outOfStock }: { products: Product[]; outOfStock: string[] }) {
  const { lines, ready, setQty, remove, setNotes } = useCart();
  if (!ready) return <p className="text-white/60">A carregar…</p>;
  if (lines.length === 0) return (
    <div className="card p-8 text-center">
      <p className="text-lg">O carrinho está vazio.</p>
      <Link href="/menu" className="btn-red mt-4">Ver menu</Link>
    </div>
  );
  const priced = lines.map((l) => {
    const p = products.find((x) => x.id === l.product_id);
    const optPrice = (p?.options ?? []).filter((o) => l.options.includes(o.name)).reduce((a, o) => a + Number(o.price), 0);
    return { l, p, unit: (p?.price ?? 0) + optPrice };
  });
  const invalid = priced.some((x) => !x.p || !x.p.available || outOfStock.includes(x.p.id));
  const q = computeQuote({ lines: priced.map((x) => ({ product_id: x.l.product_id, unit_price: x.unit, quantity: x.l.quantity })), deliveryFee: null });
  return (
    <div className="space-y-4">
      <ul className="space-y-3">
        {priced.map(({ l, p, unit }, i) => (
          <li key={i} className="card p-4 flex gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {p?.poster_url && <img src={p.poster_url} alt="" className="w-20 h-20 rounded-xl object-cover" />}
            <div className="flex-1 min-w-0">
              <div className="flex justify-between gap-2">
                <p className="font-bold">{p?.name ?? "Produto removido"}</p>
                <p className="font-bold whitespace-nowrap">{formatMT(unit * l.quantity)}</p>
              </div>
              <p className="text-sm text-white/60">{formatMT(unit)} / unidade{l.options.length ? ` · ${l.options.join(", ")}` : ""}</p>
              {(!p || !p.available || outOfStock.includes(p.id)) && <p className="text-sm text-brand-red font-semibold">Indisponível — remova para continuar.</p>}
              <input className="input mt-2 py-2 text-sm" placeholder="Observações (opcional)" value={l.notes ?? ""} maxLength={300} onChange={(e) => setNotes(i, e.target.value)} />
              <div className="flex items-center gap-2 mt-2">
                <button className="btn-ghost btn-sm w-10" onClick={() => setQty(i, l.quantity - 1)} aria-label="Menos">−</button>
                <span className="w-8 text-center font-bold">{l.quantity}</span>
                <button className="btn-ghost btn-sm w-10" onClick={() => setQty(i, l.quantity + 1)} aria-label="Mais">+</button>
                <button className="ml-auto text-sm text-white/60 hover:text-brand-red underline" onClick={() => remove(i)}>Remover</button>
              </div>
            </div>
          </li>
        ))}
      </ul>
      <div className="card p-4 space-y-1">
        <div className="flex justify-between"><span>Subtotal</span><span className="font-bold">{formatMT(q.subtotal)}</span></div>
        <div className="flex justify-between text-white/60 text-sm"><span>Taxa de entrega</span><span>calculada no passo seguinte</span></div>
      </div>
      <Link href="/checkout" className={`btn-red w-full text-lg ${invalid ? "pointer-events-none opacity-50" : ""}`} aria-disabled={invalid}>Continuar para o pedido</Link>
      <Link href="/menu" className="btn-ghost w-full">Adicionar mais produtos</Link>
    </div>
  );
}
