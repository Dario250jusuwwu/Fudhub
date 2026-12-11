import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { orderSchema } from "@/lib/validation";
import { humanizeError } from "@/lib/order-status";

/** Cria a encomenda. Preços, taxas, promoções e stock são validados na BD (public.create_order).
 *  A chave de idempotência evita encomendas duplicadas (duplo clique, rede lenta, repetição). */
export async function POST(req: Request) {
  const parsed = orderSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues.map((i) => i.message).join(" ") }, { status: 400 });
  }
  const sb = await supabaseServer();
  if (!sb) return NextResponse.json({ ok: false, error: "Sistema de encomendas por configurar." }, { status: 503 });
  const { data, error } = await sb.rpc("create_order", { p: parsed.data });
  if (error) return NextResponse.json({ ok: false, error: humanizeError(error.message) }, { status: 422 });
  return NextResponse.json(data);
}
