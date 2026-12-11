"use client";
import { useEffect, useMemo, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";

interface L { id: number; actor_email: string | null; action: string; entity: string; entity_id: string | null; old_data: Record<string, unknown> | null; new_data: Record<string, unknown> | null; created_at: string }

function diff(a: Record<string, unknown> | null, b: Record<string, unknown> | null) {
  if (!a || !b) return null;
  return Object.keys(b).filter((k) => !["updated_at"].includes(k) && JSON.stringify(a[k]) !== JSON.stringify(b[k]))
    .map((k) => `${k}: ${JSON.stringify(a[k])} → ${JSON.stringify(b[k])}`).join("; ");
}

export default function ActivityAdmin() {
  const sb = useMemo(() => supabaseBrowser(), []);
  const [rows, setRows] = useState<L[]>([]);
  const [entity, setEntity] = useState("");
  useEffect(() => {
    let q = sb.from("activity_log").select("*").order("id", { ascending: false }).limit(300);
    if (entity) q = q.eq("entity", entity);
    q.then(({ data }) => setRows((data ?? []) as L[]));
  }, [sb, entity]);
  return (
    <div className="space-y-3">
      <div className="flex gap-2 items-center"><h1 className="text-xl font-bold mr-auto">Histórico de actividades</h1>
        <select className="input max-w-xs py-2" value={entity} onChange={(e) => setEntity(e.target.value)}>
          <option value="">Todas as tabelas</option>
          {["products", "categories", "orders", "payments", "expenses", "financial_incomes", "ingredients", "recipes", "recipe_items", "promotions", "delivery_zones", "settings", "ads", "customers", "admins"].map((t) => <option key={t}>{t}</option>)}
        </select></div>
      <p className="text-sm text-white/50">Registo só de leitura: ninguém o pode alterar ou apagar a partir da aplicação.</p>
      <div className="card overflow-x-auto"><table className="tbl">
        <thead><tr><th>Data</th><th>Quem</th><th>Acção</th><th>Tabela</th><th>Alterações</th></tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.id}><td className="whitespace-nowrap">{new Date(r.created_at).toLocaleString("pt-PT", { timeZone: "Africa/Maputo" })}</td><td>{r.actor_email ?? "sistema/cliente"}</td><td>{r.action}</td><td>{r.entity}</td>
            <td className="text-xs text-white/70 max-w-xl break-words">{r.action === "update" ? diff(r.old_data, r.new_data) : String((r.new_data ?? r.old_data)?.name ?? (r.new_data ?? r.old_data)?.code ?? (r.new_data ?? r.old_data)?.description ?? r.entity_id ?? "")}</td></tr>
        ))}</tbody>
      </table></div>
    </div>
  );
}
