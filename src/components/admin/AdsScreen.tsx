"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { activeAds, nextIndex } from "@/lib/ads";
import type { Ad } from "@/lib/types";

type WakeLockSentinelLike = { release: () => Promise<void> };

/** Ecrã da loja: anúncios em ecrã inteiro, rotação automática, ciclo contínuo,
 *  actualização automática da BD, wake-lock (ecrã não apaga), toque ou Esc para sair. */
export function AdsScreen({ onExit }: { onExit: () => void }) {
  const sb = useMemo(() => supabaseBrowser(), []);
  const [ads, setAds] = useState<Ad[]>([]);
  const [i, setI] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const wake = useRef<WakeLockSentinelLike | null>(null);
  const openedAt = useRef(Date.now());

  const load = useCallback(async () => {
    const { data } = await sb.from("ads").select("*").eq("is_test", false).order("sort_order");
    if (data) setAds(data as Ad[]);
    setLoaded(true); setNow(new Date());
  }, [sb]);
  useEffect(() => { load(); const t = setInterval(load, 60000); return () => clearInterval(t); }, [load]);

  const list = activeAds(ads, now);
  const cur = list.length ? list[i % list.length] : null;

  useEffect(() => {
    if (list.length < 2) return;
    const t = setTimeout(() => setI((x) => nextIndex(x % list.length, list.length)), (cur?.duration_seconds ?? 8) * 1000);
    return () => clearTimeout(t);
  }, [i, list.length, cur?.duration_seconds]);

  // wake-lock + orientação horizontal (quando suportado)
  useEffect(() => {
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<WakeLockSentinelLike> } };
    const acquire = () => nav.wakeLock?.request("screen").then((w) => { wake.current = w; }).catch(() => undefined);
    acquire();
    const onVis = () => { if (document.visibilityState === "visible") acquire(); };
    document.addEventListener("visibilitychange", onVis);
    const orientation = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
    orientation?.lock?.("landscape").catch(() => undefined);
    return () => { document.removeEventListener("visibilitychange", onVis); wake.current?.release().catch(() => undefined); };
  }, []);

  const exit = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
    onExit();
  }, [onExit]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") exit(); if (e.key === "ArrowRight") setI((x) => nextIndex(x, list.length)); if (e.key === "ArrowLeft") setI((x) => nextIndex(x, list.length, -1)); };
    const onFs = () => { if (!document.fullscreenElement) onExit(); };
    window.addEventListener("keydown", onKey);
    document.addEventListener("fullscreenchange", onFs);
    return () => { window.removeEventListener("keydown", onKey); document.removeEventListener("fullscreenchange", onFs); };
  }, [exit, onExit, list.length]);

  return (
    <div className="fixed inset-0 z-[100] bg-black text-white select-none cursor-none" role="dialog" aria-label="Anúncios em ecrã inteiro"
      onClick={() => { if (Date.now() - openedAt.current > 1500) exit(); }}>
      {list.map((ad, k) => {
        const on = ad.id === cur?.id;
        const isVideo = ad.media_type === "video" || /\.(mp4|webm)(\?|$)/i.test(ad.media_url);
        return (
          <div key={ad.id} className={`absolute inset-0 transition-all duration-1000 ease-out ${on ? "opacity-100 scale-100" : "opacity-0 scale-105"}`} aria-hidden={!on}>
            {isVideo
              ? (on || nextIndex(list.indexOf(cur!), list.length) === k) && <video src={ad.media_url} poster={ad.poster_url ?? undefined} className="w-full h-full object-contain bg-black" autoPlay muted loop playsInline />
              // eslint-disable-next-line @next/next/no-img-element
              : <img src={ad.media_url} alt={ad.title} className={`w-full h-full object-cover ${on ? "animate-kenburns" : ""}`} />}
            <div className="absolute inset-x-0 bottom-0 p-[4vmin] bg-gradient-to-t from-black/85 via-black/30 to-transparent">
              <p className="h-display text-[7vmin] leading-none drop-shadow-lg">{ad.title}</p>
              {ad.subtitle && <p className="text-[3.2vmin] text-brand-yellow font-bold mt-2">{ad.subtitle}</p>}
            </div>
          </div>
        );
      })}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/logo.svg" alt="FUD HUB" className="absolute top-[3vmin] left-[3vmin] h-[11vmin] drop-shadow-xl" />
      {loaded && list.length === 0 && (
        <div className="absolute inset-0 grid place-items-center text-center p-8">
          <div><p className="h-display text-[6vmin]">Sem anúncios activos</p><p className="text-white/60 text-[2.5vmin]">Adicione anúncios no painel. Este ecrã actualiza sozinho.</p></div>
        </div>
      )}
      {list.length > 1 && (
        <div className="absolute bottom-[2vmin] right-[3vmin] flex gap-2">
          {list.map((ad) => <span key={ad.id} className={`h-2 rounded-full transition-all ${ad.id === cur?.id ? "w-8 bg-brand-red" : "w-2 bg-white/40"}`} />)}
        </div>
      )}
    </div>
  );
}

/** Pede ecrã inteiro no mesmo toque do botão (exigência dos navegadores). */
export function requestFullscreen() {
  const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };
  const fn = el.requestFullscreen?.bind(el) ?? el.webkitRequestFullscreen?.bind(el);
  return fn ? fn().catch(() => undefined) : Promise.resolve();
}
