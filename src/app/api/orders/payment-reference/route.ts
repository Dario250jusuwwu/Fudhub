import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { paymentReferenceSchema } from "@/lib/validation";
import { humanizeError } from "@/lib/order-status";

/** O cliente indica (ou corrige, após rejeição) a referência da transferência M-Pesa / e-Mola. Fica pendente até o admin confirmar. */
export async function POST(req: Request) {
  const parsed = paymentReferenceSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: parsed.error.issues.map((i) => i.message).join(" ") }, { status: 400 });
  const sb = await supabaseServer();
  if (!sb) return NextResponse.json({ ok: false, error: "Sistema por configurar." }, { status: 503 });
  const { code, t, reference, sender } = parsed.data;
  const { data, error } = await sb.rpc("submit_payment_reference", { p_code: code, p_token: t, p_reference: reference, p_sender: sender ?? null });
  if (error) return NextResponse.json({ ok: false, error: humanizeError(error.message) }, { status: 422 });
  return NextResponse.json(data);
}
