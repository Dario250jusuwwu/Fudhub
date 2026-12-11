import { NextResponse } from "next/server";
import { z } from "zod";
import { supabaseServer } from "@/lib/supabase/server";

const schema = z.object({ code: z.string().regex(/^FH-\d+$/), t: z.string().uuid() });

/** O cliente indica que enviou a mensagem: estado "enviado" (ainda não confirmado pela loja). */
export async function POST(req: Request) {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false }, { status: 400 });
  const sb = await supabaseServer();
  if (!sb) return NextResponse.json({ ok: false }, { status: 503 });
  const { data, error } = await sb.rpc("mark_whatsapp_sent", { p_code: parsed.data.code, p_token: parsed.data.t });
  if (error) return NextResponse.json({ ok: false }, { status: 500 });
  return NextResponse.json({ ok: Boolean(data) });
}
