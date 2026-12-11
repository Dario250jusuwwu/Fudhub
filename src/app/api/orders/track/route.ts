import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code") ?? "";
  const t = url.searchParams.get("t") ?? "";
  if (!/^FH-\d+$/.test(code) || !/^[0-9a-f-]{36}$/i.test(t)) return NextResponse.json({ ok: false }, { status: 400 });
  const sb = await supabaseServer();
  if (!sb) return NextResponse.json({ ok: false }, { status: 503 });
  const { data, error } = await sb.rpc("get_order_tracking", { p_code: code, p_token: t });
  if (error || !data) return NextResponse.json({ ok: false }, { status: 404 });
  return NextResponse.json({ ok: true, order: data }, { headers: { "Cache-Control": "no-store" } });
}
