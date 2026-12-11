"use client";
import { useEffect, useState } from "react";

/** Espaço de vídeo do produto.
 *  - Se houver vídeo (MP4/WebM carregado no painel): reprodução automática, sem som, em ciclo.
 *  - Se não houver: mostra a imagem do produto (poster). Não se afirma que existe vídeo. */
export function ProductMedia({ name, poster, mp4, webm, zoomable = false, motion = true, className = "", priority = false }: {
  name: string; poster: string | null; mp4?: string | null; webm?: string | null;
  zoomable?: boolean; motion?: boolean; className?: string; priority?: boolean;
}) {
  const [zoom, setZoom] = useState(false);
  const hasVideo = Boolean(mp4 || webm);
  useEffect(() => {
    if (!zoom) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setZoom(false);
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [zoom]);

  const media = (big: boolean) => hasVideo ? (
    <video className={`w-full h-full ${big ? "object-contain" : "object-cover"}`} autoPlay muted loop playsInline
           preload={big ? "auto" : "metadata"} poster={poster ?? undefined} aria-label={name}>
      {webm && <source src={webm} type="video/webm" />}
      {mp4 && <source src={mp4} type="video/mp4" />}
    </video>
  ) : poster ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={poster} alt={name} loading={priority ? "eager" : "lazy"} decoding="async"
         className={`w-full h-full ${big ? "object-contain" : "object-cover"} ${motion && !big ? "animate-kenburns" : ""}`} />
  ) : (
    <div className="w-full h-full grid place-items-center text-white/40 text-sm">Sem imagem</div>
  );

  return (
    <>
      <div className={`relative overflow-hidden bg-brand-coal ${className}`}>
        {media(false)}
        {zoomable && (poster || hasVideo) && (
          <button onClick={() => setZoom(true)} className="absolute bottom-3 right-3 btn-ghost btn-sm bg-black/60" aria-label="Ampliar">
            ⤢ Ampliar
          </button>
        )}
      </div>
      {zoom && (
        <div role="dialog" aria-modal="true" aria-label={`${name} ampliado`} className="fixed inset-0 z-[60] bg-black/95 grid place-items-center p-2 animate-fadein" onClick={() => setZoom(false)}>
          <div className="w-full h-full max-w-5xl">{media(true)}</div>
          <button className="absolute top-4 right-4 btn-ghost btn-sm" onClick={() => setZoom(false)}>Fechar ✕</button>
        </div>
      )}
    </>
  );
}
