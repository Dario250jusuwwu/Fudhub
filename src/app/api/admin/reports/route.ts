import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { loadFinanceReport } from "@/lib/finance-data";
import { reportToPdf, reportToXlsx } from "@/lib/report-export";

export const runtime = "nodejs";

/** Exporta relatórios para PDF ou Excel. Só administradores. */
export async function GET(req: Request) {
  const a = await requireAdmin();
  if (!a || !a.dbAdmin) return NextResponse.json({ error: "sem_permissao" }, { status: 403 });
  const url = new URL(req.url);
  const from = new Date(url.searchParams.get("from") ?? "");
  const to = new Date(url.searchParams.get("to") ?? "");
  const format = url.searchParams.get("format");
  if (isNaN(+from) || isNaN(+to) || to <= from || !["pdf", "xlsx"].includes(format ?? "")) return NextResponse.json({ error: "parametros" }, { status: 400 });
  const report = await loadFinanceReport(a.sb, from, to);
  const name = `fudhub-relatorio-${from.toISOString().slice(0, 10)}`;
  if (format === "pdf") {
    return new NextResponse(new Uint8Array(reportToPdf(report)), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${name}.pdf"`, "Cache-Control": "no-store" } });
  }
  return new NextResponse(new Uint8Array(await reportToXlsx(report)), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="${name}.xlsx"`, "Cache-Control": "no-store" } });
}
