import type { PaymentMethod } from "../types";

/** Interface única para fornecedores de pagamento.
 *  Dinheiro funciona já. M-Pesa e e-Mola ficam "não configurado" até existirem credenciais oficiais. */
export interface PaymentProvider {
  id: PaymentMethod;
  label: string;
  kind: "cash" | "digital";
  configured: boolean;
  /** Inicia um pagamento digital. Nunca marca como pago: só a confirmação do fornecedor/admin o faz. */
  initiate?(input: { orderCode: string; amount: number; phone: string }): Promise<{ status: "pendente"; reference: string }>;
}

const has = (...keys: string[]) => keys.every((k) => Boolean(process.env[k]));

export function paymentProviders(): PaymentProvider[] {
  return [
    { id: "dinheiro_entrega", label: "Dinheiro na entrega", kind: "cash", configured: true },
    { id: "dinheiro_levantamento", label: "Dinheiro no levantamento", kind: "cash", configured: true },
    {
      id: "mpesa", label: "M-Pesa", kind: "digital",
      configured: has("MPESA_API_KEY", "MPESA_PUBLIC_KEY", "MPESA_SERVICE_PROVIDER_CODE"),
      async initiate() { throw new Error("M-Pesa: integração oficial ainda não implementada/configurada."); },
    },
    {
      id: "emola", label: "e-Mola", kind: "digital",
      configured: has("EMOLA_API_KEY", "EMOLA_MERCHANT_ID"),
      async initiate() { throw new Error("e-Mola: integração oficial ainda não implementada/configurada."); },
    },
  ];
}

/** Métodos que o cliente pode escolher: dinheiro conforme a modalidade + digitais só se configurados E activados no painel. */
export function customerPaymentMethods(fulfillment: "entrega" | "levantamento", enabled: Partial<Record<PaymentMethod, boolean>>) {
  return paymentProviders().filter((p) =>
    p.kind === "cash"
      ? (fulfillment === "entrega" ? p.id === "dinheiro_entrega" : p.id === "dinheiro_levantamento")
      : p.configured && enabled[p.id] === true);
}
