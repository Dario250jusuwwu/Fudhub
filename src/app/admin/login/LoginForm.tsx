"use client";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";

export function LoginForm({ next }: { next: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const safeNext = next.startsWith("/admin") ? next : "/admin";

  async function withPassword(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMsg(null);
    try {
      const { error } = await supabaseBrowser().auth.signInWithPassword({ email, password });
      if (error) setMsg("Email ou palavra-passe incorrectos."); else window.location.href = safeNext;
    } catch (err) { setMsg((err as Error).message); } finally { setBusy(false); }
  }
  async function magicLink() {
    if (!email) { setMsg("Escreva o email primeiro."); return; }
    setBusy(true); setMsg(null);
    try {
      const { error } = await supabaseBrowser().auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: `${window.location.origin}/admin/auth/callback?next=${encodeURIComponent(safeNext)}` } });
      setMsg(error ? "Não foi possível enviar a ligação." : "Enviámos uma ligação de acesso para o seu email.");
    } catch (err) { setMsg((err as Error).message); } finally { setBusy(false); }
  }
  return (
    <form onSubmit={withPassword} className="space-y-3">
      <div><label className="label" htmlFor="em">Email</label><input id="em" type="email" autoComplete="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
      <div><label className="label" htmlFor="pw">Palavra-passe</label><input id="pw" type="password" autoComplete="current-password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
      <button className="btn-red w-full" disabled={busy || !password}>Entrar</button>
      <button type="button" className="btn-ghost w-full" disabled={busy} onClick={magicLink}>Receber ligação por email</button>
      {msg && <p className="text-sm text-white/80" role="status">{msg}</p>}
    </form>
  );
}
