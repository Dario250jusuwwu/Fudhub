import type { Metadata } from "next";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Entrar — Administração", robots: { index: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ erro?: string; next?: string }> }) {
  const sp = await searchParams;
  const msg = sp.erro === "sem_acesso" ? "Esta conta não tem acesso à administração."
    : sp.erro === "config" ? "Supabase não configurado (ver README)." : null;
  return (
    <main className="min-h-screen grid place-items-center p-4 brush-red">
      <div className="card p-6 w-full max-w-sm">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/logo.svg" alt="FUD HUB" className="h-14 mx-auto mb-4" />
        <h1 className="text-xl font-bold text-center mb-4">Área de administração</h1>
        {msg && <p role="alert" className="text-brand-red text-sm mb-3">{msg}</p>}
        <LoginForm next={sp.next ?? "/admin"} />
      </div>
    </main>
  );
}
