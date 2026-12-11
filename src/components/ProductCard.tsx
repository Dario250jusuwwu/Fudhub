import Link from "next/link";
import type { Product } from "@/lib/types";
import { formatMT } from "@/lib/money";
import { ProductMedia } from "./ProductMedia";
import { QuickAdd } from "./QuickAdd";

export function ProductCard({ p, unavailable }: { p: Product; unavailable: boolean }) {
  return (
    <article className="card overflow-hidden group flex flex-col">
      <Link href={`/produto/${p.slug}`} className="block" aria-label={p.name}>
        <ProductMedia name={p.name} poster={p.poster_url} mp4={p.video_mp4_url} webm={p.video_webm_url} className="aspect-square" />
      </Link>
      <div className="p-4 flex flex-col gap-2 flex-1">
        <div className="flex items-start justify-between gap-2">
          <Link href={`/produto/${p.slug}`} className="font-bold text-lg leading-tight hover:text-brand-yellow">{p.name}</Link>
          <span className="h-display text-2xl text-brand-yellow whitespace-nowrap">{formatMT(p.price)}</span>
        </div>
        {p.description && <p className="text-sm text-white/65 line-clamp-2">{p.description}</p>}
        <div className="mt-auto pt-2">
          {unavailable ? <span className="chip bg-white/10 text-white/60">Indisponível de momento</span> : <QuickAdd productId={p.id} name={p.name} />}
        </div>
      </div>
    </article>
  );
}
