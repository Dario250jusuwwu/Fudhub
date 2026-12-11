"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { formatMT } from "@/lib/money";
import { PAYMENT_METHOD_LABEL, PAYMENT_RECORD_STATUS_LABEL, humanizeError } from "@/lib/order-status";

interface P {
  id: string; method: string; amount: number; status: string; provider_ref: string | null; sender_phone: string | null;
  source: string; note: string | null; reject_reason: string | null; created_at: string; confirmed_at: string | null;
  orders: { id: string; code: string; customer_name: string; customer_phone: string; status: string; total: number };
}
interface Ev { id: number; payment_id: string; from_status: string | null; to_status: string; reference: string | null; note: string | null; created_at: string }

const fmt = (d: string) => new Date(d).toLocaleString("pt-PT", { timeZone: "Africa/Maputo" });
const STATUSES = ["pendente", "confirmado", "rejeitado", "falhado", "reembolsado"];

export function PendingPayments() {
  const sb = useMemo(() => supabaseBrowser(), []);
  const [rows, setRows] = useState<P[]>([]);
  const [events, setEvents] = useState<Record<string, Ev[]>>({});
  const [open, setOpen] = useState<string | null>(null);
  const [status, setStatus] = useState("pendente");
  const [msg, setMsg] = useState<string | null>(null);
  const [reg, setReg] = useState({ code: "", method: "dinheiro_entrega", reference: "", note: "" });

  const load = useCallback(async () => {
    const { data } = await sb.from("payments").select("*, orders(id,code,customer_name,customer_phone,status,total)")
      .eq("status", status).order("created_at", { ascending: false }).limit(200);
    setRows((data ?? []) as P[]);
  }, [sb, status]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const ch = sb.channel("fh-payments").on("postgres_changes", { event: "*", schema: "public", table: "payments" }, () => load()).subscribe();
    return () => { sb.removeChannel(ch); };
  }, [sb, load]);

  async function history(id: string) {
    if (open === id) { setOpen(null); return; }
    const { data } = await sb.from("payment_events").select("*").eq("payment_id", id).order("id");
    setEvents((e) => ({ ...e, [id]: (data ?? []) as Ev[] })); setOpen(id);
  }
  async function confirmPay(p: P) {
    let ref: string | null = p.provider_ref;
    if ((p.method === "mpesa" || p.method === "emola") && !ref) { ref = prompt("Referência da transacção:"); if (!ref) return; }
    if (!confirm(`Confirmar que recebeu ${formatMT(p.amount)} por ${PAYMENT_METHOD_LABEL[p.method]}${ref ? ` (ref. ${ref})` : ""} — pedido ${p.orders.code}?`)) return;
    const { error } = await sb.rpc("admin_confirm_payment", { p_order_id: p.orders.id, p_method: p.method, p_reference: ref });
    setMsg(error ? humanizeError(error.message) : `Pagamento ${p.orders.code} confirmado e registado no caixa.`); load();
  }
  async function rejectPay(p: P) {
    const reason = prompt(`Motivo da rejeição (${p.orders.code}) — o cliente vê esta mensagem:`, "Transferência não encontrada");
    if (reason === null) return;
    const { error } = await sb.rpc("admin_reject_payment", { p_payment_id: p.id, p_reason: reason });
    setMsg(error ? humanizeError(error.message) : `Pagamento ${p.orders.code} rejeitado. O cliente pode indicar outra referência.`); load();
  }
  async function register(e: React.FormEvent) {
    e.preventDefault(); setMsg(null);
    const code = reg.code.trim().toUpperCase();
    const { data: o } = await sb.from("orders").select("id,code,total,payment_status").eq("code", code).maybeSingle();
    if (!o) { setMsg("Pedido não encontrado."); return; }
    if (o.payment_status === "pago") { setMsg("Este pedido já está pago."); return; }
    if (!confirm(`Registar ${formatMT(o.total)} recebidos por ${PAYMENT_METHOD_LABEL[reg.method]} no pedido ${o.code}?`)) return;
    const { error } = await sb.rpc("admin_register_payment", { p_order_id: o.id, p_method: reg.method, p_reference: reg.reference || null, p_note: reg.note || null });
    setMsg(error ? humanizeError(error.message) : `Pagamento do pedido ${o.code} registado no caixa.`);
    if (!error) setReg({ code: "", method: reg.method, reference: "", note: "" });
    load();
  }

  return (
    <div className="space-y-6">
      <div className="card p-5">
        <div className="flex flex-wrap gap-2 items-center mb-3">
          <h2 className="text-xl font-bold mr-auto">Pagamentos</h2>
          {STATUSES.map((s) => <button key={s} className={`btn-sm btn ${status === s ? "bg-brand-red" : "border border-white/20"}`} onClick={() => setStatus(s)}>{PAYMENT_RECORD_STATUS_LABEL[s]}</button>)}
        </div>
        {msg && <p className="text-sm text-brand-yellow mb-2" role="status">{msg}</p>}
        <div className="overflow-x-auto"><table className="tbl">
          <thead><tr><th>Pedido</th><th>Cliente</th><th>Método</th><th>Valor</th><th>Referência</th><th>Enviado de</th><th>Data</th><th /></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={8} className="text-center text-white/50 py-4">Sem pagamentos neste estado.</td></tr>}
            {rows.map((p) => (
              <FragmentRow key={p.id} p={p} open={open === p.id} events={events[p.id] ?? []}
                onHistory={() => history(p.id)} onConfirm={() => confirmPay(p)} onReject={() => rejectPay(p)} />
            ))}
          </tbody>
        </table></div>
      </div>

      <form onSubmit={register} className="card p-5 space-y-3">
        <h2 className="text-xl font-bold">Registar pagamento manualmente</h2>
        <p className="text-sm text-white/60">Para pedidos pagos em dinheiro, pelo WhatsApp ou transferência sem referência no site. O valor é o total do pedido e entra no caixa uma única vez.</p>
        <div className="grid gap-3 sm:grid-cols-4">
          <div><label className="label" htmlFor="rc">Código do pedido</label><input id="rc" className="input uppercase" placeholder="FH-1001" required value={reg.code} onChange={(e) => setReg({ ...reg, code: e.target.value })} /></div>
          <div><label className="label" htmlFor="rm">Método</label>
            <select id="rm" className="input" value={reg.method} onChange={(e) => setReg({ ...reg, method: e.target.value })}>
              {["dinheiro_entrega", "dinheiro_levantamento", "mpesa", "emola", "outro"].map((m) => <option key={m} value={m}>{PAYMENT_METHOD_LABEL[m]}</option>)}
            </select></div>
          <div><label className="label" htmlFor="rr">Referência {reg.method === "mpesa" || reg.method === "emola" ? "*" : ""}</label><input id="rr" className="input uppercase" value={reg.reference} required={reg.method === "mpesa" || reg.method === "emola"} onChange={(e) => setReg({ ...reg, reference: e.target.value })} /></div>
          <div><label className="label" htmlFor="rn">Nota</label><input id="rn" className="input" placeholder="ex.: pago pelo WhatsApp" value={reg.note} onChange={(e) => setReg({ ...reg, note: e.target.value })} /></div>
        </div>
        <button className="btn-red">Registar pagamento</button>
      </form>
    </div>
  );
}

function FragmentRow({ p, open, events, onHistory, onConfirm, onReject }: { p: P; open: boolean; events: Ev[]; onHistory: () => void; onConfirm: () => void; onReject: () => void }) {
  const actionable = p.status === "pendente" && p.orders?.status !== "cancelado";
  return (
    <>
      <tr>
        <td>{p.orders?.code}</td>
        <td>{p.orders?.customer_name}<br /><span className="text-xs text-white/50">{p.orders?.customer_phone}</span></td>
        <td>{PAYMENT_METHOD_LABEL[p.method]}</td>
        <td className="font-semibold">{formatMT(p.amount)}</td>
        <td className="font-mono">{p.provider_ref ?? "—"}{p.reject_reason && <><br /><span className="text-xs text-brand-red">{p.reject_reason}</span></>}{p.note && <><br /><span className="text-xs text-white/50">{p.note}</span></>}</td>
        <td>{p.sender_phone ?? "—"}</td>
        <td className="text-xs">{fmt(p.created_at)}</td>
        <td className="whitespace-nowrap space-x-1">
          {actionable && <button className="btn-red btn-sm" onClick={onConfirm}>Confirmar</button>}
          {actionable && <button className="btn-sm btn border border-white/20" onClick={onReject}>Rejeitar</button>}
          <button className="btn-sm btn border border-white/10" onClick={onHistory} aria-expanded={open}>Histórico</button>
        </td>
      </tr>
      {open && (
        <tr><td colSpan={8} className="bg-white/5">
          <ol className="text-sm space-y-1">
            {events.length === 0 && <li className="text-white/50">Sem histórico.</li>}
            {events.map((e) => <li key={e.id}>{fmt(e.created_at)} — {e.from_status ? `${PAYMENT_RECORD_STATUS_LABEL[e.from_status] ?? e.from_status} → ` : ""}{PAYMENT_RECORD_STATUS_LABEL[e.to_status] ?? e.to_status}{e.reference ? ` · ref. ${e.reference}` : ""}{e.note ? ` (${e.note})` : ""}</li>)}
          </ol>
        </td></tr>
      )}
    </>
  );
}
