"use client";
import { useState } from "react";
import { AdsScreen, requestFullscreen } from "./AdsScreen";

export function AdsScreenLauncher({ autoStart = false, className = "btn-yellow text-xl px-8 py-5" }: { autoStart?: boolean; className?: string }) {
  const [on, setOn] = useState(false);
  const start = () => { requestFullscreen(); setOn(true); };
  if (on) return <AdsScreen onExit={() => setOn(false)} />;
  return autoStart ? (
    <button onClick={start} className="fixed inset-0 z-[90] bg-black grid place-items-center text-center">
      <span>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/logo.svg" alt="FUD HUB" className="h-24 mx-auto mb-6" />
        <span className="btn-yellow text-2xl px-10 py-6">▶ Tocar para iniciar os anúncios</span>
        <span className="block text-white/50 mt-4">Toque no ecrã ou prima Esc para sair.</span>
      </span>
    </button>
  ) : <button onClick={start} className={className}>▶ Modo ecrã inteiro</button>;
}
