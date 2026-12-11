"use client";
import { useEffect, useMemo, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { CrudManager } from "@/components/admin/CrudManager";
import { formatMT } from "@/lib/money";

interface Stat { customer_id: string; n: number; total: number; last: string }

export default function CustomersAdmin() {
  const sb = useMemo(() => supabaseBrowser(), []);
  const [stats, setStats] = useState<Record<string, Stat>>({});
  const [selected, setSelected] = useState<string | null>(null);
  const [history, setHistory] = useState<Array<Record<string, string>>>([]);
  useEffect(() => {
    sb.from("orders").select("customer_id,total,created_at,status").neq("status", "cancelado").eq("is_test", false).limit(5000).then(({ data }) => {
      const m: Record<string, Stat> = {};
      for (const o of data ?? []) {
        if (!o.customer_id) continue;
        const s = (m[o.customer_id] ??= { customer_id: o.customer_id, n: 0, total: 0, last: o.created_at });
        s.n++; s.total += Number(o.total); if (o.created_at > s.last) s.last = o.created_at;
      }
      setStats(m);
    });
  }, [sb]);
  useEffect(() => {
    if (!selected) return;
    sb.from("orders").select("code,created_at,total,status,fulfillment").eq("customer_id", selected).order("created_at", { ascending: false }).limit(50)
      .then(({ data }) => setHistory((data ?? []) as Array<Record<string, string>>));
  }, [sb, selected]);
  return (
    <div className="space-y-6">
      <CrudManager table="customers" title="Clientes" searchKeys={["name", "phone", "email"]}
        fields={[
          { key: "name", label: "Nome", type: "text", required: true },
          { key: "phone", label: "Telefone", type: "text", required: true },
          { key: "email", label: "Email", type: "text" },
          { key: "notes", label: "Notas", type: "textarea", hideInTable: true },
        ]}
        extraActions={(r) => {
          const s = stats[r.id];
          return <>
            <span className="text-xs text-white/60 mr-2">{s ? `${s.n} pedidos · ${formatMT(s.total)}${s.n >= 3 ? " · ⭐ recorrente" : ""}` : "0 pedidos"}</span>
            <button className="btn-ghost btn-sm" onClick={() => setSelected(r.id)}>Histórico</button>
          </>;
        }} />
      {selected && (
        <div className="card p-4">
          <div className="flex justify-between"><h3 className="font-bold">Histórico de pedidos</h3><button className="btn-ghost btn-sm" onClick={() => setSelected(null)}>Fechar</button></div>
          <table className="tbl mt-2"><thead><tr><th>Pedido</th><th>Data</th><th>Modalidade</th><th>Estado</th><th>Total</th></tr></thead>
            <tbody>{history.map((o) => <tr key={o.code}><td>{o.code}</td><td>{new Date(o.created_at).toLocaleString("pt-PT", { timeZone: "Africa/Maputo" })}</td><td>{o.fulfillment}</td><td>{o.status}</td><td>{formatMT(o.total)}</td></tr>)}</tbody></table>
        </div>
      )}
      <CrudManager table="addresses" title="Endereços autorizados" select="*, customers(name)"
        fields={[
          { key: "customer_id", label: "Cliente", type: "relation", relation: { table: "customers", labelKey: "name" }, required: true },
          { key: "bairro", label: "Bairro", type: "text" },
          { key: "address", label: "Endereço", type: "text", required: true },
          { key: "reference_point", label: "Referência", type: "text" },
          { key: "instructions", label: "Instruções", type: "text", hideInTable: true },
          { key: "authorized", label: "Autorizado", type: "bool" },
        ]} defaults={{ authorized: true }} />
    </div>
  );
}
