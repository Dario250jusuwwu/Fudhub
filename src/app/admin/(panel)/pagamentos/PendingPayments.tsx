"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { formatMT } from "@/lib/money";
import { PAYMENT_METHOD_LABEL, humanizeError } from "@/lib/order-status";

interface P { id: string; method: string; amount: number; status: string; provider_ref: string | null; created_at: string; confirmed_at: string | null; orders: { id: string; code: string; customer_name: string; status: string } }

export function PendingPayments() {
  const sb = useMemo(() => supabaseBrowser(), []);
  const [rows, setRows] = useState<P[]>([]);
  const [status, setStatus] = useState("pendente");
  const [msg, setMsg] = useState<string | null>(null);
  const load = useCallback(async () => {
    const { data } = await sb.from("payments").select("*, orders(id,code,customer_name,status)").eq("status", status).order("created_at", { ascending: false }).limit(200);
    setRows((data ?? []) as P[]);
  }, [sb, status]);
  useEffect(() => { load(); }, [load]);
  async function confirmPay(p: P) {
    let ref: string | null = null;
    if (p.method === "mpesa" || p.method === "emola") { ref = prompt("Referência da transacção:"); if (!ref) return; }
    if (!confirm(`Confirmar recebimento de ${formatMT(p.amount)} (${p.orders.code})?`)) return;
    const { error } = await sb.rpc("admin_confirm_payment", { p_order_id: p.orders.id, p_method: p.method, p_reference: ref });
    setMsg(error ? humanizeError(error.message) : "Pagamento confirmado e registado no caixa."); load();
  }
  return (
    <div className="card p-5">
      <div className="flex flex-wrap gap-2 items-center mb-3">
        <h2 className="text-xl font-bold mr-auto">Estado dos pagamentos</h2>
        {["pendente", "confirmado", "falhado", "reembolsado"].map((s) => <button key={s} className={`btn-sm btn ${status === s ? "bg-brand-red" : "border border-white/20"}`} onClick={() => setStatus(s)}>{s}</button>)}
      </div>
      {msg && <p className="text-sm text-brand-yellow mb-2">{msg}</p>}
      <div className="overflow-x-auto"><table className="tbl">
        <thead><tr><th>Pedido</th><th>Cliente</th><th>Método</th><th>Valor</th><th>Data</th><th>Ref.</th><th /></tr></thead>
        <tbody>
          {rows.length === 0 && <tr><td colSpan={7} className="text-center text-white/50 py-4">Sem pagamentos neste estado.</td></tr>}
          {rows.map((p) => (
            <tr key={p.id}><td>{p.orders?.code}</td><td>{p.orders?.customer_name}</td><td>{PAYMENT_METHOD_LABEL[p.method]}</td><td>{formatMT(p.amount)}</td>
              <td>{new Date(p.created_at).toLocaleString("pt-PT", { timeZone: "Africa/Maputo" })}</td><td>{p.provider_ref ?? "—"}</td>
              <td>{p.status === "pendente" && p.orders?.status !== "cancelado" && <button className="btn-red btn-sm" onClick={() => confirmPay(p)}>Confirmar recebido</button>}</td></tr>
          ))}
        </tbody>
      </table></div>
    </div>
  );
}
