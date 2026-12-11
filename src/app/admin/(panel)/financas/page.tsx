"use client";
import { useEffect, useMemo, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { CrudManager } from "@/components/admin/CrudManager";
import { SettingsForm } from "@/components/admin/SettingsForm";
import { loadFinanceReport, SUMMARY_ROWS, type FinanceReport } from "@/lib/finance-data";
import { periodRange, type Period } from "@/lib/finance";
import { formatMT } from "@/lib/money";

const CATS = [["ingredientes", "Compra de ingredientes"], ["embalagens", "Compra de embalagens"], ["transporte", "Transporte"], ["energia", "Energia"], ["agua", "Água"], ["internet", "Internet"], ["salarios", "Salários"], ["manutencao", "Manutenção"], ["publicidade", "Publicidade"], ["outras", "Outras despesas"]].map(([value, label]) => ({ value, label }));
const METHODS = [["dinheiro", "Dinheiro"], ["mpesa", "M-Pesa"], ["emola", "e-Mola"], ["transferencia", "Transferência"], ["cartao", "Cartão"], ["outro", "Outro"]].map(([value, label]) => ({ value, label }));

export default function FinanceAdmin() {
  const sb = useMemo(() => supabaseBrowser(), []);
  const [period, setPeriod] = useState<Period>("mes");
  const [rep, setRep] = useState<FinanceReport | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => { const r = periodRange(period); loadFinanceReport(sb, r.from, r.to).then(setRep); }, [sb, period, tick]);
  const refresh = () => setTick((t) => t + 1);
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap gap-2 items-center">
        <h1 className="text-xl font-bold mr-auto">Finanças</h1>
        {(["dia", "semana", "mes", "ano"] as Period[]).map((p) => <button key={p} onClick={() => setPeriod(p)} className={`btn-sm btn ${period === p ? "bg-brand-red" : "border border-white/20"}`}>{{ dia: "Hoje", semana: "Semana", mes: "Mês", ano: "Ano" }[p]}</button>)}
      </div>
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        {rep && SUMMARY_ROWS.map(([k, label]) => (
          <div key={k} className={`card p-3 ${["netProfit", "cashBalance"].includes(k) ? "border-brand-yellow/50" : ""}`}>
            <p className="text-xs text-white/60">{label}</p>
            <p className={`text-xl font-black ${Number(rep.summary[k]) < 0 ? "text-brand-red" : ""}`}>{k === "orders" ? String(rep.summary[k]) : formatMT(rep.summary[k] as number)}</p>
          </div>
        ))}
      </div>
      <p className="text-xs text-white/50">Receita ≠ lucro ≠ caixa. Lucro bruto = vendas − CMV; lucro líquido = lucro bruto − despesas; saldo de caixa = saldo inicial + entradas − saídas. Encomendas não pagas ficam em “por receber”.</p>

      <CrudManager table="expenses" title="Despesas" orderBy="expense_date" filter={{ is_test: false }} searchKeys={["description"]} onChanged={refresh}
        fields={[
          { key: "expense_date", label: "Data", type: "date", required: true },
          { key: "description", label: "Descrição", type: "text", required: true },
          { key: "category", label: "Categoria", type: "select", required: true, choices: CATS },
          { key: "amount", label: "Valor (MT)", type: "money", required: true },
          { key: "payment_method", label: "Método de pagamento", type: "select", required: true, choices: METHODS },
          { key: "receipt_path", label: "Comprovativo (opcional)", type: "file", bucket: "receipts", folder: "expenses", storePath: true, accept: "image/*,application/pdf", hideInTable: true },
          { key: "notes", label: "Observações", type: "textarea", hideInTable: true },
        ]}
        defaults={{ expense_date: new Date(Date.now() + 2 * 3600e3).toISOString().slice(0, 10), category: "outras", payment_method: "dinheiro" }}
        extraActions={(r) => r.receipt_path ? <button className="btn-ghost btn-sm" onClick={async () => {
          const { data } = await sb.storage.from("receipts").createSignedUrl(String(r.receipt_path), 120);
          if (data?.signedUrl) window.open(data.signedUrl, "_blank", "noopener");
        }}>Comprovativo</button> : null} />

      <CrudManager table="financial_incomes" title="Outras receitas" orderBy="income_date" filter={{ is_test: false }} onChanged={refresh}
        fields={[
          { key: "income_date", label: "Data", type: "date", required: true },
          { key: "description", label: "Descrição", type: "text", required: true },
          { key: "amount", label: "Valor (MT)", type: "money", required: true },
          { key: "method", label: "Método", type: "select", required: true, choices: METHODS },
          { key: "notes", label: "Observações", type: "textarea", hideInTable: true },
        ]}
        defaults={{ income_date: new Date(Date.now() + 2 * 3600e3).toISOString().slice(0, 10), method: "dinheiro" }} />

      <SettingsForm title="Saldo inicial de caixa" fields={[
        { key: "opening_cash_balance", label: "Saldo inicial (MT)", type: "money", isPublic: false },
        { key: "opening_cash_date", label: "Data do saldo inicial", type: "date", isPublic: false, help: "O saldo de caixa soma os movimentos a partir desta data." },
      ]} />

      <section><h2 className="text-xl font-bold mb-2">Movimentos de caixa do período</h2>
        <div className="card overflow-x-auto"><table className="tbl"><thead><tr><th>Data</th><th>Tipo</th><th>Origem</th><th>Descrição</th><th>Valor</th></tr></thead>
          <tbody>{(rep?.cash ?? []).map((c, i) => <tr key={i}><td>{c.movement_date}</td><td className={c.direction === "entrada" ? "text-green-300" : "text-red-300"}>{c.direction}</td><td>{c.source}</td><td>{c.description}</td><td>{formatMT(c.amount)}</td></tr>)}</tbody></table></div>
      </section>
    </div>
  );
}
