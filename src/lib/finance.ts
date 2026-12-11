import { fromCents, toCents } from "./money";

/** Fórmulas financeiras obrigatórias (secção 11 do caderno de encargos).
 *  Receita de vendas        = soma das vendas válidas (não canceladas, não teste)
 *  Custo produtos vendidos  = soma dos custos dos ingredientes consumidos nas encomendas
 *  Lucro bruto              = receita de vendas − CMV
 *  Lucro líquido operacional= lucro bruto − despesas operacionais
 *  Saldo de caixa           = saldo inicial + entradas de caixa − saídas de caixa
 *  Encomendas não pagas NÃO contam como dinheiro recebido. */
export interface FinOrder { total: number | string; cogs: number | string; status: string; payment_status: string; is_test?: boolean }
export interface FinCash { direction: "entrada" | "saida"; amount: number | string; source: string; is_test?: boolean }
export interface FinExpense { amount: number | string; category: string; is_test?: boolean }
export interface FinStockMove { kind: string; quantity: number | string; unit_cost: number | string }

export interface FinanceSummary {
  orders: number; salesRevenue: number; salesPaid: number; receivable: number; cogs: number;
  grossProfit: number; expenses: number; netProfit: number; otherIncome: number;
  cashIn: number; cashOut: number; openingBalance: number; cashBalance: number;
  wasteCost: number; ingredientsConsumedCost: number; expensesByCategory: Record<string, number>;
}

const c = toCents;

export function computeFinance(input: {
  orders: FinOrder[]; cash: FinCash[]; expenses: FinExpense[]; stockMoves?: FinStockMove[];
  openingBalance?: number | string | null; includeTest?: boolean;
}): FinanceSummary {
  const keep = <T extends { is_test?: boolean }>(x: T) => input.includeTest || !x.is_test;
  const valid = input.orders.filter(keep).filter((o) => o.status !== "cancelado");
  const sales = valid.reduce((a, o) => a + c(o.total), 0);
  const paid = valid.filter((o) => o.payment_status === "pago").reduce((a, o) => a + c(o.total), 0);
  const cogs = valid.reduce((a, o) => a + c(o.cogs), 0);
  const exp = input.expenses.filter(keep);
  const expenses = exp.reduce((a, e) => a + c(e.amount), 0);
  const byCat: Record<string, number> = {};
  for (const e of exp) byCat[e.category] = fromCents((c(byCat[e.category] ?? 0)) + c(e.amount));
  const cash = input.cash.filter(keep);
  const cashIn = cash.filter((m) => m.direction === "entrada").reduce((a, m) => a + c(m.amount), 0);
  const cashOut = cash.filter((m) => m.direction === "saida").reduce((a, m) => a + c(m.amount), 0);
  const otherIncome = cash.filter((m) => m.direction === "entrada" && m.source === "receita").reduce((a, m) => a + c(m.amount), 0);
  const opening = c(input.openingBalance ?? 0);
  const moves = input.stockMoves ?? [];
  const costOf = (kinds: string[]) =>
    Math.round(moves.filter((m) => kinds.includes(m.kind)).reduce((a, m) => a + -Number(m.quantity) * Number(m.unit_cost) * 100, 0));
  const gross = sales - cogs;
  return {
    orders: valid.length,
    salesRevenue: fromCents(sales),
    salesPaid: fromCents(paid),
    receivable: fromCents(sales - paid),
    cogs: fromCents(cogs),
    grossProfit: fromCents(gross),
    expenses: fromCents(expenses),
    netProfit: fromCents(gross - expenses),
    otherIncome: fromCents(otherIncome),
    cashIn: fromCents(cashIn),
    cashOut: fromCents(cashOut),
    openingBalance: fromCents(opening),
    cashBalance: fromCents(opening + cashIn - cashOut),
    wasteCost: fromCents(costOf(["desperdicio", "perda"])),
    ingredientsConsumedCost: fromCents(costOf(["saida_venda", "reversao_venda", "consumo_interno"])),
    expensesByCategory: byCat,
  };
}

export interface SalesItem { product_name: string; category_name: string | null; quantity: number; line_total: number | string; unit_cost: number | string; status: string; is_test?: boolean }
export interface SalesGroup { key: string; quantity: number; revenue: number; cost: number; profit: number }

export function groupSales(items: SalesItem[], by: "product" | "category"): SalesGroup[] {
  const map = new Map<string, { q: number; r: number; k: number }>();
  for (const it of items) {
    if (it.status === "cancelado" || it.is_test) continue;
    const key = by === "product" ? it.product_name : it.category_name ?? "Sem categoria";
    const g = map.get(key) ?? { q: 0, r: 0, k: 0 };
    g.q += it.quantity; g.r += c(it.line_total); g.k += Math.round(Number(it.unit_cost) * it.quantity * 100);
    map.set(key, g);
  }
  return [...map.entries()]
    .map(([key, g]) => ({ key, quantity: g.q, revenue: fromCents(g.r), cost: fromCents(g.k), profit: fromCents(g.r - g.k) }))
    .sort((a, b) => b.revenue - a.revenue);
}

/** Períodos dos relatórios (fuso de Maputo, UTC+2 sem horário de verão). */
export type Period = "dia" | "semana" | "mes" | "ano";
export function periodRange(period: Period, ref = new Date()): { from: Date; to: Date } {
  const offsetMs = 2 * 3600 * 1000;
  const local = new Date(ref.getTime() + offsetMs);
  const y = local.getUTCFullYear(), m = local.getUTCMonth(), d = local.getUTCDate();
  let start: number;
  let end: number;
  if (period === "dia") { start = Date.UTC(y, m, d); end = Date.UTC(y, m, d + 1); }
  else if (period === "semana") {
    const dow = (local.getUTCDay() + 6) % 7; // segunda = 0
    start = Date.UTC(y, m, d - dow); end = Date.UTC(y, m, d - dow + 7);
  } else if (period === "mes") { start = Date.UTC(y, m, 1); end = Date.UTC(y, m + 1, 1); }
  else { start = Date.UTC(y, 0, 1); end = Date.UTC(y + 1, 0, 1); }
  return { from: new Date(start - offsetMs), to: new Date(end - offsetMs) };
}
