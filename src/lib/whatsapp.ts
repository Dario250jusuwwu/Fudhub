import { formatMT } from "./money";
import { isManualMethod, manualPaymentWhatsAppLines } from "./payments/manual";

export const WHATSAPP_NUMBER = (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || "258853806180").replace(/\D/g, "");

export interface WhatsAppOrder {
  code: string; customerName: string; customerPhone: string; fulfillment: "entrega" | "levantamento";
  items: Array<{ name: string; quantity: number; unitPrice: number; lineTotal: number; options?: string[]; notes?: string | null }>;
  subtotal: number; discount?: number; deliveryFee: number; total: number;
  zoneName?: string | null; bairro?: string | null; address?: string | null; referencePoint?: string | null;
  deliveryInstructions?: string | null; pickupTime?: string | null; pickupAddress?: string | null;
  notes?: string | null; paymentMethod?: string | null; trackingUrl?: string | null;
  /** id do método (mpesa/emola/dinheiro_*) para incluir instruções de transferência manual */
  paymentMethodId?: string | null; paymentNumber?: string | null; paymentName?: string | null; paymentReference?: string | null;
}

export function buildWhatsAppMessage(o: WhatsAppOrder): string {
  const L: string[] = [];
  L.push(`*FUD HUB — Pedido ${o.code}*`, "");
  L.push(`*Cliente:* ${o.customerName}`, `*Contacto:* ${o.customerPhone}`, "");
  L.push("*Produtos:*");
  for (const it of o.items) {
    const opts = it.options?.length ? ` (${it.options.join(", ")})` : "";
    L.push(`• ${it.quantity}x ${it.name}${opts} — ${formatMT(it.unitPrice)} = ${formatMT(it.lineTotal)}`);
    if (it.notes) L.push(`   Obs.: ${it.notes}`);
  }
  L.push("", `Subtotal: ${formatMT(o.subtotal)}`);
  if (o.discount && o.discount > 0) L.push(`Desconto: -${formatMT(o.discount)}`);
  L.push(`Taxa de entrega: ${formatMT(o.deliveryFee)}`, `*Total: ${formatMT(o.total)}*`, "");
  if (o.fulfillment === "entrega") {
    L.push("*Modalidade:* Entrega ao domicílio");
    if (o.zoneName) L.push(`Zona: ${o.zoneName}`);
    if (o.bairro) L.push(`Bairro: ${o.bairro}`);
    if (o.address) L.push(`Endereço: ${o.address}`);
    if (o.referencePoint) L.push(`Ponto de referência: ${o.referencePoint}`);
    if (o.deliveryInstructions) L.push(`Instruções: ${o.deliveryInstructions}`);
  } else {
    L.push("*Modalidade:* Levantamento presencial");
    if (o.pickupTime) L.push(`Hora pretendida: ${o.pickupTime}`);
    if (o.pickupAddress) L.push(`Local: ${o.pickupAddress}`);
  }
  if (isManualMethod(o.paymentMethodId)) {
    L.push("", ...manualPaymentWhatsAppLines({ method: o.paymentMethodId, total: o.total, number: o.paymentNumber, name: o.paymentName, reference: o.paymentReference }));
  } else if (o.paymentMethod) L.push(`Pagamento: ${o.paymentMethod}`);
  if (o.notes) L.push("", `*Observações:* ${o.notes}`);
  if (o.trackingUrl) L.push("", `Acompanhar: ${o.trackingUrl}`);
  return L.join("\n");
}

export function whatsappLink(message?: string, number = WHATSAPP_NUMBER): string {
  const base = `https://wa.me/${number}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}
