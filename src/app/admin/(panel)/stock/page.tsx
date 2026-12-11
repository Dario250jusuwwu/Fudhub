"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { CrudManager } from "@/components/admin/CrudManager";
import { stockLevel } from "@/lib/stock";
import { formatMT } from "@/lib/money";
import { humanizeError } from "@/lib/order-status";

interface Ing { id: string; name: string; unit: string; unit_cost: number; min_stock: number; last_entry_at: string | null; supplier_id: string | null; inventory: { quantity: number } | null }
interface Mv { id: number; kind: string; quantity: number; unit_cost: number; notes: string | null; created_at: string; ingredients: { name: string; unit: string } | null; orders: { code: string } | null }

const KIND: Record<string, string> = { entrada: "Entrada", saida_venda: "Saída (venda)", reversao_venda: "Reversão (cancelamento)", desperdicio: "Desperdício", perda: "Perda", consumo_interno: "Consumo interno", ajuste: "Ajuste (contagem)" };

export default function StockAdmin() {
  const sb = useMemo(() => supabaseBrowser(), []);
  const [ings, setIngs] = useState<Ing[]>([]);
  const [moves, setMoves] = useState<Mv[]>([]);
  const [suppliers, setSuppliers] = useState<Array<{ id: string; name: string }>>([]);
  const [form, setForm] = useState({ ingredient: "", kind: "entrada", quantity: "", unit_cost: "", supplier: "", notes: "", expense: true });
  const [msg, setMsg] = useState<string | null>(null);
  const [filter, setFilter] = useState("");

  const load = useCallback(async () => {
    const [a, b, c] = await Promise.all([
      sb.from("ingredients").select("id,name,unit,unit_cost,min_stock,last_entry_at,supplier_id,inventory(quantity)").eq("active", true).order("name"),
      sb.from("stock_movements").select("id,kind,quantity,unit_cost,notes,created_at,ingredients(name,unit),orders(code)").order("id", { ascending: false }).limit(150),
      sb.from("suppliers").select("id,name").order("name"),
    ]);
    setIngs((a.data ?? []) as unknown as Ing[]); setMoves((b.data ?? []) as unknown as Mv[]); setSuppliers(c.data ?? []);
  }, [sb]);
  useEffect(() => { load(); }, [load]);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setMsg(null);
    const { error } = await sb.rpc("admin_stock_movement", {
      p_ingredient: form.ingredient, p_kind: form.kind, p_quantity: Number(form.quantity),
      p_unit_cost: form.kind === "entrada" && form.unit_cost !== "" ? Number(form.unit_cost) : null,
      p_supplier: form.supplier || null, p_notes: form.notes || null, p_create_expense: form.kind === "entrada" && form.expense,
    });
    if (error) setMsg(humanizeError(error.message)); else { setMsg("Movimento registado."); setForm((f) => ({ ...f, quantity: "", unit_cost: "", notes: "" })); load(); }
  }

  const qty = (i: Ing) => Number(i.inventory?.quantity ?? 0);
  const alerts = ings.filter((i) => stockLevel(qty(i), Number(i.min_stock)) !== "ok");
  const sel = ings.find((i) => i.id === form.ingredient);

  return (
    <div className="space-y-8">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="card p-4"><p className="text-sm text-white/60">Ingredientes</p><p className="text-3xl font-black">{ings.length}</p></div>
        <div className="card p-4"><p className="text-sm text-white/60">Stock baixo</p><p className="text-3xl font-black text-brand-yellow">{alerts.filter((i) => qty(i) > 0).length}</p></div>
        <div className="card p-4"><p className="text-sm text-white/60">Esgotados</p><p className="text-3xl font-black text-brand-red">{alerts.filter((i) => qty(i) <= 0).length}</p></div>
      </div>

      <form onSubmit={submit} className="card p-5 grid gap-3 sm:grid-cols-3">
        <h2 className="text-xl font-bold sm:col-span-3">Registar movimento de stock</h2>
        <div><label className="label">Ingrediente *</label><select className="input" required value={form.ingredient} onChange={(e) => setForm({ ...form, ingredient: e.target.value })}><option value="">—</option>{ings.map((i) => <option key={i.id} value={i.id}>{i.name} ({qty(i)} {i.unit})</option>)}</select></div>
        <div><label className="label">Tipo *</label><select className="input" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
          {["entrada", "desperdicio", "perda", "consumo_interno", "ajuste"].map((k) => <option key={k} value={k}>{KIND[k]}</option>)}</select></div>
        <div><label className="label">{form.kind === "ajuste" ? "Quantidade contada *" : "Quantidade *"} {sel ? `(${sel.unit})` : ""}</label><input className="input" type="number" min={0} step="any" required value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} /></div>
        {form.kind === "entrada" && <>
          <div><label className="label">Custo de aquisição por {sel?.unit ?? "unidade"} (MT)</label><input className="input" type="number" min={0} step="0.0001" value={form.unit_cost} onChange={(e) => setForm({ ...form, unit_cost: e.target.value })} /></div>
          <div><label className="label">Fornecedor</label><select className="input" value={form.supplier} onChange={(e) => setForm({ ...form, supplier: e.target.value })}><option value="">—</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
          <label className="flex items-center gap-2 mt-6"><input type="checkbox" className="w-5 h-5 accent-brand-red" checked={form.expense} onChange={(e) => setForm({ ...form, expense: e.target.checked })} /> Registar também como despesa (compra)</label>
        </>}
        <div className="sm:col-span-3"><label className="label">Observações</label><input className="input" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
        <div className="sm:col-span-3 flex items-center gap-3"><button className="btn-red">Registar</button>{msg && <span className="text-sm text-brand-yellow">{msg}</span>}</div>
      </form>

      <section className="space-y-2">
        <div className="flex items-center gap-2"><h2 className="text-xl font-bold mr-auto">Inventário</h2><input className="input max-w-xs py-2" placeholder="Filtrar…" value={filter} onChange={(e) => setFilter(e.target.value)} /></div>
        <div className="card overflow-x-auto"><table className="tbl">
          <thead><tr><th>Ingrediente</th><th>Disponível</th><th>Mínimo</th><th>Custo/unid.</th><th>Valor em stock</th><th>Última entrada</th><th>Estado</th></tr></thead>
          <tbody>{ings.filter((i) => !filter || i.name.toLowerCase().includes(filter.toLowerCase())).map((i) => {
            const lvl = stockLevel(qty(i), Number(i.min_stock));
            return <tr key={i.id}><td className="font-semibold">{i.name}</td><td>{qty(i)} {i.unit}</td><td>{Number(i.min_stock)} {i.unit}</td><td>{formatMT(i.unit_cost)}</td><td>{formatMT(qty(i) * Number(i.unit_cost))}</td>
              <td>{i.last_entry_at ? new Date(i.last_entry_at).toLocaleDateString("pt-PT", { timeZone: "Africa/Maputo" }) : "—"}</td>
              <td>{lvl === "ok" ? <span className="chip bg-green-600/30 text-green-300">OK</span> : lvl === "baixo" ? <span className="chip bg-brand-yellow/20 text-brand-yellow">Repor</span> : <span className="chip bg-brand-red/30 text-red-300">Esgotado</span>}</td></tr>;
          })}</tbody></table></div>
      </section>

      <CrudManager table="ingredients" title="Ingredientes (cadastro)" orderBy="name" ascending searchKeys={["name"]} filter={{ is_test: false }} onChanged={load}
        fields={[
          { key: "name", label: "Nome", type: "text", required: true },
          { key: "unit", label: "Unidade de medida", type: "select", required: true, choices: ["un", "kg", "g", "l", "ml", "fatia", "pacote", "caixa"].map((u) => ({ value: u, label: u })) },
          { key: "unit_cost", label: "Custo de aquisição/unid. (MT)", type: "money", step: "0.0001", help: "Actualizado automaticamente pela média ponderada das entradas." },
          { key: "min_stock", label: "Stock mínimo", type: "number" },
          { key: "supplier_id", label: "Fornecedor", type: "relation", relation: { table: "suppliers", labelKey: "name" } },
          { key: "active", label: "Activo", type: "bool" },
        ]} defaults={{ unit: "un", unit_cost: 0, min_stock: 0, active: true }} />

      <CrudManager table="suppliers" title="Fornecedores" orderBy="name" ascending onChanged={load}
        fields={[{ key: "name", label: "Nome", type: "text", required: true }, { key: "phone", label: "Telefone", type: "text" }, { key: "email", label: "Email", type: "text" }, { key: "notes", label: "Notas", type: "textarea", hideInTable: true }]} />

      <section>
        <h2 className="text-xl font-bold mb-2">Histórico de movimentos</h2>
        <div className="card overflow-x-auto"><table className="tbl">
          <thead><tr><th>Data</th><th>Ingrediente</th><th>Tipo</th><th>Quantidade</th><th>Custo</th><th>Encomenda</th><th>Obs.</th></tr></thead>
          <tbody>{moves.map((m) => <tr key={m.id}><td className="whitespace-nowrap">{new Date(m.created_at).toLocaleString("pt-PT", { timeZone: "Africa/Maputo" })}</td><td>{m.ingredients?.name}</td><td>{KIND[m.kind]}</td>
            <td className={Number(m.quantity) < 0 ? "text-red-300" : "text-green-300"}>{Number(m.quantity) > 0 ? "+" : ""}{Number(m.quantity)} {m.ingredients?.unit}</td><td>{formatMT(Math.abs(Number(m.quantity)) * Number(m.unit_cost))}</td><td>{m.orders?.code ?? "—"}</td><td>{m.notes}</td></tr>)}</tbody></table></div>
      </section>
    </div>
  );
}
