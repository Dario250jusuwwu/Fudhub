import { describe, it, expect } from "vitest";
import ExcelJS from "exceljs";
import { reportToPdf, reportToXlsx } from "@/lib/report-export";
import { computeFinance } from "@/lib/finance";
import type { FinanceReport } from "@/lib/finance-data";

const report: FinanceReport = {
  from: "2026-11-30T22:00:00.000Z", to: "2026-12-31T22:00:00.000Z",
  summary: computeFinance({ orders: [{ total: 300, cogs: 100, status: "concluido", payment_status: "pago" }], cash: [{ direction: "entrada", amount: 300, source: "venda" }], expenses: [{ amount: 50, category: "energia" }], openingBalance: 0 }),
  byProduct: [{ key: "Hambúrguer normal", quantity: 3, revenue: 300, cost: 100, profit: 200 }],
  byCategory: [{ key: "Hambúrgueres", quantity: 3, revenue: 300, cost: 100, profit: 200 }],
  cash: [{ movement_date: "2026-12-11", direction: "entrada", amount: 300, source: "venda", description: "Pagamento FH-1001" }],
  expenses: [{ expense_date: "2026-12-11", description: "Energia", category: "energia", amount: 50, payment_method: "dinheiro" }],
  waste: [{ created_at: "2026-12-11T10:00:00Z", kind: "desperdicio", quantity: -1, unit_cost: 8, ingredient: "Pão", unit: "un" }],
  daily: [{ day: "2026-12-11", sales: 300 }],
};

describe("exportação de relatórios", () => {
  it("gera PDF válido", () => {
    const pdf = reportToPdf(report);
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pdf.length).toBeGreaterThan(2000);
  });
  it("gera Excel com folhas e valores correctos", async () => {
    const buf = await reportToXlsx(report);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
    expect(wb.worksheets.map((w) => w.name)).toEqual(["Resumo", "Por produto", "Por categoria", "Despesas", "Caixa", "Desperdício"]);
    const resumo = wb.getWorksheet("Resumo")!;
    const rows = resumo.getSheetValues().filter(Boolean) as unknown as Array<[unknown, string, unknown]>;
    const lucro = rows.find((r) => r[1] === "Lucro líquido operacional");
    expect(lucro?.[2]).toBe(150);
  });
});
