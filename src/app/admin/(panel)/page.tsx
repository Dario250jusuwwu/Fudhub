"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { loadFinanceReport, type FinanceReport } from "@/lib/finance-data";
import { periodRange } from "@/lib/finance";
import { formatMT } from "@/lib/money";
import { stockLevel } from "@/lib/stock";
import { BarChart } from "@/components/admin/BarChart";

export default function Dashboard() {
  const sb = useMemo(() => supabaseBrowser(), []);
  const [day, setDay] = useState<FinanceReport | null>(null);
  const [week, setWeek] = useState<FinanceReport | null>(null);
  const [month, setMonth] = useState<FinanceReport | null>(null);
  const [counts, setCounts] = useState({ total: 0, pending: 0, done: 0 });
  const [low, setLow] = useState<Array<{ name: string; unit: string; q: number; min: number }>>([]);
  const [last14, setLast14] = useState<FinanceReport | null>(null);

  useEffect(() => {
    loadFinanceReport(sb, periodRange("dia").from, periodRange("dia").to).then(setDay);
    loadFinanceReport(sb, periodRange("semana").from, periodRange("semana").to).then(setWeek);
    loadFinanceReport(sb, periodRange("mes").from, periodRange("mes").to).then(setMonth);
    loadFinanceReport(sb, new Date(periodRange("dia").from.getTime() - 13 * 864e5), periodRange("dia").to).then(setLast14);
    Promise.all([
      sb.from("orders").select("id", { count: "exact", head: true }).eq("is_test", false),
      sb.from("orders").select("id", { count: "exact", head: true }).eq("is_test", false).in("status", ["recebido", "confirmado", "em_preparacao", "pronto", "saiu_entrega"]),
      sb.from("orders").select("id", { count: "exact", head: true }).eq("is_test", false).eq("status", "concluido"),
    ]).then(([a, b, c]) => setCounts({ total: a.count ?? 0, pending: b.count ?? 0, done: c.count ?? 0 }));
    sb.from("ingredients").select("name,unit,min_stock,inventory(quantity)").eq("active", true).eq("is_test", false).then(({ data }) => {
      setLow(((data ?? []) as unknown as Array<{ name: string; unit: string; min_stock: number; inventory: { quantity: number } | null }>)
        .map((i) => ({ name: i.name, unit: i.unit, q: Number(i.inventory?.quantity ?? 0), min: Number(i.min_stock) }))
        .filter((i) => i.min > 0 && stockLevel(i.q, i.min) !== "ok"));
    });
  }, [sb]);

  const chart = useMemo(() => {
    if (!last14) return [];
    const out: Array<{ label: string; value: number }> = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(Date.now() + 2 * 3600e3 - i * 864e5).toISOString().slice(0, 10);
      out.push({ label: d.slice(8, 10) + "/" + d.slice(5, 7), value: last14.daily.find((x) => x.day === d)?.sales ?? 0 });
    }
    return out;
  }, [last14]);

  const m = month?.summary;
  return (
    <div className="space-y-6">
      <h1 className="h-display text-3xl">Painel</h1>
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <Kpi label="Vendas de hoje" value={day ? formatMT(day.summary.salesRevenue) : "…"} />
        <Kpi label="Vendas da semana" value={week ? formatMT(week.summary.salesRevenue) : "…"} />
        <Kpi label="Vendas do mês" value={m ? formatMT(m.salesRevenue) : "…"} />
        <Kpi label="Recebido no mês" value={m ? formatMT(m.salesPaid) : "…"} hint={m ? `Por receber: ${formatMT(m.receivable)}` : undefined} />
        <Kpi label="Total de encomendas" value={String(counts.total)} />
        <Kpi label="Encomendas pendentes" value={String(counts.pending)} accent href="/admin/encomendas?estado=activos" />
        <Kpi label="Encomendas concluídas" value={String(counts.done)} />
        <Kpi label="Receita total (mês)" value={m ? formatMT(m.salesRevenue + m.otherIncome) : "…"} />
        <Kpi label="Despesas (mês)" value={m ? formatMT(m.expenses) : "…"} />
        <Kpi label="Custo dos produtos vendidos" value={m ? formatMT(m.cogs) : "…"} />
        <Kpi label="Lucro bruto (mês)" value={m ? formatMT(m.grossProfit) : "…"} />
        <Kpi label="Lucro líquido estimado (mês)" value={m ? formatMT(m.netProfit) : "…"} accent />
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="card p-4 lg:col-span-2"><h2 className="font-bold mb-2">Vendas — últimos 14 dias</h2><BarChart data={chart} /></div>
        <div className="card p-4"><h2 className="font-bold mb-2">Produtos mais vendidos (mês)</h2>
          {(month?.byProduct ?? []).slice(0, 6).map((p) => <div key={p.key} className="flex justify-between text-sm py-1 border-b border-white/5"><span>{p.key}</span><span>{p.quantity} · {formatMT(p.revenue)}</span></div>)}
          {month && month.byProduct.length === 0 && <p className="text-white/50 text-sm">Sem vendas este mês.</p>}
        </div>
      </div>
      <div className="card p-4"><div className="flex"><h2 className="font-bold mb-2 mr-auto">Produtos/ingredientes com pouco stock</h2><Link href="/admin/stock" className="text-sm underline">Stock</Link></div>
        {low.length === 0 ? <p className="text-white/50 text-sm">Nenhum alerta (ou stock mínimo ainda não definido).</p> :
          <ul className="grid sm:grid-cols-2 gap-2">{low.map((l) => <li key={l.name} className="flex justify-between text-sm"><span>{l.name}</span><span className={l.q <= 0 ? "text-brand-red font-bold" : "text-brand-yellow"}>{l.q} {l.unit} (mín. {l.min})</span></li>)}</ul>}
      </div>
    </div>
  );
}
function Kpi({ label, value, hint, accent, href }: { label: string; value: string; hint?: string; accent?: boolean; href?: string }) {
  const body = <div className={`card p-4 h-full ${accent ? "border-brand-red/50" : ""}`}><p className="text-xs text-white/60">{label}</p><p className={`text-2xl font-black ${accent ? "text-brand-yellow" : ""}`}>{value}</p>{hint && <p className="text-xs text-white/50">{hint}</p>}</div>;
  return href ? <Link href={href}>{body}</Link> : body;
}
