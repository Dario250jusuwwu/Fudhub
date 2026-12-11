import "server-only";
import { createClient } from "@supabase/supabase-js";
import { supabaseServer } from "./supabase/server";
import { SUPABASE_URL, isAdminEmail } from "./env";

/** Verifica no servidor se o utilizador actual é administrador e sincroniza a tabela admins com ADMIN_EMAILS. */
export async function requireAdmin() {
  const sb = await supabaseServer();
  if (!sb) return null;
  const { data } = await sb.auth.getUser();
  const email = data.user?.email;
  if (!data.user || !isAdminEmail(email)) return null;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (service) {
    const admin = createClient(SUPABASE_URL, service, { auth: { persistSession: false } });
    const lower = email!.toLowerCase();
    const { data: row } = await admin.from("admins").select("id").ilike("email", lower).maybeSingle();
    if (!row) await admin.from("admins").insert({ email: lower, user_id: data.user.id, role: "admin" });
  }
  await sb.rpc("claim_admin");
  const { data: isAdmin } = await sb.rpc("is_admin");
  return { sb, user: data.user, email: email!, dbAdmin: Boolean(isAdmin) };
}
