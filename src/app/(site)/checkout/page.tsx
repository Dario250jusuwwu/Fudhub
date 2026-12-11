import type { Metadata } from "next";
import { getCatalog } from "@/lib/data";
import { customerPaymentMethods } from "@/lib/payments";
import { CheckoutForm } from "./CheckoutForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Finalizar pedido" };

export default async function CheckoutPage() {
  const cat = await getCatalog();
  // modo manual (por defeito): M-Pesa / e-Mola por transferência para o número da loja
  const enabled = { mpesa: cat.settings.payments_mpesa_manual_enabled !== false, emola: cat.settings.payments_emola_manual_enabled !== false };
  const methods = {
    entrega: customerPaymentMethods("entrega", enabled).map((p) => ({ id: p.id, label: p.label })),
    levantamento: customerPaymentMethods("levantamento", enabled).map((p) => ({ id: p.id, label: p.label })),
  };
  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="h-display text-4xl mb-6">Finalizar pedido</h1>
      <CheckoutForm zones={cat.zones} methods={methods}
        pickupAddress={cat.settings.pickup_address} pickupInstructions={cat.settings.pickup_instructions}
        storeOpen={cat.settings.store_open} configured={cat.configured}
        paymentNumber={cat.settings.payments_mobile_number} paymentName={cat.settings.payments_mobile_name} />
    </div>
  );
}
