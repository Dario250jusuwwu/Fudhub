import { fromCents, toCents } from "./money";
import type { Promotion } from "./types";

/** Espelho de public.price_order para mostrar o resumo no carrinho.
 *  O valor final é SEMPRE recalculado no servidor (BD) ao criar a encomenda. */
export interface PricedLine { product_id: string; unit_price: number; quantity: number; options_price?: number }
export interface QuoteInput {
  lines: PricedLine[];
  deliveryFee: number | null; // null = levantamento
  promotions?: Promotion[];
  promoCode?: string | null;
  now?: Date;
}
export interface Quote { subtotal: number; discount: number; deliveryFee: number; total: number; promotionId: string | null }

export function lineTotal(l: PricedLine): number {
  return fromCents((toCents(l.unit_price) + toCents(l.options_price ?? 0)) * l.quantity);
}

export function promotionDiscount(p: Promotion, lines: PricedLine[], subtotal: number, now = new Date()): number {
  if (!p.active || p.kind === "offer") return 0;
  if (p.starts_at && new Date(p.starts_at) > now) return 0;
  if (p.ends_at && new Date(p.ends_at) < now) return 0;
  if (p.max_uses != null && p.uses >= p.max_uses) return 0;
  if (subtotal < Number(p.min_subtotal)) return 0;
  const ids = p.product_ids ?? [];
  if (p.kind === "percent") {
    const base = lines.filter((l) => ids.length === 0 || ids.includes(l.product_id)).reduce((a, l) => a + toCents(lineTotal(l)), 0);
    return fromCents(Math.round((base * Math.min(Number(p.value), 100)) / 100));
  }
  if (p.kind === "fixed") return Math.min(Number(p.value), subtotal);
  if (p.kind === "combo_price" && ids.length > 0) {
    const present = ids.every((id) => lines.some((l) => l.product_id === id));
    if (!present) return 0;
    const sum = ids.reduce((a, id) => {
      const l = lines.find((x) => x.product_id === id)!;
      return a + toCents(l.unit_price) + toCents(l.options_price ?? 0);
    }, 0);
    return Math.max(0, fromCents(sum - toCents(p.value)));
  }
  return 0;
}

export function computeQuote(input: QuoteInput): Quote {
  const now = input.now ?? new Date();
  const subtotalC = input.lines.reduce((a, l) => a + toCents(lineTotal(l)), 0);
  const subtotal = fromCents(subtotalC);
  const code = input.promoCode?.trim().toUpperCase() || null;
  let best = 0;
  let promotionId: string | null = null;
  for (const p of input.promotions ?? []) {
    const eligible = code ? p.code?.toUpperCase() === code : p.code == null;
    if (!eligible) continue;
    const d = promotionDiscount(p, input.lines, subtotal, now);
    if (d > best) { best = d; promotionId = p.id; }
  }
  const discountC = Math.min(toCents(best), subtotalC);
  const feeC = toCents(input.deliveryFee ?? 0);
  return {
    subtotal,
    discount: fromCents(discountC),
    deliveryFee: fromCents(feeC),
    total: fromCents(subtotalC - discountC + feeC),
    promotionId,
  };
}
