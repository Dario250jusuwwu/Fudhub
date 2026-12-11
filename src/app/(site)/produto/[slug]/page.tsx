import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCatalog } from "@/lib/data";
import { ProductMedia } from "@/components/ProductMedia";
import { formatMT } from "@/lib/money";
import { ProductConfigurator } from "./ProductConfigurator";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const cat = await getCatalog();
  const p = cat.products.find((x) => x.slug === slug);
  return p ? { title: p.name, description: p.description ?? undefined, openGraph: { images: p.poster_url ? [p.poster_url] : [] } } : {};
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const cat = await getCatalog();
  const p = cat.products.find((x) => x.slug === slug);
  if (!p) notFound();
  const unavailable = !p.available || cat.outOfStock.includes(p.id);
  const category = cat.categories.find((c) => c.id === p.category_id);
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 grid gap-8 md:grid-cols-2">
      <ProductMedia name={p.name} poster={p.poster_url} mp4={p.video_mp4_url} webm={p.video_webm_url} zoomable priority className="aspect-square rounded-2xl" />
      <div>
        <Link href="/menu" className="text-sm text-white/60 hover:text-white">← Menu{category ? ` · ${category.name}` : ""}</Link>
        <h1 className="h-display text-4xl sm:text-5xl mt-2">{p.name}</h1>
        <p className="h-display text-4xl text-brand-yellow mt-2">{formatMT(p.price)}</p>
        {p.description && <p className="text-white/80 mt-4 text-lg">{p.description}</p>}
        {p.ingredients_text && (
          <div className="mt-4">
            <p className="text-sm font-semibold text-white/60">Ingredientes</p>
            <p className="text-white/85">{p.ingredients_text}</p>
          </div>
        )}
        <div className="mt-6">
          {unavailable
            ? <p className="chip bg-white/10 text-white/70 text-sm py-2 px-4">Indisponível de momento</p>
            : <ProductConfigurator productId={p.id} name={p.name} basePrice={p.price} options={p.options} />}
        </div>
      </div>
    </div>
  );
}
