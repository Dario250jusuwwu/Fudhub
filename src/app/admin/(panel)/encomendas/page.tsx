"use client";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";
import { formatMT } from "@/lib/money";
import { allowedNextStatus, humanizeError, PAYMENT_METHOD_LABEL, PAYMENT_STATUS_LABEL, STATUS_LABEL, STATUS_ORDER, WHATSAPP_LABEL } from "@/lib/order-status";
import { whatsappLink } from "@/lib/whatsapp";
import type { Fulfillment, OrderStatus, PaymentStatus, WhatsAppStatus } from "@/lib/types";

interface Order {
  id: string; code: string; status: OrderStatus; whatsapp_status: WhatsAppStatus; channel: string; fulfillment: Fulfillment;
  customer_name: string; customer_phone: string; zone_name: string | null; bairro: string | null; address: string | null; reference_point: string | null;
  delivery_instructions: string | null; pickup_time: string | null; notes: string | null; subtotal: number; discount: number; delivery_fee: number; total: number;
  promo_code: string | null; payment_method: string; payment_status: PaymentStatus; cogs: number; stock_deducted_at: string | null; stock_reverted_at: string | null;
  cancel_reason: string | null; created_at: string; is_test: boolean;
  order_items: Array<{ id: string; product_name: string; quantity: number; unit_price: number; line_total: number; options: string[]; notes: string | null }>;
  order_status_history: Array<{ id: number; from_status: string | null; to_status: string; note: string | null; created_at: string }>;
}
const COLORS: Record<OrderStatus, string> = { recebido: "bg-blue-500/25 text-blue-200", confirmado: "bg-purple-500/25 text-purple-200", em_preparacao: "bg-brand-yellow/25 text-brand-yellow", pronto: "bg-green-500/25 text-green-200", saiu_entrega: "bg-orange-500/25 text-orange-200", concluido: "bg-white/10 text-white/70", cancelado: "bg-brand-red/25 text-red-300" };
const fmt = (s: string) => new Date(s).toLocaleString("pt-PT", { timeZone: "Africa/Maputo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

function OrdersInner() {
  const sb = useMemo(() => supabaseBrowser(), []);
  const sp = useSearchParams();
  const [rows, setRows] = useState<Order[]>([]);
  const [status, setStatus] = useState(sp.get("estado") ?? "activos");
  const [mode, setMode] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [q, setQ] = useState("");
  const [openId, setOpenId] = useState<string | null>(sp.get("id"));
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    let query = sb.from("orders").select("*, order_items(*), order_status_history(*)").order("created_at", { ascending: false }).limit(300);
    if (status === "activos") query = query.in("status", ["recebido", "confirmado", "em_preparacao", "pronto", "saiu_entrega"]);
    else if (status) query = query.eq("status", status);
    if (mode) query = query.eq("fulfillment", mode);
    if (from) query = query.gte("created_at", new Date(from + "T00:00:00+02:00").toISOString());
    if (to) query = query.lt("created_at", new Date(new Date(to + "T00:00:00+02:00").getTime() + 864e5).toISOString());
    const { data, error } = await query;
    if (error) setMsg(error.message); else setRows((data ?? []) as Order[]);
  }, [sb, status, mode, from, to]);
  useEffect(() => { load(); const t = setInterval(load, 20000); return () => clearInterval(t); }, [load]);

  const visible = rows.filter((o) => !q || [o.code, o.customer_name, o.customer_phone].some((x) => x.toLowerCase().includes(q.toLowerCase())));
  const open = rows.find((o) => o.id === openId) ?? null;

  async function setOrderStatus(o: Order, s: OrderStatus) {
    let note: string | null = null;
    if (s === "cancelado") { note = prompt("Motivo do cancelamento:") ?? ""; if (!confirm(`Cancelar ${o.code}?`)) return; }
    setBusy(true); setMsg(null);
    const { error } = await sb.rpc("admin_set_order_status", { p_order_id: o.id, p_status: s, p_note: note });
    setBusy(false);
    setMsg(error ? humanizeError(error.message) : `${o.code}: ${STATUS_LABEL[s]}`);
    load();
  }
  async function confirmPayment(o: Order) {
    let ref: string | null = null;
    if (o.payment_method === "mpesa" || o.payment_method === "emola") {
      ref = prompt("Referência da transacção (deixe vazio para usar a que o cliente indicou):", "");
      if (ref === null) return;
      ref = ref.trim() || null;
    }
    if (!confirm(`Confirmar que recebeu ${formatMT(o.total)}?`)) return;
    const { error } = await sb.rpc("admin_confirm_payment", { p_order_id: o.id, p_method: o.payment_method, p_reference: ref });
    setMsg(error ? humanizeError(error.message) : "Pagamento registado no caixa."); load();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 items-end">
        <h1 className="text-xl font-bold mr-auto">Encomendas</h1>
        <div><label className="label text-xs">Estado</label><select className="input py-2" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="activos">Em curso</option><option value="">Todos</option>{STATUS_ORDER.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</select></div>
        <div><label className="label text-xs">Modalidade</label><select className="input py-2" value={mode} onChange={(e) => setMode(e.target.value)}><option value="">Todas</option><option value="entrega">Entrega</option><option value="levantamento">Levantamento</option></select></div>
        <div><label className="label text-xs">De</label><input type="date" className="input py-2" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
        <div><label className="label text-xs">Até</label><input type="date" className="input py-2" value={to} onChange={(e) => setTo(e.target.value)} /></div>
        <div><label className="label text-xs">Pesquisar</label><input className="input py-2" placeholder="Código, nome, telefone" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      </div>
      {msg && <p className="text-sm text-brand-yellow" role="status">{msg}</p>}
      <div className="card overflow-x-auto"><table className="tbl">
        <thead><tr><th>Pedido</th><th>Data</th><th>Cliente</th><th>Modalidade</th><th>Estado</th><th>Total</th><th>Pagamento</th><th /></tr></thead>
        <tbody>
          {visible.length === 0 && <tr><td colSpan={8} className="text-center text-white/50 py-6">Sem encomendas.</td></tr>}
          {visible.map((o) => (
            <tr key={o.id} className={openId === o.id ? "bg-white/5" : ""}>
              <td className="font-bold">{o.code}{o.is_test && <span className="chip bg-white/10 ml-1">teste</span>}{o.channel === "whatsapp" && <span className="block text-xs text-[#25D366]">{WHATSAPP_LABEL[o.whatsapp_status]}</span>}</td>
              <td className="whitespace-nowrap">{fmt(o.created_at)}</td><td>{o.customer_name}<span className="block text-xs text-white/50">{o.customer_phone}</span></td>
              <td>{o.fulfillment === "entrega" ? `Entrega${o.zone_name ? ` · ${o.zone_name}` : ""}` : `Levantamento ${o.pickup_time ?? ""}`}</td>
              <td><span className={`chip ${COLORS[o.status]}`}>{STATUS_LABEL[o.status]}</span></td><td className="font-semibold">{formatMT(o.total)}</td>
              <td className="text-xs">{PAYMENT_METHOD_LABEL[o.payment_method]}<br /><span className={o.payment_status === "pago" ? "text-green-300" : "text-brand-yellow"}>{PAYMENT_STATUS_LABEL[o.payment_status]}</span></td>
              <td><button className="btn-ghost btn-sm" onClick={() => setOpenId(o.id === openId ? null : o.id)}>{o.id === openId ? "Fechar" : "Abrir"}</button></td>
            </tr>
          ))}
        </tbody>
      </table></div>

      {open && (
        <div className="card p-5 grid gap-5 lg:grid-cols-3">
          <div className="lg:col-span-2 space-y-3">
            <h2 className="text-2xl font-black">{open.code} <span className={`chip align-middle ${COLORS[open.status]}`}>{STATUS_LABEL[open.status]}</span></h2>
            <table className="tbl"><thead><tr><th>Produto</th><th>Qtd.</th><th>Preço</th><th>Total</th></tr></thead>
              <tbody>{open.order_items.map((i) => <tr key={i.id}><td>{i.product_name}{i.options?.length ? <span className="block text-xs text-white/60">{i.options.join(", ")}</span> : null}{i.notes && <span className="block text-xs text-brand-yellow">Obs.: {i.notes}</span>}</td><td>{i.quantity}</td><td>{formatMT(i.unit_price)}</td><td>{formatMT(i.line_total)}</td></tr>)}</tbody></table>
            <div className="text-sm space-y-1">
              <p>Subtotal {formatMT(open.subtotal)}{Number(open.discount) > 0 && ` · Desconto −${formatMT(open.discount)} (${open.promo_code ?? "automático"})`} · Taxa {formatMT(open.delivery_fee)} · <b>Total {formatMT(open.total)}</b></p>
              <p className="text-white/60">Custo dos ingredientes (CMV): {formatMT(open.cogs)} · Stock: {open.stock_reverted_at ? "revertido" : open.stock_deducted_at ? "descontado" : "ainda não descontado"}</p>
              {open.notes && <p>Observações: <b>{open.notes}</b></p>}
              {open.cancel_reason && <p className="text-brand-red">Motivo de cancelamento: {open.cancel_reason}</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              {allowedNextStatus(open.status, open.fulfillment).map((s) => (
                <button key={s} disabled={busy} onClick={() => setOrderStatus(open, s)} className={s === "cancelado" ? "btn-ghost btn-sm text-brand-red" : "btn-red btn-sm"}>{s === "cancelado" ? "Cancelar pedido" : `→ ${STATUS_LABEL[s]}`}</button>
              ))}
              {open.payment_status !== "pago" && open.status !== "cancelado" && <button className="btn-yellow btn-sm" onClick={() => confirmPayment(open)}>Confirmar pagamento recebido</button>}
            </div>
          </div>
          <div className="space-y-3 text-sm">
            <div><p className="text-white/60">Cliente</p><p className="font-semibold">{open.customer_name}</p><a className="text-[#25D366] underline" href={whatsappLink(`Olá ${open.customer_name}, aqui é a FUD HUB sobre o pedido ${open.code}.`, open.customer_phone.replace(/\D/g, "").replace(/^(8\d{8})$/, "258$1"))} target="_blank" rel="noopener noreferrer">{open.customer_phone} (WhatsApp)</a></div>
            {open.fulfillment === "entrega" ? (
              <div><p className="text-white/60">Entrega</p><p>{[open.zone_name, open.bairro, open.address].filter(Boolean).join(", ")}</p>{open.reference_point && <p>Ref.: {open.reference_point}</p>}{open.delivery_instructions && <p>Instr.: {open.delivery_instructions}</p>}</div>
            ) : <div><p className="text-white/60">Levantamento</p><p>Hora pretendida: {open.pickup_time ?? "—"}</p></div>}
            <div><p className="text-white/60">Histórico</p><ol className="space-y-1">{[...open.order_status_history].sort((a, b) => a.id - b.id).map((h) => <li key={h.id}>{fmt(h.created_at)} — {STATUS_LABEL[h.to_status as OrderStatus]}{h.note ? ` (${h.note})` : ""}</li>)}</ol></div>
          </div>
        </div>
      )}
    </div>
  );
}
export default function OrdersAdmin() { return <Suspense><OrdersInner /></Suspense>; }
