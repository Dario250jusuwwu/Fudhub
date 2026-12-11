"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { CartLine } from "@/lib/types";

/** O carrinho vive no navegador só até finalizar; a encomenda é sempre gravada no servidor. */
interface CartCtx {
  lines: CartLine[]; count: number; ready: boolean;
  add(line: CartLine): void; setQty(index: number, qty: number): void; remove(index: number): void;
  setNotes(index: number, notes: string): void; clear(): void;
}
const Ctx = createContext<CartCtx | null>(null);
const KEY = "fudhub-cart-v1";

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    try { const raw = localStorage.getItem(KEY); if (raw) setLines(JSON.parse(raw)); } catch { /* ignorar */ }
    setReady(true);
  }, []);
  useEffect(() => { if (ready) localStorage.setItem(KEY, JSON.stringify(lines)); }, [lines, ready]);

  const add = useCallback((line: CartLine) => setLines((ls) => {
    const sameKey = (l: CartLine) => l.product_id === line.product_id && JSON.stringify(l.options) === JSON.stringify(line.options) && (l.notes ?? "") === (line.notes ?? "");
    const i = ls.findIndex(sameKey);
    if (i >= 0) return ls.map((l, j) => (j === i ? { ...l, quantity: Math.min(50, l.quantity + line.quantity) } : l));
    return [...ls, line];
  }), []);
  const setQty = useCallback((index: number, qty: number) =>
    setLines((ls) => ls.map((l, i) => (i === index ? { ...l, quantity: Math.max(1, Math.min(50, qty)) } : l))), []);
  const remove = useCallback((index: number) => setLines((ls) => ls.filter((_, i) => i !== index)), []);
  const setNotes = useCallback((index: number, notes: string) =>
    setLines((ls) => ls.map((l, i) => (i === index ? { ...l, notes: notes.slice(0, 300) } : l))), []);
  const clear = useCallback(() => setLines([]), []);
  const value = useMemo(() => ({ lines, count: lines.reduce((a, l) => a + l.quantity, 0), ready, add, setQty, remove, setNotes, clear }),
    [lines, ready, add, setQty, remove, setNotes, clear]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCart(): CartCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error("useCart fora do CartProvider");
  return c;
}
