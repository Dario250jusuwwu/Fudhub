/** Lógica de stock (espelho testável das funções deduct_order_stock / revert_order_stock da BD). */
export interface RecipeItem { product_id: string; ingredient_id: string; quantity: number }
export interface OrderLine { product_id: string; quantity: number }
export interface StockState { inventory: Record<string, number>; deductedAt: string | null; revertedAt: string | null }

const r3 = (n: number) => Math.round(n * 1000) / 1000;

export function requiredIngredients(lines: OrderLine[], recipes: RecipeItem[]): Record<string, number> {
  const need: Record<string, number> = {};
  for (const l of lines) for (const ri of recipes.filter((r) => r.product_id === l.product_id))
    need[ri.ingredient_id] = r3((need[ri.ingredient_id] ?? 0) + ri.quantity * l.quantity);
  return need;
}

export function missingIngredients(need: Record<string, number>, inventory: Record<string, number>): string[] {
  return Object.entries(need).filter(([id, q]) => (inventory[id] ?? 0) < q).map(([id]) => id);
}

/** Quantas unidades de um produto se conseguem fazer (null = sem ficha técnica). */
export function maxUnits(productId: string, recipes: RecipeItem[], inventory: Record<string, number>): number | null {
  const items = recipes.filter((r) => r.product_id === productId);
  if (items.length === 0) return null;
  return Math.max(0, Math.min(...items.map((i) => Math.floor((inventory[i.ingredient_id] ?? 0) / i.quantity))));
}

export function deduct(state: StockState, lines: OrderLine[], recipes: RecipeItem[], at = new Date().toISOString()): StockState {
  if (state.deductedAt && !state.revertedAt) return state; // nunca duas vezes
  const need = requiredIngredients(lines, recipes);
  const missing = missingIngredients(need, state.inventory);
  if (missing.length) throw new Error(`stock_insuficiente:${missing.join(",")}`);
  const inventory = { ...state.inventory };
  for (const [id, q] of Object.entries(need)) inventory[id] = r3(inventory[id] - q);
  return { inventory, deductedAt: at, revertedAt: null };
}

export function revert(state: StockState, lines: OrderLine[], recipes: RecipeItem[], at = new Date().toISOString()): StockState {
  if (!state.deductedAt || state.revertedAt) return state;
  const inventory = { ...state.inventory };
  for (const [id, q] of Object.entries(requiredIngredients(lines, recipes))) inventory[id] = r3((inventory[id] ?? 0) + q);
  return { inventory, deductedAt: state.deductedAt, revertedAt: at };
}

export type StockLevel = "ok" | "baixo" | "esgotado";
export function stockLevel(quantity: number, minStock: number): StockLevel {
  if (quantity <= 0) return "esgotado";
  if (quantity <= minStock) return "baixo";
  return "ok";
}
