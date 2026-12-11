import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/admin";
import { AdminNav } from "@/components/admin/AdminNav";
import { NotificationsBell } from "@/components/admin/NotificationsBell";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Administração", robots: { index: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const a = await requireAdmin();
  if (!a) redirect("/admin/login");
  return (
    <div className="min-h-screen bg-brand-black">
      <header className="sticky top-0 z-40 bg-brand-ink/95 backdrop-blur border-b border-white/10">
        <div className="flex items-center gap-3 px-4 h-14">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <a href="/admin"><img src="/brand/logo.svg" alt="FUD HUB" className="h-9" /></a>
          <span className="chip bg-brand-red/20 text-brand-red">Admin</span>
          <div className="ml-auto flex items-center gap-2">
            <NotificationsBell />
            <span className="hidden sm:inline text-xs text-white/50">{a.email}</span>
            <form action="/admin/logout" method="post"><button className="btn-ghost btn-sm">Sair</button></form>
          </div>
        </div>
        <AdminNav />
      </header>
      {!a.dbAdmin && (
        <p className="m-4 card p-4 border-brand-yellow/50 text-brand-yellow text-sm">
          A sua conta está em ADMIN_EMAILS mas ainda não na tabela <code>admins</code> da base de dados. Corra o seed ou defina SUPABASE_SERVICE_ROLE_KEY (ver README) — até lá, a base de dados recusa as alterações.
        </p>
      )}
      <div className="p-4 max-w-7xl mx-auto">{children}</div>
    </div>
  );
}
