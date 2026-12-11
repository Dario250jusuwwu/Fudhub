import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { quoteSchema } from "@/lib/validation";

/** Orçamento calculado no servidor (BD: public.price_order). */
export async function POST(req: Request) {
  const parsed = quoteSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, errors: ["pedido_invalido"] }, { status: 400 });
  const sb = await supabaseServer();
  if (!sb) return NextResponse.json({ ok: false, errors: ["supabase_nao_configurado"] }, { status: 503 });
  const { data, error } = await sb.rpc("price_order", { p: parsed.data });
  if (error) return NextResponse.json({ ok: false, errors: ["erro_servidor"] }, { status: 500 });
  return NextResponse.json(data);
}
