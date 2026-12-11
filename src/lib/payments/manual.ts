import { formatMT } from "../money";

/** Pagamento manual por transferência M-Pesa / e-Mola para o número da loja (decisão do dono, 2026-12-11). */
export const DEFAULT_MOBILE_NUMBER = "853806180";
export const DEFAULT_MOBILE_NAME = "FUD HUB";

export type ManualMethod = "mpesa" | "emola";
export const MANUAL_LABEL: Record<ManualMethod, string> = { mpesa: "M-Pesa", emola: "e-Mola" };

/** Normaliza para 9 dígitos moçambicanos (sem +258). Devolve o número por defeito se o valor for inválido. */
export function normalizeMzNumber(raw: string | null | undefined): string {
  let d = String(raw ?? "").replace(/\D/g, "");
  if (d.startsWith("258") && d.length === 12) d = d.slice(3);
  return /^8[2-7]\d{7}$/.test(d) ? d : DEFAULT_MOBILE_NUMBER;
}

/** "853806180" → "85 380 6180" */
export function formatMzNumber(raw: string | null | undefined): string {
  const d = normalizeMzNumber(raw);
  return `${d.slice(0, 2)} ${d.slice(2, 5)} ${d.slice(5)}`;
}

/** Igual à validação da BD: maiúsculas, sem espaços, 4–40 caracteres A-Z 0-9 . - / */
export function normalizeReference(raw: string | null | undefined): string {
  return String(raw ?? "").trim().replace(/\s+/g, "").toUpperCase();
}
export function isValidReference(raw: string | null | undefined): boolean {
  return /^[A-Z0-9.\-/]{4,40}$/.test(normalizeReference(raw));
}

export function isManualMethod(m: string | null | undefined): m is ManualMethod {
  return m === "mpesa" || m === "emola";
}

/** Passos mostrados ao cliente (português). */
export function manualPaymentSteps(o: { method: ManualMethod; total: number; number?: string | null; name?: string | null }): string[] {
  const num = formatMzNumber(o.number);
  const name = o.name?.trim() || DEFAULT_MOBILE_NAME;
  return [
    `Abra o ${MANUAL_LABEL[o.method]} no seu telemóvel e escolha "Transferir dinheiro".`,
    `Envie exactamente ${formatMT(o.total)} para o número ${num} (nome: ${name}).`,
    "Copie a referência/ID da transacção que aparece na mensagem de confirmação.",
    "Escreva essa referência abaixo. O pedido fica com o pagamento pendente até a FUD HUB confirmar.",
  ];
}

/** Linha para a mensagem do WhatsApp. */
export function manualPaymentWhatsAppLines(o: { method: ManualMethod; total: number; number?: string | null; name?: string | null; reference?: string | null }): string[] {
  const L = [`Pagamento: ${MANUAL_LABEL[o.method]} (transferência manual) — ${formatMT(o.total)} para ${formatMzNumber(o.number)} (${o.name?.trim() || DEFAULT_MOBILE_NAME})`];
  L.push(o.reference ? `Referência da transacção: ${normalizeReference(o.reference)}` : "Referência da transacção: (por indicar)");
  L.push("Estado do pagamento: pendente (a confirmar pela FUD HUB)");
  return L;
}
