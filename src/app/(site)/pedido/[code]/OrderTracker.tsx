"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { WhatsAppIcon } from "@/components/WhatsAppFab";
import { buildWhatsAppMessage, whatsappLink } from "@/lib/whatsapp";
import { formatMT } from "@/lib/money";
import { PAYMENT_METHOD_LABEL, PAYMENT_STATUS_LABEL, STATUS_LABEL, WHATSAPP_LABEL } from "@/lib/order-status";
import type { OrderStatus, WhatsAppStatus, PaymentStatus } from "@/lib/types";
import { formatMzNumber, isManualMethod, isValidReference, manualPaymentSteps } from "@/lib/payments/manual";

interface Tracking {
  code: string; status: OrderStatus; whatsapp_status: WhatsAppStatus; fulfillment: "entrega" | "levantamento"; channel: string;
  customer_name: string; customer_phone: string; zone_name: string | null; bairro: string | null; address: string | null;
  reference_point: string | null; pickup_time: string | null; notes: string | null; subtotal: number; discount: number;
  delivery_fee: number; total: number; payment_method: string; payment_status: PaymentStatus; created_at: string;
  items: Array<{ product_name: string; quantity: number; unit_price: number; line_total: number; options: string[]; notes: string | null }>;
  history: Array<{ status: OrderStatus; at: string }>;
  payment: { status: string; reference: string | null; reject_reason: string | null } | null;
}

export function OrderTracker({ code, token, showWhatsApp, pickupAddress, paymentNumber, paymentName }: {
  code: string; token: string; showWhatsApp: boolean; pickupAddress: string | null; paymentNumber: string | null; paymentName: string | null;
}) {
  const [o, setO] = useState<Tracking | null>(null);
  const [newRef, setNewRef] = useState("");
  const [newSender, setNewSender] = useState("");
  const [refMsg, setRefMsg] = useState<string | null>(null);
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
    paymentMethodId: o.payment_method, paymentNumber, paymentName, paymentReference: o.payment?.reference ?? null,
    trackingUrl: typeof window !== "undefined" ? window.location.href.replace(/&wa=1/, "") : null,
  });
  const steps: OrderStatus[] = o.fulfillment === "entrega" ? ["recebido", "confirmado", "em_preparacao", "saiu_entrega", "concluido"] : ["recebido", "confirmado", "em_preparacao", "pronto", "concluido"];
  const reached = new Set(o.history.map((h) => h.status));

  async function sendRef(e: React.FormEvent) {
    e.preventDefault(); setRefMsg(null);
    const r = await fetch("/api/orders/payment-reference", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code, t: token, reference: newRef, sender: newSender || null }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setRefMsg(r?.ok && d.ok ? "Referência enviada. Aguarde a confirmação." : d.error ?? "Não foi possível enviar.");
    if (r?.ok) { setNewRef(""); load(); }
  }
  const manualPay = isManualMethod(o.payment_method) && o.payment_status !== "pago" && o.status !== "cancelado";
  const needsRef = manualPay && (o.payment_status === "falhado" || !o.payment?.reference || o.payment?.status === "rejeitado");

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

      {manualPay && isManualMethod(o.payment_method) && (
        <div className="card p-4 border-brand-yellow/50 space-y-2">
          <p className="font-semibold">{o.payment_status === "falhado" ? "Pagamento não confirmado" : "Pagamento pendente"}</p>
          {o.payment?.status === "rejeitado" && <p className="text-sm text-brand-red">A FUD HUB não encontrou a transferência{o.payment.reject_reason ? `: ${o.payment.reject_reason}` : ""}. Verifique e indique a referência correcta.</p>}
          {!needsRef && <p className="text-sm text-white/70">Referência <b>{o.payment?.reference}</b> recebida. A FUD HUB vai confirmar a transferência para {formatMzNumber(paymentNumber)}.</p>}
          {needsRef && (
            <>
              <ol className="list-decimal pl-5 text-sm space-y-1">{manualPaymentSteps({ method: o.payment_method, total: Number(o.total), number: paymentNumber, name: paymentName }).map((t, i) => <li key={i}>{t}</li>)}</ol>
              <form onSubmit={sendRef} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                <input className="input uppercase" placeholder="Referência / ID" aria-label="Referência da transacção" maxLength={60} value={newRef} onChange={(e) => setNewRef(e.target.value)} />
                <input className="input" type="tel" placeholder="Número que enviou (opcional)" aria-label="Número que enviou" maxLength={20} value={newSender} onChange={(e) => setNewSender(e.target.value)} />
                <button className="btn-red" disabled={!isValidReference(newRef)}>Enviar</button>
              </form>
            </>
          )}
          {refMsg && <p className="text-sm text-brand-yellow">{refMsg}</p>}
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
