"use client";
import { useState } from "react";
import { useCart } from "./CartProvider";

export function QuickAdd({ productId, name, quantity = 1, options = [], notes, big = false }: {
  productId: string; name: string; quantity?: number; options?: string[]; notes?: string; big?: boolean;
}) {
  const { add } = useCart();
  const [done, setDone] = useState(false);
  return (
    <button className={`btn-red w-full ${big ? "text-lg" : ""}`} aria-label={`Adicionar ${name} ao carrinho`}
      onClick={() => { add({ product_id: productId, quantity, options, notes }); setDone(true); setTimeout(() => setDone(false), 1400); }}>
      {done ? "✓ Adicionado" : "Adicionar ao carrinho"}
    </button>
  );
}
