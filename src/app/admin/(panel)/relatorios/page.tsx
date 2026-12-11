"use client";
import { useEffect, useMemo, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { loadFinanceReport, SUMMARY_ROWS, type FinanceReport } from "@/lib/finance-data";
import { periodRange, type Period } from "@/lib/finance";
import { formatMT } from "@/lib/money";
import { BarChart } from "@/components/admin/BarChart";

type P = Period | "personalizado";
export default function ReportsAdmin() {
  const sb = useMemo(() => supabaseBrowser(), []);
  const [p, setP] = useState<P>("mes");
  const [cf, setCf] = useState(""); const [ct, setCt] = useState("");
  const [rep, setRep] = useState<FinanceReport | null>(null);
  const range = useMemo(() => {
    if (p !== "personalizado") return periodRange(p);
    if (!cf || !ct) return null;
    return { from: new Date(cf + "T00:00:00+02:00"), to: new Date(new Date(ct + "T00:00:00+02:00").getTime() + 864e5) };
  }, [p, cf, ct]);
  useEffect(() => { if (range) loadFinanceReport(sb, range.from, range.to).then(setRep); }, [sb, range]);
  const exportUrl = (fmt: string) => range ? `/api/admin/reports?format=${fmt}&from=${range.from.toISOString()}&to=${range.to.toISOString()}` : "#";
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2 items-end">
        <h1 className="text-xl font-bold mr-auto">Relatórios</h1>
        {(["dia", "semana", "mes", "ano", "personalizado"] as P[]).map((x) => <button key={x} onClick={() => setP(x)} className={`btn-sm btn ${p === x ? "bg-brand-red" : "border border-white/20"}`}>{{ dia: "Diário", semana: "Semanal", mes: "Mensal", ano: "Anual", personalizado: "Personalizado" }[x]}</button>)}
        {p === "personalizado" && <><input type="date" className="input py-2 w-auto" value={cf} onChange={(e) => setCf(e.target.value)} /><input type="date" className="input py-2 w-auto" value={ct} onChange={(e) => setCt(e.target.value)} /></>}
        <a href={exportUrl("pdf")} className="btn-yellow btn-sm">Exportar PDF</a>
        <a href={exportUrl("xlsx")} className="btn-ghost btn-sm">Exportar Excel</a>
      </div>
      {!rep ? <p className="text-white/50">Escolha o período.</p> : <>
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="card p-4"><h2 className="font-bold mb-2">Resumo</h2><table className="tbl"><tbody>
            {SUMMARY_ROWS.map(([k, label]) => <tr key={k}><td>{label}</td><td className="text-right font-semibold">{k === "orders" ? String(rep.summary[k]) : formatMT(rep.summary[k] as number)}</td></tr>)}
          </tbody></table></div>
          <div className="card p-4"><h2 className="font-bold mb-2">Vendas por dia</h2><BarChart data={rep.daily.map((x) => ({ label: x.day.slice(8, 10) + "/" + x.day.slice(5, 7), value: x.sales }))} />
            <h3 className="font-bold mt-4 mb-1">Despesas por categoria</h3>
            {Object.entries(rep.summary.expensesByCategory).map(([k, v]) => <div key={k} className="flex justify-between text-sm"><span>{k}</span><span>{formatMT(v)}</span></div>)}
            {Object.keys(rep.summary.expensesByCategory).length === 0 && <p className="text-sm text-white/50">Sem despesas.</p>}
          </div>
        </div>
        {[["Por produto", rep.byProduct], ["Por categoria", rep.byCategory]].map(([title, rows]) => (
          <div key={title as string} className="card p-4 overflow-x-auto"><h2 className="font-bold mb-2">{title as string}</h2><table className="tbl">
            <thead><tr><th>Nome</th><th>Quantidade</th><th>Vendas</th><th>Custo</th><th>Lucro bruto</th></tr></thead>
            <tbody>{(rows as FinanceReport["byProduct"]).map((r) => <tr key={r.key}><td>{r.key}</td><td>{r.quantity}</td><td>{formatMT(r.revenue)}</td><td>{formatMT(r.cost)}</td><td>{formatMT(r.profit)}</td></tr>)}</tbody></table></div>
        ))}
        <div className="card p-4 overflow-x-auto"><h2 className="font-bold mb-2">Desperdício, perdas e consumo interno</h2><table className="tbl">
          <thead><tr><th>Data</th><th>Ingrediente</th><th>Tipo</th><th>Quantidade</th><th>Custo</th></tr></thead>
          <tbody>{rep.waste.map((w, i) => <tr key={i}><td>{new Date(w.created_at).toLocaleDateString("pt-PT", { timeZone: "Africa/Maputo" })}</td><td>{w.ingredient}</td><td>{w.kind}</td><td>{Math.abs(w.quantity)} {w.unit}</td><td>{formatMT(Math.abs(w.quantity) * w.unit_cost)}</td></tr>)}</tbody></table></div>
      </>}
    </div>
  );
}
