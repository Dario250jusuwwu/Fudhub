import type { Metadata } from "next";
import { getCatalog } from "@/lib/data";
import { ProductCard } from "@/components/ProductCard";
import { SetupNotice } from "@/components/SetupNotice";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Menu" };

export default async function MenuPage() {
  const cat = await getCatalog();
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="h-display text-4xl mb-2">Menu</h1>
      <p className="text-white/60 mb-6">Preços em meticais (MT). Escolha, personalize e encomende.</p>
      {!cat.configured && <SetupNotice />}
      <nav className="flex gap-2 overflow-x-auto pb-2 mb-4 sticky top-16 bg-brand-black/90 backdrop-blur z-30 py-2" aria-label="Categorias">
        {cat.categories.map((c) => <a key={c.id} href={`#${c.slug}`} className="btn-ghost btn-sm whitespace-nowrap">{c.name}</a>)}
      </nav>
      {cat.categories.map((c) => {
        const items = cat.products.filter((p) => p.category_id === c.id);
        if (!items.length) return null;
        return (
          <section key={c.id} id={c.slug} className="mb-10 scroll-mt-32">
            <h2 className="h-display text-2xl mb-4 text-brand-yellow">{c.name}</h2>
            <div className="grid gap-4 grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-4">
              {items.map((p) => <ProductCard key={p.id} p={p} unavailable={!p.available || cat.outOfStock.includes(p.id)} />)}
            </div>
          </section>
        );
      })}
    </div>
  );
}
