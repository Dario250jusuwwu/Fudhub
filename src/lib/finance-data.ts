import type { SupabaseClient } from "@supabase/supabase-js";
import { computeFinance, groupSales, type FinanceSummary, type SalesGroup } from "./finance";

/** Recolhe da BD os dados de um período e aplica as fórmulas (cliente e servidor usam o mesmo código). */
export interface FinanceReport {
  from: string; to: string; summary: FinanceSummary; byProduct: SalesGroup[]; byCategory: SalesGroup[];
  cash: Array<{ movement_date: string; direction: string; amount: number; source: string; description: string | null }>;
  expenses: Array<{ expense_date: string; description: string; category: string; amount: number; payment_method: string }>;
  waste: Array<{ created_at: string; kind: string; quantity: number; unit_cost: number; ingredient: string; unit: string }>;
  daily: Array<{ day: string; sales: number }>;
}

const dayKey = (iso: string) => new Date(new Date(iso).getTime() + 2 * 3600e3).toISOString().slice(0, 10); // Maputo

export async function loadFinanceReport(sb: SupabaseClient, from: Date, to: Date): Promise<FinanceReport> {
  const f = from.toISOString(), t = to.toISOString();
  const fd = dayKey(f), td = dayKey(new Date(to.getTime() - 1).toISOString());
  const [orders, items, cash, expenses, moves, settings] = await Promise.all([
    sb.from("orders").select("id,total,cogs,status,payment_status,is_test,created_at").gte("created_at", f).lt("created_at", t).limit(20000),
    sb.from("order_items").select("product_name,category_name,quantity,line_total,unit_cost,orders!inner(status,is_test,created_at)").gte("orders.created_at", f).lt("orders.created_at", t).limit(50000),
    sb.from("cash_movements").select("movement_date,direction,amount,source,description,is_test").gte("movement_date", fd).lte("movement_date", td).order("movement_date").limit(20000),
    sb.from("expenses").select("expense_date,description,category,amount,payment_method,is_test").gte("expense_date", fd).lte("expense_date", td).order("expense_date").limit(20000),
    sb.from("stock_movements").select("created_at,kind,quantity,unit_cost,ingredients(name,unit)").gte("created_at", f).lt("created_at", t).limit(50000),
    sb.from("settings").select("key,value").in("key", ["opening_cash_balance", "opening_cash_date"]),
  ]);
  const set = Object.fromEntries((settings.data ?? []).map((r) => [r.key, r.value]));
  const openingDate = (set.opening_cash_date as string | null) ?? null;
  // saldo de caixa: acumulado desde a data do saldo inicial até ao fim do período
  let q = sb.from("cash_movements").select("direction,amount,source,is_test").lte("movement_date", td).limit(100000);
  if (openingDate) q = q.gte("movement_date", openingDate);
  const cashAll = await q;

  const ord = (orders.data ?? []) as Array<{ total: number; cogs: number; status: string; payment_status: string; is_test: boolean; created_at: string }>;
  const cashRows = (cash.data ?? []) as Array<{ movement_date: string; direction: "entrada" | "saida"; amount: number; source: string; description: string | null; is_test: boolean }>;
  const expRows = (expenses.data ?? []) as Array<{ expense_date: string; description: string; category: string; amount: number; payment_method: string; is_test: boolean }>;
  const mv = (moves.data ?? []) as unknown as Array<{ created_at: string; kind: string; quantity: number; unit_cost: number; ingredients: { name: string; unit: string } | null }>;

  const summary = computeFinance({ orders: ord, cash: cashRows, expenses: expRows, stockMoves: mv, openingBalance: (set.opening_cash_balance as number | null) ?? 0 });
  const balance = computeFinance({ orders: [], expenses: [], cash: (cashAll.data ?? []) as Array<{ direction: "entrada" | "saida"; amount: number; source: string; is_test: boolean }>, openingBalance: (set.opening_cash_balance as number | null) ?? 0 });
  summary.cashBalance = balance.cashBalance;

  const it = ((items.data ?? []) as unknown as Array<{ product_name: string; category_name: string | null; quantity: number; line_total: number; unit_cost: number; orders: { status: string; is_test: boolean } }>)
    .map((x) => ({ ...x, status: x.orders.status, is_test: x.orders.is_test }));
  const dailyMap = new Map<string, number>();
  for (const o of ord) if (o.status !== "cancelado" && !o.is_test) dailyMap.set(dayKey(o.created_at), (dailyMap.get(dayKey(o.created_at)) ?? 0) + Number(o.total));

  return {
    from: f, to: t, summary,
    byProduct: groupSales(it, "product"), byCategory: groupSales(it, "category"),
    cash: cashRows.filter((c) => !c.is_test).map(({ is_test: _t, ...c }) => c), // eslint-disable-line @typescript-eslint/no-unused-vars
    expenses: expRows.filter((e) => !e.is_test).map(({ is_test: _t, ...e }) => e), // eslint-disable-line @typescript-eslint/no-unused-vars
    waste: mv.filter((m) => ["desperdicio", "perda", "consumo_interno"].includes(m.kind)).map((m) => ({ created_at: m.created_at, kind: m.kind, quantity: Number(m.quantity), unit_cost: Number(m.unit_cost), ingredient: m.ingredients?.name ?? "", unit: m.ingredients?.unit ?? "" })),
    daily: [...dailyMap.entries()].sort().map(([day, sales]) => ({ day, sales: Math.round(sales * 100) / 100 })),
  };
}

export const SUMMARY_ROWS: Array<[keyof FinanceSummary, string]> = [
  ["orders", "Encomendas válidas"],
  ["salesRevenue", "Vendas realizadas (receita de vendas)"],
  ["salesPaid", "Vendas pagas (dinheiro recebido)"],
  ["receivable", "Valores por receber"],
  ["cogs", "Custo dos produtos vendidos (CMV)"],
  ["grossProfit", "Lucro bruto"],
  ["expenses", "Despesas operacionais"],
  ["netProfit", "Lucro líquido operacional"],
  ["otherIncome", "Outras receitas"],
  ["cashIn", "Entradas de caixa"],
  ["cashOut", "Saídas de caixa"],
  ["openingBalance", "Saldo inicial"],
  ["cashBalance", "Saldo de caixa (acumulado)"],
  ["wasteCost", "Desperdício e perdas (custo)"],
  ["ingredientsConsumedCost", "Ingredientes consumidos (custo)"],
];
