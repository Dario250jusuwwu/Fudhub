import ExcelJS from "exceljs";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { SUMMARY_ROWS, type FinanceReport } from "./finance-data";

const d = (iso: string) => new Date(iso).toLocaleDateString("pt-PT", { timeZone: "Africa/Maputo" });
const period = (r: FinanceReport) => `${d(r.from)} – ${d(new Date(new Date(r.to).getTime() - 1).toISOString())}`;
const mt = (n: number) => `${n.toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} MT`;

export async function reportToXlsx(r: FinanceReport): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "FUD HUB";
  const money = '#,##0.00 "MT"';
  const sheet = (name: string, cols: Array<[string, string, number?]>, rows: Array<Record<string, unknown>>, moneyCols: string[] = []) => {
    const ws = wb.addWorksheet(name);
    ws.columns = cols.map(([key, header, width]) => ({ key, header, width: width ?? 18 }));
    ws.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE3121B" } };
    rows.forEach((x) => ws.addRow(x));
    moneyCols.forEach((k) => { ws.getColumn(k).numFmt = money; });
    return ws;
  };
  const res = sheet("Resumo", [["k", "Indicador", 44], ["v", "Valor", 20]],
    [{ k: "Período", v: period(r) }, ...SUMMARY_ROWS.map(([k, label]) => ({ k: label, v: r.summary[k] as number }))]);
  res.getColumn("v").numFmt = money; res.getCell("B2").numFmt = "@"; res.getCell("B3").numFmt = "0";
  sheet("Por produto", [["key", "Produto", 34], ["quantity", "Quantidade"], ["revenue", "Vendas"], ["cost", "Custo"], ["profit", "Lucro bruto"]], r.byProduct as unknown as Array<Record<string, unknown>>, ["revenue", "cost", "profit"]);
  sheet("Por categoria", [["key", "Categoria", 30], ["quantity", "Quantidade"], ["revenue", "Vendas"], ["cost", "Custo"], ["profit", "Lucro bruto"]], r.byCategory as unknown as Array<Record<string, unknown>>, ["revenue", "cost", "profit"]);
  sheet("Despesas", [["expense_date", "Data"], ["description", "Descrição", 40], ["category", "Categoria"], ["payment_method", "Método"], ["amount", "Valor"]], r.expenses, ["amount"]);
  sheet("Caixa", [["movement_date", "Data"], ["direction", "Tipo"], ["source", "Origem"], ["description", "Descrição", 40], ["amount", "Valor"]], r.cash, ["amount"]);
  sheet("Desperdício", [["created_at", "Data"], ["ingredient", "Ingrediente", 30], ["kind", "Tipo"], ["quantity", "Quantidade"], ["unit", "Unid."], ["cost", "Custo"]],
    r.waste.map((w) => ({ ...w, created_at: d(w.created_at), cost: Math.abs(w.quantity) * w.unit_cost })), ["cost"]);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export function reportToPdf(r: FinanceReport): Buffer {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  doc.setFillColor(11, 11, 12); doc.rect(0, 0, 595, 70, "F");
  doc.setTextColor(255, 255, 255); doc.setFont("helvetica", "bold"); doc.setFontSize(22); doc.text("FUD", 40, 44);
  doc.setTextColor(227, 18, 27); doc.text("HUB", 92, 44);
  doc.setTextColor(255, 199, 44); doc.setFontSize(11); doc.text(`Relatório financeiro · ${period(r)}`, 160, 42);
  const head = { fillColor: [227, 18, 27] as [number, number, number], textColor: 255 };
  autoTable(doc, { startY: 90, head: [["Indicador", "Valor"]], headStyles: head,
    body: SUMMARY_ROWS.map(([k, label]) => [label, k === "orders" ? String(r.summary[k]) : mt(r.summary[k] as number)]) });
  const next = () => (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 24;
  autoTable(doc, { startY: next(), head: [["Produto", "Qtd.", "Vendas", "Custo", "Lucro bruto"]], headStyles: head,
    body: r.byProduct.map((p) => [p.key, String(p.quantity), mt(p.revenue), mt(p.cost), mt(p.profit)]) });
  autoTable(doc, { startY: next(), head: [["Categoria", "Qtd.", "Vendas", "Custo", "Lucro bruto"]], headStyles: head,
    body: r.byCategory.map((p) => [p.key, String(p.quantity), mt(p.revenue), mt(p.cost), mt(p.profit)]) });
  if (r.expenses.length) autoTable(doc, { startY: next(), head: [["Data", "Despesa", "Categoria", "Valor"]], headStyles: head,
    body: r.expenses.map((e) => [e.expense_date, e.description, e.category, mt(Number(e.amount))]) });
  doc.setFontSize(8); doc.setTextColor(120);
  doc.text(`Gerado em ${new Date().toLocaleString("pt-PT", { timeZone: "Africa/Maputo" })} · Valores em meticais (MT)`, 40, 820);
  return Buffer.from(doc.output("arraybuffer"));
}
