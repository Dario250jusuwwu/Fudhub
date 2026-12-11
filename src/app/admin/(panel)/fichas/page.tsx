"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { formatMT, round2 } from "@/lib/money";
import { maxUnits, type RecipeItem } from "@/lib/stock";

interface Prod { id: string; name: string; price: number }
interface Ing { id: string; name: string; unit: string; unit_cost: number; inventory: { quantity: number } | null }
interface Item { id: string; recipe_id: string; ingredient_id: string; quantity: number; recipes: { product_id: string } }

/** Fichas técnicas: composição de cada produto, custo de produção e margem. */
export default function RecipesAdmin() {
  const sb = useMemo(() => supabaseBrowser(), []);
  const [prods, setProds] = useState<Prod[]>([]);
  const [ings, setIngs] = useState<Ing[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [recipes, setRecipes] = useState<Array<{ id: string; product_id: string }>>([]);
  const [sel, setSel] = useState<string>("");
  const [add, setAdd] = useState({ ingredient: "", quantity: "" });
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [p, i, r, it] = await Promise.all([
      sb.from("products").select("id,name,price").eq("is_test", false).order("sort_order"),
      sb.from("ingredients").select("id,name,unit,unit_cost,inventory(quantity)").eq("active", true).order("name"),
      sb.from("recipes").select("id,product_id"),
      sb.from("recipe_items").select("id,recipe_id,ingredient_id,quantity,recipes(product_id)"),
    ]);
    setProds((p.data ?? []) as Prod[]); setIngs((i.data ?? []) as unknown as Ing[]); setRecipes(r.data ?? []); setItems((it.data ?? []) as unknown as Item[]);
  }, [sb]);
  useEffect(() => { load(); }, [load]);

  const ingById = (id: string) => ings.find((x) => x.id === id);
  const recipeItems: RecipeItem[] = items.map((x) => ({ product_id: x.recipes.product_id, ingredient_id: x.ingredient_id, quantity: Number(x.quantity) }));
  const inventory = Object.fromEntries(ings.map((i) => [i.id, Number(i.inventory?.quantity ?? 0)]));
  const cost = (pid: string) => round2(recipeItems.filter((r) => r.product_id === pid).reduce((a, r) => a + r.quantity * Number(ingById(r.ingredient_id)?.unit_cost ?? 0), 0));

  async function addItem(e: React.FormEvent) {
    e.preventDefault(); setMsg(null);
    let recipe = recipes.find((r) => r.product_id === sel);
    if (!recipe) {
      const { data, error } = await sb.from("recipes").insert({ product_id: sel }).select("id,product_id").single();
      if (error) { setMsg(error.message); return; }
      recipe = data;
    }
    const { error } = await sb.from("recipe_items").upsert({ recipe_id: recipe!.id, ingredient_id: add.ingredient, quantity: Number(add.quantity) }, { onConflict: "recipe_id,ingredient_id" });
    if (error) setMsg(error.message); else { setAdd({ ingredient: "", quantity: "" }); load(); }
  }
  async function updateQty(id: string, q: number) { if (q > 0) { await sb.from("recipe_items").update({ quantity: q }).eq("id", id); load(); } }
  async function removeItem(id: string) { await sb.from("recipe_items").delete().eq("id", id); load(); }

  const p = prods.find((x) => x.id === sel);
  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold">Fichas técnicas (receitas)</h1>
      <p className="text-sm text-white/60">Defina os ingredientes consumidos por cada unidade vendida. O stock é descontado automaticamente ao confirmar a encomenda e o custo entra no CMV.</p>
      <div className="card overflow-x-auto"><table className="tbl">
        <thead><tr><th>Produto</th><th>Preço</th><th>Custo de produção</th><th>Lucro bruto/unid.</th><th>Margem</th><th>Pode fazer</th><th /></tr></thead>
        <tbody>{prods.map((x) => {
          const has = recipeItems.some((r) => r.product_id === x.id);
          const c = cost(x.id); const m = Number(x.price) > 0 ? ((Number(x.price) - c) / Number(x.price)) * 100 : 0;
          const units = maxUnits(x.id, recipeItems, inventory);
          return <tr key={x.id} className={sel === x.id ? "bg-white/5" : ""}><td className="font-semibold">{x.name}</td><td>{formatMT(x.price)}</td>
            <td>{has ? formatMT(c) : <span className="text-brand-yellow">sem ficha</span>}</td><td>{has ? formatMT(round2(Number(x.price) - c)) : "—"}</td><td>{has ? `${m.toFixed(1)}%` : "—"}</td>
            <td>{units == null ? "—" : units === 0 ? <span className="text-brand-red font-bold">0 (sem ingredientes)</span> : `${units} unid.`}</td>
            <td><button className="btn-ghost btn-sm" onClick={() => setSel(x.id)}>Editar ficha</button></td></tr>;
        })}</tbody></table></div>

      {p && (
        <div className="card p-5 space-y-3">
          <h2 className="text-lg font-bold">{p.name} — composição</h2>
          <table className="tbl"><thead><tr><th>Ingrediente</th><th>Quantidade por unidade</th><th>Custo</th><th /></tr></thead>
            <tbody>{items.filter((x) => x.recipes.product_id === p.id).map((x) => {
              const ing = ingById(x.ingredient_id);
              return <tr key={x.id}><td>{ing?.name}</td>
                <td><input className="input py-1 w-28 inline-block" type="number" step="any" min={0} defaultValue={Number(x.quantity)} onBlur={(e) => updateQty(x.id, Number(e.target.value))} /> {ing?.unit}</td>
                <td>{formatMT(Number(x.quantity) * Number(ing?.unit_cost ?? 0))}</td><td><button className="btn-ghost btn-sm text-brand-red" onClick={() => removeItem(x.id)}>Remover</button></td></tr>;
            })}</tbody></table>
          <form onSubmit={addItem} className="flex flex-wrap gap-2 items-end">
            <div><label className="label">Ingrediente</label><select className="input" required value={add.ingredient} onChange={(e) => setAdd({ ...add, ingredient: e.target.value })}><option value="">—</option>{ings.map((i) => <option key={i.id} value={i.id}>{i.name} ({i.unit})</option>)}</select></div>
            <div><label className="label">Quantidade</label><input className="input w-32" type="number" step="any" min={0} required value={add.quantity} onChange={(e) => setAdd({ ...add, quantity: e.target.value })} /></div>
            <button className="btn-red">Adicionar</button>
          </form>
          {msg && <p className="text-sm text-brand-yellow">{msg}</p>}
          <p className="text-sm">Custo total: <b>{formatMT(cost(p.id))}</b> · Lucro bruto por unidade: <b>{formatMT(round2(Number(p.price) - cost(p.id)))}</b></p>
        </div>
      )}
    </div>
  );
}
