import type { PaymentMethod } from "../types";

export * from "./manual";

/** Interface única para formas de pagamento.
 *  Modo por defeito: MANUAL. Dinheiro na entrega/levantamento + M-Pesa / e-Mola por transferência
 *  para o número da loja, confirmada pelo admin. O adaptador de API oficial existe mas fica DESLIGADO. */
export interface PaymentProvider {
  id: PaymentMethod;
  label: string;
  kind: "cash" | "manual";
  /** Adaptador de API (desligado). Nunca marca como pago: só a confirmação do admin o faz. */
  api?: { configured: boolean; initiate(input: { orderCode: string; amount: number; phone: string }): Promise<{ status: "pendente"; reference: string }> };
}

const has = (...keys: string[]) => keys.every((k) => Boolean(process.env[k]));

/** A API oficial só poderia ser usada com credenciais E PAYMENTS_API_ENABLED=true. Por agora não está implementada. */
export const PAYMENTS_API_ENABLED = process.env.PAYMENTS_API_ENABLED === "true";

export function paymentProviders(): PaymentProvider[] {
  return [
    { id: "dinheiro_entrega", label: "Dinheiro na entrega", kind: "cash" },
    { id: "dinheiro_levantamento", label: "Dinheiro no levantamento", kind: "cash" },
    {
      id: "mpesa", label: "M-Pesa (transferência manual)", kind: "manual",
      api: {
        configured: PAYMENTS_API_ENABLED && has("MPESA_API_KEY", "MPESA_PUBLIC_KEY", "MPESA_SERVICE_PROVIDER_CODE"),
        async initiate() { throw new Error("M-Pesa API desligada: o modo de pagamento é manual."); },
      },
    },
    {
      id: "emola", label: "e-Mola (transferência manual)", kind: "manual",
      api: {
        configured: PAYMENTS_API_ENABLED && has("EMOLA_API_KEY", "EMOLA_MERCHANT_ID"),
        async initiate() { throw new Error("e-Mola API desligada: o modo de pagamento é manual."); },
      },
    },
  ];
}

/** Métodos que o cliente pode escolher: dinheiro conforme a modalidade + M-Pesa/e-Mola manuais se activos no painel (por defeito sim). */
export function customerPaymentMethods(
  fulfillment: "entrega" | "levantamento",
  enabled: Partial<Record<"mpesa" | "emola", boolean>> = {},
) {
  const cash = paymentProviders().filter((p) => p.kind === "cash")
    .filter((p) => (fulfillment === "entrega" ? p.id === "dinheiro_entrega" : p.id === "dinheiro_levantamento"))
    .map((p) => ({ ...p, label: fulfillment === "entrega" ? "Dinheiro na entrega" : "Dinheiro no levantamento" }));
  const manual = paymentProviders().filter((p) => p.kind === "manual" && enabled[p.id as "mpesa" | "emola"] !== false);
  return [...manual, ...cash];
}
