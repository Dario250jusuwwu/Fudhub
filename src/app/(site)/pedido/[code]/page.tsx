import type { Metadata } from "next";
import { OrderTracker } from "./OrderTracker";
import { getCatalog } from "@/lib/data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "O seu pedido", robots: { index: false } };

export default async function OrderPage({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ t?: string; wa?: string }> }) {
  const { code } = await params;
  const sp = await searchParams;
  const cat = await getCatalog();
  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <OrderTracker code={code} token={sp.t ?? ""} showWhatsApp={sp.wa === "1"} pickupAddress={cat.settings.pickup_address}
        paymentNumber={cat.settings.payments_mobile_number} paymentName={cat.settings.payments_mobile_name} />
    </div>
  );
}
