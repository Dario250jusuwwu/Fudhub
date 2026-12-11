import { describe, it, expect } from "vitest";
import { computeQuote, promotionDiscount } from "@/lib/pricing";
import { computeFinance, groupSales, periodRange } from "@/lib/finance";
import { deduct, revert, maxUnits, requiredIngredients, stockLevel, type RecipeItem } from "@/lib/stock";
import { buildWhatsAppMessage, whatsappLink, WHATSAPP_NUMBER } from "@/lib/whatsapp";
import { activeAds, nextIndex, adHref, swipeDirection } from "@/lib/ads";
import { formatMT, sumMoney } from "@/lib/money";
import { allowedNextStatus, humanizeError } from "@/lib/order-status";
import { customerPaymentMethods } from "@/lib/payments";
import type { Promotion } from "@/lib/types";

const promo = (p: Partial<Promotion>): Promotion => ({
  id: "p", name: "x", description: null, kind: "percent", value: 10, code: null, product_ids: [], min_subtotal: 0,
  starts_at: null, ends_at: null, max_uses: null, uses: 0, active: true, ...p,
});

describe("cálculo de preços", () => {
  it("subtotal, taxa e total com preços do menu", () => {
    const q = computeQuote({ lines: [{ product_id: "a", unit_price: 100, quantity: 2 }, { product_id: "b", unit_price: 50, quantity: 1 }], deliveryFee: 60 });
    expect(q).toEqual({ subtotal: 250, discount: 0, deliveryFee: 60, total: 310, promotionId: null });
  });
  it("levantamento não tem taxa", () => {
    expect(computeQuote({ lines: [{ product_id: "a", unit_price: 260, quantity: 1 }], deliveryFee: null }).total).toBe(260);
  });
  it("sem erros de arredondamento", () => {
    expect(computeQuote({ lines: [{ product_id: "a", unit_price: 0.1, quantity: 3 }], deliveryFee: 0.2 }).total).toBe(0.5);
    expect(sumMoney([0.1, 0.2])).toBe(0.3);
  });
  it("código promocional, automático, combo, limites e datas", () => {
    const lines = [{ product_id: "a", unit_price: 100, quantity: 2 }, { product_id: "b", unit_price: 50, quantity: 1 }];
    expect(computeQuote({ lines, deliveryFee: 0, promoCode: "fud10", promotions: [promo({ code: "FUD10" })] }).discount).toBe(25);
    expect(computeQuote({ lines, deliveryFee: 0, promotions: [promo({ code: "FUD10" })] }).discount).toBe(0);
    expect(computeQuote({ lines, deliveryFee: 0, promotions: [promo({ kind: "fixed", value: 30 })] }).total).toBe(220);
    expect(promotionDiscount(promo({ kind: "combo_price", value: 120, product_ids: ["a", "b"] }), lines, 250)).toBe(30);
    expect(promotionDiscount(promo({ min_subtotal: 300 }), lines, 250)).toBe(0);
    expect(promotionDiscount(promo({ max_uses: 1, uses: 1 }), lines, 250)).toBe(0);
    expect(promotionDiscount(promo({ ends_at: "2000-01-01T00:00:00Z" }), lines, 250)).toBe(0);
    expect(promotionDiscount(promo({ kind: "percent", value: 50, product_ids: ["b"] }), lines, 250)).toBe(25);
  });
});

describe("fórmulas financeiras", () => {
  const f = computeFinance({
    orders: [
      { total: 310, cogs: 76, status: "concluido", payment_status: "pago" },
      { total: 200, cogs: 40, status: "confirmado", payment_status: "pendente" },
      { total: 999, cogs: 0, status: "cancelado", payment_status: "pendente" },
      { total: 500, cogs: 100, status: "concluido", payment_status: "pago", is_test: true },
    ],
    cash: [
      { direction: "entrada", amount: 310, source: "venda" },
      { direction: "entrada", amount: 100, source: "receita" },
      { direction: "saida", amount: 150, source: "despesa" },
    ],
    expenses: [{ amount: 150, category: "energia" }],
    stockMoves: [
      { kind: "saida_venda", quantity: -2, unit_cost: 38 },
      { kind: "desperdicio", quantity: -1, unit_cost: 8 },
      { kind: "entrada", quantity: 10, unit_cost: 8 },
    ],
    openingBalance: 1000,
  });
  it("receita = vendas válidas (sem canceladas nem teste)", () => expect(f.salesRevenue).toBe(510));
  it("vendas pagas vs por receber (não pagas não são dinheiro recebido)", () => { expect(f.salesPaid).toBe(310); expect(f.receivable).toBe(200); });
  it("CMV e lucro bruto", () => { expect(f.cogs).toBe(116); expect(f.grossProfit).toBe(394); });
  it("lucro líquido = bruto − despesas", () => expect(f.netProfit).toBe(244));
  it("saldo de caixa = inicial + entradas − saídas", () => expect(f.cashBalance).toBe(1260));
  it("desperdício e consumo", () => { expect(f.wasteCost).toBe(8); expect(f.ingredientsConsumedCost).toBe(76); expect(f.otherIncome).toBe(100); });
  it("agrupa por produto e categoria", () => {
    const g = groupSales([
      { product_name: "A", category_name: "H", quantity: 2, line_total: 200, unit_cost: 38, status: "concluido" },
      { product_name: "B", category_name: "H", quantity: 1, line_total: 50, unit_cost: 10, status: "concluido" },
      { product_name: "A", category_name: "H", quantity: 9, line_total: 900, unit_cost: 38, status: "cancelado" },
    ], "category");
    expect(g).toEqual([{ key: "H", quantity: 3, revenue: 250, cost: 86, profit: 164 }]);
  });
  it("períodos no fuso de Maputo", () => {
    const { from, to } = periodRange("dia", new Date("2026-12-11T23:30:00Z")); // 01:30 de 12/12 em Maputo
    expect(from.toISOString()).toBe("2026-12-11T22:00:00.000Z");
    expect(to.toISOString()).toBe("2026-12-12T22:00:00.000Z");
    expect(periodRange("mes", new Date("2026-12-11T10:00:00Z")).from.toISOString()).toBe("2026-11-30T22:00:00.000Z");
  });
});

describe("stock: saída automática e reversão", () => {
  const recipes: RecipeItem[] = [
    { product_id: "burger", ingredient_id: "pao", quantity: 1 },
    { product_id: "burger", ingredient_id: "carne", quantity: 1 },
    { product_id: "duplo", ingredient_id: "pao", quantity: 1 },
    { product_id: "duplo", ingredient_id: "carne", quantity: 2 },
  ];
  it("100 pães, pedidos com 5 pães → 95", () => {
    const s = deduct({ inventory: { pao: 100, carne: 100 }, deductedAt: null, revertedAt: null }, [{ product_id: "burger", quantity: 3 }, { product_id: "duplo", quantity: 2 }], recipes);
    expect(s.inventory).toEqual({ pao: 95, carne: 93 });
  });
  it("não desconta duas vezes e reverte uma só vez", () => {
    const lines = [{ product_id: "burger", quantity: 5 }];
    const s1 = deduct({ inventory: { pao: 100, carne: 100 }, deductedAt: null, revertedAt: null }, lines, recipes);
    const s2 = deduct(s1, lines, recipes);
    expect(s2.inventory.pao).toBe(95);
    const r1 = revert(s2, lines, recipes);
    const r2 = revert(r1, lines, recipes);
    expect(r2.inventory).toEqual({ pao: 100, carne: 100 });
  });
  it("recusa quando faltam ingredientes", () => {
    expect(() => deduct({ inventory: { pao: 1, carne: 1 }, deductedAt: null, revertedAt: null }, [{ product_id: "duplo", quantity: 1 }], recipes)).toThrow(/stock_insuficiente:carne/);
  });
  it("unidades possíveis, necessidades e alertas", () => {
    expect(maxUnits("duplo", recipes, { pao: 10, carne: 5 })).toBe(2);
    expect(maxUnits("sem-receita", recipes, {})).toBeNull();
    expect(requiredIngredients([{ product_id: "duplo", quantity: 2 }], recipes)).toEqual({ pao: 2, carne: 4 });
    expect([stockLevel(0, 5), stockLevel(5, 5), stockLevel(6, 5)]).toEqual(["esgotado", "baixo", "ok"]);
  });
});

describe("WhatsApp", () => {
  const msg = buildWhatsAppMessage({
    code: "FH-1001", customerName: "Ana", customerPhone: "+258840000000", fulfillment: "entrega",
    items: [{ name: "Hambúrguer completo", quantity: 2, unitPrice: 150, lineTotal: 300, notes: "sem cebola" }],
    subtotal: 300, deliveryFee: 60, total: 360, zoneName: "Zona A", bairro: "Central", address: "Rua 1",
    referencePoint: "Perto da escola", notes: "Tocar à campainha",
  });
  it("contém todos os campos obrigatórios", () => {
    for (const s of ["FH-1001", "Ana", "+258840000000", "2x Hambúrguer completo", "150 MT", "300 MT", "Subtotal: 300 MT",
      "Taxa de entrega: 60 MT", "Total: 360 MT", "Entrega ao domicílio", "Rua 1", "Perto da escola", "Tocar à campainha", "sem cebola"])
      expect(msg).toContain(s);
  });
  it("levantamento mostra hora e não endereço do cliente", () => {
    const m = buildWhatsAppMessage({ code: "FH-2", customerName: "B", customerPhone: "1", fulfillment: "levantamento", items: [], subtotal: 0, deliveryFee: 0, total: 0, pickupTime: "13:00" });
    expect(m).toContain("Levantamento presencial"); expect(m).toContain("13:00"); expect(m).not.toContain("Endereço:");
  });
  it("abre o número oficial com a mensagem codificada", () => {
    expect(WHATSAPP_NUMBER).toBe("258853806180");
    expect(whatsappLink("Olá & tudo")).toBe("https://wa.me/258853806180?text=Ol%C3%A1%20%26%20tudo");
  });
});

describe("anúncios", () => {
  const now = new Date("2026-12-11T12:00:00Z");
  const ads = [
    { id: "2", active: true, starts_at: null, ends_at: null, sort_order: 2 },
    { id: "1", active: true, starts_at: "2026-12-01T00:00:00Z", ends_at: "2026-12-31T00:00:00Z", sort_order: 1 },
    { id: "x", active: false, starts_at: null, ends_at: null, sort_order: 0 },
    { id: "y", active: true, starts_at: "2026-12-20T00:00:00Z", ends_at: null, sort_order: 0 },
    { id: "z", active: true, starts_at: null, ends_at: "2026-12-10T00:00:00Z", sort_order: 0 },
  ];
  it("filtra activos dentro das datas e ordena", () => expect(activeAds(ads, now).map((a) => a.id)).toEqual(["1", "2"]));
  it("rotação em ciclo", () => { expect(nextIndex(2, 3)).toBe(0); expect(nextIndex(0, 3, -1)).toBe(2); expect(nextIndex(0, 0)).toBe(0); });
  it("ligações seguras", () => {
    expect(adHref({ link_type: "product", link_url: null }, "batata-frita")).toBe("/produto/batata-frita");
    expect(adHref({ link_type: "url", link_url: "javascript:alert(1)" })).toBeNull();
    expect(adHref({ link_type: "url", link_url: "https://x.co" })).toBe("https://x.co");
  });
  it("swipe", () => { expect(swipeDirection(-80)).toBe(1); expect(swipeDirection(80)).toBe(-1); expect(swipeDirection(10)).toBe(0); });
});

describe("estados, erros e pagamentos", () => {
  it("transições por modalidade", () => {
    expect(allowedNextStatus("em_preparacao", "levantamento")).toEqual(["pronto", "cancelado"]);
    expect(allowedNextStatus("pronto", "entrega")).toContain("saiu_entrega");
    expect(allowedNextStatus("concluido", "entrega")).toEqual([]);
  });
  it("mensagens de erro em português", () => {
    expect(humanizeError("ERROR: FH:stock_insuficiente:Pão")).toBe("Sem ingredientes suficientes para: Pão");
    expect(humanizeError("boom")).toMatch(/erro/);
  });
  it("digitais só aparecem configurados e activados", () => {
    expect(customerPaymentMethods("entrega", { mpesa: true }).map((p) => p.id)).toEqual(["dinheiro_entrega"]);
    expect(formatMT(1500)).toMatch(/1\s?500 MT/);
  });
});
