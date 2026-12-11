"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export const ADMIN_TABS = [
  { href: "/admin", label: "Painel" },
  { href: "/admin/encomendas", label: "Encomendas" },
  { href: "/admin/produtos", label: "Produtos" },
  { href: "/admin/stock", label: "Stock" },
  { href: "/admin/fichas", label: "Fichas técnicas" },
  { href: "/admin/financas", label: "Finanças" },
  { href: "/admin/relatorios", label: "Relatórios" },
  { href: "/admin/clientes", label: "Clientes" },
  { href: "/admin/promocoes", label: "Promoções" },
  { href: "/admin/anuncios", label: "Anúncios" },
  { href: "/admin/entrega", label: "Entrega e loja" },
  { href: "/admin/pagamentos", label: "Pagamentos" },
  { href: "/admin/notificacoes", label: "Notificações" },
  { href: "/admin/actividade", label: "Actividade" },
];

export function AdminNav() {
  const path = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto px-2 pb-2" aria-label="Administração">
      {ADMIN_TABS.map((t) => {
        const on = t.href === "/admin" ? path === "/admin" : path.startsWith(t.href);
        return <Link key={t.href} href={t.href} className={`whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-semibold ${on ? "bg-brand-red text-white" : "text-white/70 hover:bg-white/10"}`}>{t.label}</Link>;
      })}
    </nav>
  );
}
