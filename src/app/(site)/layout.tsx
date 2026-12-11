import Link from "next/link";
import { CartProvider } from "@/components/CartProvider";
import { Header } from "@/components/Header";
import { WhatsAppFab } from "@/components/WhatsAppFab";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <CartProvider>
      <Header />
      <main className="min-h-[70vh] pb-24">{children}</main>
      <footer className="border-t border-white/10 bg-brand-ink">
        <div className="mx-auto max-w-6xl px-4 py-8 flex flex-col sm:flex-row gap-4 justify-between text-sm text-white/60">
          <div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/logo.svg" alt="FUD HUB" className="h-10 w-auto mb-2" />
            <p>Pedidos rápidos. Comida deliciosa. Entrega fácil.</p>
          </div>
          <div className="flex gap-4 items-end">
            <Link href="/menu" className="hover:text-white">Menu</Link>
            <Link href="/carrinho" className="hover:text-white">Carrinho</Link>
            <Link href="/admin" className="hover:text-white">Área reservada</Link>
          </div>
        </div>
      </footer>
      <WhatsAppFab />
    </CartProvider>
  );
}
