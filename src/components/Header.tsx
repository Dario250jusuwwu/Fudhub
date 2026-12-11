"use client";
import Link from "next/link";
import { useState } from "react";
import { useCart } from "./CartProvider";

const NAV = [
  { href: "/menu", label: "Menu" },
  { href: "/#hamburgueres", label: "Hambúrgueres" },
  { href: "/#batatas", label: "Batatas" },
  { href: "/#promocoes", label: "Promoções" },
  { href: "/#contactos", label: "Contactos" },
];

export function Header() {
  const { count, ready } = useCart();
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-40 bg-brand-black/85 backdrop-blur border-b border-white/10">
      <div className="mx-auto max-w-6xl flex items-center gap-3 px-4 h-16">
        <Link href="/" className="shrink-0" aria-label="FUD HUB — início">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/logo.svg" alt="FUD HUB" className="h-11 w-auto" width={160} height={59} />
        </Link>
        <nav className="hidden md:flex gap-1 ml-4" aria-label="Principal">
          {NAV.map((n) => <Link key={n.href} href={n.href} className="px-3 py-2 rounded-full text-sm font-semibold hover:bg-white/10">{n.label}</Link>)}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <Link href="/carrinho" className="btn-red btn-sm relative" aria-label={`Carrinho, ${count} itens`}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="M6 6h15l-1.5 9h-12z" /><path d="M6 6 5 3H2" /><circle cx="9" cy="20" r="1.5" /><circle cx="18" cy="20" r="1.5" /></svg>
            <span className="hidden sm:inline">Carrinho</span>
            {ready && count > 0 && <span className="absolute -top-1 -right-1 bg-brand-yellow text-brand-black rounded-full text-xs font-black min-w-5 h-5 px-1 grid place-items-center">{count}</span>}
          </Link>
          <button className="md:hidden btn-ghost btn-sm" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label="Abrir menu">☰</button>
        </div>
      </div>
      {open && (
        <nav className="md:hidden border-t border-white/10 px-4 py-2 flex flex-col" aria-label="Menu móvel">
          {NAV.map((n) => <Link key={n.href} href={n.href} onClick={() => setOpen(false)} className="py-3 font-semibold border-b border-white/5">{n.label}</Link>)}
        </nav>
      )}
    </header>
  );
}
