"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { WhatsAppIcon } from "@/components/WhatsAppFab";
import { buildWhatsAppMessage, whatsappLink } from "@/lib/whatsapp";
import { formatMT } from "@/lib/money";
import { PAYMENT_METHOD_LABEL, PAYMENT_STATUS_LABEL, STATUS_LABEL, WHATSAPP_LABEL } from "@/lib/order-status";
import type { OrderStatus, WhatsAppStatus, PaymentStatus } from "@/lib/types";

interface Tracking {
  code: string; status: OrderStatus; whatsapp_status: WhatsAppStatus; fulfillment: "entrega" | "levantamento"; channel: string;
  customer_name: string; customer_phone: string; zone_name: string | null; bairro: string | null; address: string | null;
  reference_point: string | null; pickup_time: string | null; notes: string | null; subtotal: number; discount: number;
  delivery_fee: number; total: number; payment_method: string; payment_status: PaymentStatus; created_at: string;
  items: Array<{ product_name: string; quantity: number; unit_price: number; line_total: number; options: string[]; notes: string | null }>;
  history: Array<{ status: OrderStatus; at: string }>;
}

export function OrderTracker({ code, token, showWhatsApp, pickupAddress }: { code: string; token: string; showWhatsApp: boolean; pickupAddress: string | null }) {
  const [o, setO] = useState<Tracking | null>(null);
  const [err, setErr] = useState(false);
  const last = useRef<string | null>(null);
  const load = useCallback(async () => {
    const r = await fetch(`/api/orders/track?code=${encodeURIComponent(code)}&t=${encodeURIComponent(token)}`, { cache: "no-store" }).catch(() => null);
    if (!r || !r.ok) { setErr(true); return; }
    const { order } = await r.json();
    setErr(false); setO(order);
    if (last.current && last.current !== order.status && "Notification" in window && Notification.permission === "granted") {
      new Notification(`FUD HUB — ${STATUS_LABEL[order.status as OrderStatus]}`, { body: `Pedido ${order.code}`, icon: "/brand/icon-192.png" });
    }
    last.current = order.status;
  }, [code, token]);
  useEffect(() => { load(); const t = setInterval(load, 15000); return () => clearInterval(t); }, [load]);

  if (err && !o) return <div className="card p-6"><p>Não encontrámos este pedido. Verifique a ligação que recebeu.</p><Link href="/" className="btn-red mt-4">Início</Link></div>;
  if (!o) return <p className="text-white/60">A carregar o pedido…</p>;

  const message = buildWhatsAppMessage({
    code: o.code, customerName: o.customer_name, customerPhone: o.customer_phone, fulfillment: o.fulfillment,
    items: o.items.map((i) => ({ name: i.product_name, quantity: i.quantity, unitPrice: Number(i.unit_price), lineTotal: Number(i.line_total), options: i.options, notes: i.notes })),
    subtotal: Number(o.subtotal), discount: Number(o.discount), deliveryFee: Number(o.delivery_fee), total: Number(o.total),
    zoneName: o.zone_name, bairro: o.bairro, address: o.address, referencePoint: o.reference_point,
    pickupTime: o.pickup_time, pickupAddress, notes: o.notes, paymentMethod: PAYMENT_METHOD_LABEL[o.payment_method],
    trackingUrl: typeof window !== "undefined" ? window.location.href.replace(/&wa=1/, "") : null,
  });
  const steps: OrderStatus[] = o.fulfillment === "entrega" ? ["recebido", "confirmado", "em_preparacao", "saiu_entrega", "concluido"] : ["recebido", "confirmado", "em_preparacao", "pronto", "concluido"];
  const reached = new Set(o.history.map((h) => h.status));

  async function markSent() {
    await fetch("/api/orders/whatsapp-sent", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code, t: token }) });
    load();
  }

  return (
    <div className="space-y-5">
      <div>
        <p className="text-white/60 text-sm">Pedido</p>
        <h1 className="h-display text-4xl">{o.code}</h1>
        <p className="mt-1">Estado: <b className="text-brand-yellow">{STATUS_LABEL[o.status]}</b>{o.channel === "whatsapp" && <span className="chip bg-[#25D366]/20 text-[#25D366] ml-2">{WHATSAPP_LABEL[o.whatsapp_status]}</span>}</p>
        <p className="text-sm text-white/50 mt-1">Guarde esta página para acompanhar o pedido.</p>
      </div>

      {o.channel === "whatsapp" && o.whatsapp_status !== "confirmado" && (showWhatsApp || o.whatsapp_status === "iniciado") && (
        <div className="card p-4 border-[#25D366]/50 space-y-3">
          <p className="font-semibold">Falta enviar a mensagem no WhatsApp para a FUD HUB receber o seu pedido.</p>
          <a href={whatsappLink(message)} target="_blank" rel="noopener noreferrer" className="btn bg-[#25D366] text-white w-full text-lg"><WhatsAppIcon /> Abrir WhatsApp com o pedido</a>
          {o.whatsapp_status === "iniciado" && <button className="btn-ghost w-full" onClick={markSent}>Já enviei a mensagem</button>}
          {o.whatsapp_status === "enviado" && <p className="text-sm text-white/70">Mensagem marcada como enviada. Aguarde a confirmação da loja.</p>}
        </div>
      )}

      {o.status !== "cancelado" ? (
        <ol className="card p-4 space-y-3">
          {steps.map((s) => {
            const done = reached.has(s) || o.status === s;
            return <li key={s} className="flex items-center gap-3"><span className={`w-6 h-6 rounded-full grid place-items-center text-xs font-black ${done ? "bg-brand-red" : "bg-white/10"}`}>{done ? "✓" : ""}</span><span className={done ? "font-semibold" : "text-white/50"}>{STATUS_LABEL[s]}</span></li>;
          })}
        </ol>
      ) : <p className="card p-4 border-brand-red text-brand-red font-semibold">Este pedido foi cancelado.</p>}

      {"Notification" in (typeof window !== "undefined" ? window : {}) && typeof Notification !== "undefined" && Notification.permission === "default" && (
        <button className="btn-ghost w-full" onClick={() => Notification.requestPermission()}>🔔 Avisar-me quando o estado mudar</button>
      )}

      <div className="card p-4 space-y-1">
        {o.items.map((i, k) => <div key={k} className="flex justify-between text-sm"><span>{i.quantity}x {i.product_name}</span><span>{formatMT(i.line_total)}</span></div>)}
        <hr className="border-white/10 my-2" />
        <div className="flex justify-between text-sm"><span>Subtotal</span><span>{formatMT(o.subtotal)}</span></div>
        {Number(o.discount) > 0 && <div className="flex justify-between text-sm"><span>Desconto</span><span>−{formatMT(o.discount)}</span></div>}
        <div className="flex justify-between text-sm"><span>Taxa de entrega</span><span>{formatMT(o.delivery_fee)}</span></div>
        <div className="flex justify-between font-black text-lg text-brand-yellow"><span>Total</span><span>{formatMT(o.total)}</span></div>
        <p className="text-sm text-white/60">{PAYMENT_METHOD_LABEL[o.payment_method]} · {PAYMENT_STATUS_LABEL[o.payment_status]}</p>
        <p className="text-sm text-white/60">{o.fulfillment === "entrega" ? `Entrega: ${[o.zone_name, o.bairro, o.address].filter(Boolean).join(", ")}` : `Levantamento às ${o.pickup_time ?? "—"}${pickupAddress ? ` em ${pickupAddress}` : ""}`}</p>
      </div>
      <Link href="/menu" className="btn-ghost w-full">Voltar ao menu</Link>
    </div>
  );
}
