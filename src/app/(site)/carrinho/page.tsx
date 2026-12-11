import type { Metadata } from "next";
import { getCatalog } from "@/lib/data";
import { CartView } from "./CartView";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Carrinho" };

export default async function CartPage() {
  const cat = await getCatalog();
  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="h-display text-4xl mb-6">Carrinho</h1>
      <CartView products={cat.products} outOfStock={cat.outOfStock} />
    </div>
  );
}
