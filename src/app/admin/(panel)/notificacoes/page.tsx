"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabaseBrowser } from "@/lib/supabase/client";

interface N { id: number; kind: string; title: string; body: string | null; order_id: string | null; read_at: string | null; created_at: string }

export default function NotificationsAdmin() {
  const sb = useMemo(() => supabaseBrowser(), []);
  const [rows, setRows] = useState<N[]>([]);
  const load = useCallback(async () => {
    const { data } = await sb.from("notifications").select("*").order("id", { ascending: false }).limit(200);
    setRows((data ?? []) as N[]);
  }, [sb]);
  useEffect(() => { load(); const t = setInterval(load, 20000); return () => clearInterval(t); }, [load]);
  async function markAll() { await sb.from("notifications").update({ read_at: new Date().toISOString() }).is("read_at", null); load(); }
  async function mark(id: number) { await sb.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", id); load(); }
  return (
    <div className="space-y-3">
      <div className="flex items-center"><h1 className="text-xl font-bold mr-auto">Notificações</h1><button className="btn-ghost btn-sm" onClick={markAll}>Marcar todas como lidas</button></div>
      {rows.length === 0 && <p className="text-white/50">Sem notificações.</p>}
      <ul className="space-y-2">
        {rows.map((n) => (
          <li key={n.id} className={`card p-3 flex gap-3 items-start ${n.read_at ? "opacity-60" : "border-brand-red/40"}`}>
            <span className="text-xl">{n.kind.startsWith("stock") ? "📦" : n.kind === "nova_encomenda" ? "🆕" : "🍔"}</span>
            <div className="flex-1"><p className="font-semibold">{n.title}</p>{n.body && <p className="text-sm text-white/70">{n.body}</p>}
              <p className="text-xs text-white/40">{new Date(n.created_at).toLocaleString("pt-PT", { timeZone: "Africa/Maputo" })}</p></div>
            {n.order_id && <Link href={`/admin/encomendas?id=${n.order_id}`} className="btn-ghost btn-sm">Ver</Link>}
            {n.kind.startsWith("stock") && <Link href="/admin/stock" className="btn-ghost btn-sm">Stock</Link>}
            {!n.read_at && <button className="btn-ghost btn-sm" onClick={() => mark(n.id)}>Lida</button>}
          </li>
        ))}
      </ul>
    </div>
  );
}
