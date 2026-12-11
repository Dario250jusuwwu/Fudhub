"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useCart } from "@/components/CartProvider";
import { WhatsAppIcon } from "@/components/WhatsAppFab";
import type { DeliveryZone, Fulfillment } from "@/lib/types";
import { formatMT } from "@/lib/money";
import { humanizeError } from "@/lib/order-status";
import { formatMzNumber, isManualMethod, isValidReference, manualPaymentSteps, normalizeReference } from "@/lib/payments/manual";

interface ServerQuote { ok: boolean; errors: string[]; subtotal: number; discount: number; delivery_fee: number; total: number; eta_minutes: number | null; items: Array<{ product_name: string; quantity: number; unit_price: number; line_total: number }> }
type Method = { id: string; label: string };

export function CheckoutForm({ zones, methods, pickupAddress, pickupInstructions, storeOpen, configured, paymentNumber, paymentName }: {
  zones: DeliveryZone[]; methods: Record<Fulfillment, Method[]>;
  pickupAddress: string | null; pickupInstructions: string | null; storeOpen: boolean; configured: boolean;
  paymentNumber: string | null; paymentName: string | null;
}) {
  const router = useRouter();
  const { lines, ready, clear } = useCart();
  const [mode, setMode] = useState<Fulfillment>(zones.length ? "entrega" : "levantamento");
  const [f, setF] = useState({ name: "", phone: "", zone_id: "", bairro: "", address: "", reference_point: "", delivery_instructions: "", pickup_time: "", notes: "", promo_code: "" });
  const [method, setMethod] = useState<string>("");
  const [payRef, setPayRef] = useState("");
  const [paySender, setPaySender] = useState("");
  const [quote, setQuote] = useState<ServerQuote | null>(null);
  const [busy, setBusy] = useState<false | "app" | "whatsapp">(false);
  const [error, setError] = useState<string | null>(null);
  const keyRef = useRef<string>("");
  if (!keyRef.current && typeof crypto !== "undefined") keyRef.current = crypto.randomUUID();

  useEffect(() => { try { const saved = JSON.parse(localStorage.getItem("fudhub-customer") ?? "{}"); setF((x) => ({ ...x, name: saved.name ?? "", phone: saved.phone ?? "" })); } catch { /* */ } }, []);
  useEffect(() => { setMethod((m) => (methods[mode].some((x) => x.id === m) ? m : methods[mode][0]?.id ?? "")); }, [mode, methods]);

  const items = useMemo(() => lines.map((l) => ({ product_id: l.product_id, quantity: l.quantity, options: l.options, notes: l.notes })), [lines]);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((x) => ({ ...x, [k]: e.target.value }));

  // Orçamento sempre calculado pelo servidor
  useEffect(() => {
    if (!ready || items.length === 0 || !configured) return;
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      fetch("/api/quote", { method: "POST", headers: { "Content-Type": "application/json" }, signal: ctrl.signal,
        body: JSON.stringify({ fulfillment: mode, zone_id: mode === "entrega" ? f.zone_id || null : null, promo_code: f.promo_code || null, items }) })
        .then((r) => r.json()).then(setQuote).catch(() => undefined);
    }, 300);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [ready, items, mode, f.zone_id, f.promo_code, configured]);

  if (!ready) return <p className="text-white/60">A carregar…</p>;
  if (lines.length === 0) return <div className="card p-6 text-center"><p>O carrinho está vazio.</p><Link href="/menu" className="btn-red mt-4">Ver menu</Link></div>;

  const zone = zones.find((z) => z.id === f.zone_id);
  const quoteErrors = (quote?.errors ?? []).filter((e) => !(e === "zona_invalida" && !f.zone_id));

  async function submit(channel: "app" | "whatsapp") {
    setError(null); setBusy(channel);
    try {
      localStorage.setItem("fudhub-customer", JSON.stringify({ name: f.name, phone: f.phone }));
      const res = await fetch("/api/orders", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
        idempotency_key: keyRef.current, channel, fulfillment: mode, items,
        customer: { name: f.name, phone: f.phone },
        zone_id: mode === "entrega" ? f.zone_id || null : null,
        bairro: mode === "entrega" ? f.bairro : null, address: mode === "entrega" ? f.address : null,
        reference_point: mode === "entrega" ? f.reference_point : null, delivery_instructions: mode === "entrega" ? f.delivery_instructions : null,
        pickup_time: mode === "levantamento" ? f.pickup_time : null, notes: f.notes || null,
        promo_code: f.promo_code || null, payment_method: method,
        payment_reference: isManualMethod(method) ? normalizeReference(payRef) : null,
        payment_sender: isManualMethod(method) ? paySender || null : null,
      }) });
      const data = await res.json();
      if (!res.ok || !data.ok) { setError(data.error ?? "Não foi possível registar o pedido."); return; }
      clear();
      router.push(`/pedido/${data.code}?t=${data.tracking_token}${channel === "whatsapp" ? "&wa=1" : ""}`);
    } catch {
      setError("Sem ligação. Verifique a internet e tente de novo — o pedido não será duplicado.");
    } finally { setBusy(false); }
  }

  const manual = isManualMethod(method);
  const canSubmit = storeOpen && configured && quote?.ok && f.name.trim().length >= 2 && f.phone.replace(/\D/g, "").length >= 8 && method &&
    (!manual || isValidReference(payRef)) &&
    (mode === "entrega" ? f.zone_id && f.address.trim().length >= 3 : f.pickup_time);

  return (
    <form className="space-y-6" onSubmit={(e) => { e.preventDefault(); if (canSubmit) submit("app"); }}>
      {!storeOpen && <p className="card p-4 border-brand-yellow/50 text-brand-yellow">A loja está fechada neste momento. Pode voltar mais tarde.</p>}
      <fieldset className="card p-4">
        <legend className="label px-1">Como quer receber?</legend>
        <div className="grid grid-cols-2 gap-2">
          {(["entrega", "levantamento"] as const).map((m) => (
            <button type="button" key={m} onClick={() => setMode(m)} aria-pressed={mode === m}
              className={`btn ${mode === m ? "bg-brand-red text-white" : "border border-white/20"}`}>
              {m === "entrega" ? "🛵 Entrega" : "🏪 Levantamento"}
            </button>
          ))}
        </div>
        {mode === "entrega" && zones.length === 0 && <p className="text-sm text-brand-yellow mt-3">As entregas ainda não estão disponíveis (zonas por configurar). Escolha levantamento ou use o WhatsApp.</p>}
        {mode === "levantamento" && (
          <p className="text-sm text-white/70 mt-3">{pickupAddress ? <>Levantar em: <b>{pickupAddress}</b>{pickupInstructions ? ` — ${pickupInstructions}` : ""}</> : "Endereço de levantamento ainda por configurar pela loja."}</p>
        )}
      </fieldset>

      <fieldset className="card p-4 grid gap-3 sm:grid-cols-2">
        <legend className="label px-1">Os seus dados</legend>
        <div><label className="label" htmlFor="name">Nome *</label><input id="name" className="input" autoComplete="name" required value={f.name} onChange={set("name")} /></div>
        <div><label className="label" htmlFor="phone">Telefone *</label><input id="phone" className="input" type="tel" inputMode="tel" autoComplete="tel" placeholder="84 123 4567" required value={f.phone} onChange={set("phone")} /></div>
        {mode === "entrega" ? (
          <>
            <div className="sm:col-span-2"><label className="label" htmlFor="zone">Zona de entrega *</label>
              <select id="zone" className="input" value={f.zone_id} onChange={set("zone_id")} required>
                <option value="">Escolha a zona…</option>
                {zones.map((z) => <option key={z.id} value={z.id}>{z.name} — {formatMT(z.fee)}{z.eta_minutes ? ` · ~${z.eta_minutes} min` : ""}</option>)}
              </select></div>
            <div><label className="label" htmlFor="bairro">Bairro</label><input id="bairro" className="input" value={f.bairro} onChange={set("bairro")} /></div>
            <div><label className="label" htmlFor="address">Endereço *</label><input id="address" className="input" autoComplete="street-address" value={f.address} onChange={set("address")} /></div>
            <div><label className="label" htmlFor="ref">Ponto de referência</label><input id="ref" className="input" value={f.reference_point} onChange={set("reference_point")} /></div>
            <div><label className="label" htmlFor="instr">Instruções adicionais</label><input id="instr" className="input" value={f.delivery_instructions} onChange={set("delivery_instructions")} /></div>
          </>
        ) : (
          <div><label className="label" htmlFor="pt">Hora pretendida *</label><input id="pt" type="time" className="input" value={f.pickup_time} onChange={set("pickup_time")} /></div>
        )}
        <div className="sm:col-span-2"><label className="label" htmlFor="notes">Observações</label><textarea id="notes" className="input" rows={2} maxLength={500} value={f.notes} onChange={set("notes")} /></div>
        <div><label className="label" htmlFor="promo">Código promocional</label><input id="promo" className="input uppercase" value={f.promo_code} onChange={set("promo_code")} /></div>
      </fieldset>

      <fieldset className="card p-4 space-y-3">
        <legend className="label px-1">Pagamento</legend>
        <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Forma de pagamento">
          {methods[mode].map((m) => (
            <button type="button" key={m.id} role="radio" aria-checked={method === m.id} onClick={() => setMethod(m.id)}
              className={`btn text-sm ${method === m.id ? "bg-brand-red text-white" : "border border-white/20"}`}>{m.label}</button>
          ))}
        </div>
        {manual && isManualMethod(method) && (
          <div className="rounded-xl border border-brand-yellow/40 bg-brand-yellow/5 p-3 space-y-3">
            <p className="font-semibold">Como pagar por {method === "mpesa" ? "M-Pesa" : "e-Mola"}</p>
            <ol className="list-decimal pl-5 text-sm space-y-1">
              {manualPaymentSteps({ method, total: quote?.total ?? 0, number: paymentNumber, name: paymentName }).map((t, i) => <li key={i}>{quote ? t : t.replace(/exactamente .*? para/, "exactamente o total para")}</li>)}
            </ol>
            <p className="text-lg font-black text-brand-yellow">Número: {formatMzNumber(paymentNumber)} · Total: {quote ? formatMT(quote.total) : "…"}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div><label className="label" htmlFor="payref">Referência / ID da transacção *</label>
                <input id="payref" className="input uppercase" autoComplete="off" maxLength={60} placeholder="ex.: 8C4X2ABC9" value={payRef} onChange={(e) => setPayRef(e.target.value)} />
                {payRef && !isValidReference(payRef) && <p className="text-xs text-brand-red mt-1">Use 4 a 40 letras ou números.</p>}</div>
              <div><label className="label" htmlFor="paysender">Número que enviou (opcional)</label>
                <input id="paysender" className="input" type="tel" inputMode="tel" placeholder="84 123 4567" maxLength={20} value={paySender} onChange={(e) => setPaySender(e.target.value)} /></div>
            </div>
            <p className="text-xs text-white/60">O pedido fica com <b>pagamento pendente</b> até a FUD HUB confirmar a transferência.</p>
          </div>
        )}
        {!manual && method && <p className="text-sm text-white/70">Paga em dinheiro {mode === "entrega" ? "ao estafeta, na entrega" : "no balcão, ao levantar"}.</p>}
      </fieldset>

      <section className="card p-4 space-y-1" aria-live="polite">
        <h2 className="font-bold mb-2">Resumo (calculado pelo servidor)</h2>
        {quote?.items?.map((it, i) => (
          <div key={i} className="flex justify-between text-sm"><span>{it.quantity}x {it.product_name} <span className="text-white/50">({formatMT(it.unit_price)})</span></span><span>{formatMT(it.line_total)}</span></div>
        ))}
        <hr className="border-white/10 my-2" />
        <Row label="Subtotal" value={quote ? formatMT(quote.subtotal) : "…"} />
        {quote && quote.discount > 0 && <Row label="Desconto" value={`−${formatMT(quote.discount)}`} />}
        <Row label="Taxa de entrega" value={mode === "levantamento" ? formatMT(0) : zone ? formatMT(quote?.delivery_fee ?? zone.fee) : "escolha a zona"} />
        <Row label="Total" value={quote ? formatMT(quote.total) : "…"} big />
        {mode === "entrega" && zone?.eta_minutes && <p className="text-sm text-white/60">Tempo estimado: ~{zone.eta_minutes} min</p>}
        {quoteErrors.length > 0 && <p className="text-sm text-brand-red">{humanizeError("FH:" + quoteErrors.join(","))}</p>}
      </section>

      {error && <p role="alert" className="card p-4 border-brand-red text-brand-red">{error}</p>}

      <div className="grid gap-3 sm:grid-cols-2">
        <button type="submit" className="btn-red text-lg" disabled={!canSubmit || !!busy}>{busy === "app" ? "A enviar…" : "Finalizar pedido"}</button>
        <button type="button" className="btn bg-[#25D366] text-white text-lg" disabled={!canSubmit || !!busy} onClick={() => submit("whatsapp")}>
          <WhatsAppIcon /> {busy === "whatsapp" ? "A preparar…" : "Enviar pelo WhatsApp"}
        </button>
      </div>
      <p className="text-xs text-white/50">Ao enviar pelo WhatsApp, o pedido fica registado como “iniciado”; só é confirmado quando a FUD HUB o confirmar.</p>
    </form>
  );
}
function Row({ label, value, big }: { label: string; value: string; big?: boolean }) {
  return <div className={`flex justify-between ${big ? "text-xl font-black text-brand-yellow" : ""}`}><span>{label}</span><span>{value}</span></div>;
}
