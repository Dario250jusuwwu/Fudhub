"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Ad } from "@/lib/types";
import { activeAds, adHref, nextIndex, swipeDirection } from "@/lib/ads";

/** Carrossel leve de anúncios para clientes (o modo ecrã inteiro existe só no painel). */
export function AdsCarousel({ ads, productSlugs }: { ads: Ad[]; productSlugs: Record<string, string> }) {
  const list = activeAds(ads);
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const startX = useRef<number | null>(null);
  const cur = list[i];
  useEffect(() => {
    if (list.length < 2 || paused) return;
    const t = setTimeout(() => setI((x) => nextIndex(x, list.length)), (cur?.duration_seconds ?? 6) * 1000);
    return () => clearTimeout(t);
  }, [i, list.length, paused, cur?.duration_seconds]);
  if (list.length === 0) return null;

  return (
    <section aria-roledescription="carrossel" aria-label="Anúncios" className="mx-auto max-w-6xl px-4 pt-4"
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
      onTouchStart={(e) => { startX.current = e.touches[0].clientX; }}
      onTouchEnd={(e) => {
        if (startX.current == null) return;
        const d = swipeDirection(e.changedTouches[0].clientX - startX.current);
        if (d) setI((x) => nextIndex(x, list.length, d));
        startX.current = null;
      }}>
      <div className="relative overflow-hidden rounded-2xl aspect-[16/7] sm:aspect-[16/5] bg-brand-coal">
        {list.map((ad, k) => {
          const href = adHref(ad, ad.product_id ? productSlugs[ad.product_id] : null);
          const body = (
            <>
              {ad.media_type === "video" ? (
                k === i ? <video src={ad.media_url} poster={ad.poster_url ?? undefined} autoPlay muted loop playsInline className="w-full h-full object-cover" /> : null
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={ad.media_url} alt={ad.title} loading={k === 0 ? "eager" : "lazy"} className="w-full h-full object-cover" />
              )}
              <div className="absolute inset-0 bg-gradient-to-r from-black/70 via-black/20 to-transparent" />
              <div className="absolute left-4 sm:left-8 bottom-4 sm:bottom-8 max-w-[70%]">
                <p className="h-display text-2xl sm:text-4xl drop-shadow">{ad.title}</p>
                {ad.subtitle && <p className="text-sm sm:text-base text-white/85">{ad.subtitle}</p>}
              </div>
            </>
          );
          return (
            <div key={ad.id} className={`absolute inset-0 transition-opacity duration-700 ${k === i ? "opacity-100" : "opacity-0 pointer-events-none"}`} aria-hidden={k !== i}>
              {href ? <Link href={href} className="block w-full h-full">{body}</Link> : body}
            </div>
          );
        })}
      </div>
      {list.length > 1 && (
        <div className="flex justify-center gap-2 mt-3" role="tablist">
          {list.map((ad, k) => (
            <button key={ad.id} role="tab" aria-selected={k === i} aria-label={`Anúncio ${k + 1}: ${ad.title}`} onClick={() => setI(k)}
              className={`h-2.5 rounded-full transition-all ${k === i ? "w-7 bg-brand-red" : "w-2.5 bg-white/30"}`} />
          ))}
        </div>
      )}
    </section>
  );
}
