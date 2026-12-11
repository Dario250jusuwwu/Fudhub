import { whatsappLink } from "@/lib/whatsapp";

export function WhatsAppIcon({ className = "w-6 h-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} fill="currentColor" aria-hidden>
      <path d="M16 3a13 13 0 0 0-11.2 19.6L3 29l6.6-1.7A13 13 0 1 0 16 3Zm0 23.6a10.6 10.6 0 0 1-5.4-1.5l-.4-.2-3.9 1 1-3.8-.2-.4A10.6 10.6 0 1 1 16 26.6Zm5.8-7.9c-.3-.2-1.9-.9-2.2-1s-.5-.2-.7.2-.8 1-1 1.2-.4.2-.7 0a8.7 8.7 0 0 1-4.3-3.8c-.3-.6.3-.5.9-1.7a.6.6 0 0 0 0-.5l-1-2.4c-.3-.6-.5-.5-.7-.5h-.6a1.2 1.2 0 0 0-.9.4 3.6 3.6 0 0 0-1.1 2.7 6.3 6.3 0 0 0 1.3 3.3 14.4 14.4 0 0 0 5.5 4.9c2 .9 2.9.9 3.9.8a3.3 3.3 0 0 0 2.2-1.5 2.7 2.7 0 0 0 .2-1.5c0-.2-.3-.3-.6-.4Z" />
    </svg>
  );
}

/** Botão permanente para encomendar pelo WhatsApp oficial. */
export function WhatsAppFab() {
  return (
    <a href={whatsappLink("Olá FUD HUB! Quero fazer um pedido.")} target="_blank" rel="noopener noreferrer"
       className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-full bg-[#25D366] text-white font-bold pl-3 pr-4 py-3 shadow-xl shadow-black/40 hover:brightness-95"
       aria-label="Encomendar pelo WhatsApp">
      <WhatsAppIcon className="w-7 h-7" /><span className="hidden sm:inline">Encomendar pelo WhatsApp</span>
    </a>
  );
}
