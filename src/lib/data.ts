import "server-only";
import { supabaseServer } from "./supabase/server";
import type { Ad, Category, DeliveryZone, Product, Promotion } from "./types";

export interface PublicSettings {
  pickup_address: string | null; pickup_instructions: string | null; opening_hours: string | null;
  contact_phone: string | null; contact_address: string | null; store_open: boolean;
  hero_video_mp4: string | null; hero_video_webm: string | null;
  payments_mpesa_enabled: boolean; payments_emola_enabled: boolean;
  payments_mpesa_manual_enabled: boolean; payments_emola_manual_enabled: boolean;
  payments_mobile_number: string | null; payments_mobile_name: string | null; payments_mode: string | null;
}
const EMPTY_SETTINGS: PublicSettings = {
  pickup_address: null, pickup_instructions: null, opening_hours: null, contact_phone: null, contact_address: null,
  store_open: true, hero_video_mp4: null, hero_video_webm: null, payments_mpesa_enabled: false, payments_emola_enabled: false,
  payments_mpesa_manual_enabled: true, payments_emola_manual_enabled: true,
  payments_mobile_number: "853806180", payments_mobile_name: "FUD HUB", payments_mode: "manual",
};

export interface Catalog {
  configured: boolean; categories: Category[]; products: Product[]; settings: PublicSettings;
  zones: DeliveryZone[]; promotions: Promotion[]; ads: Ad[]; outOfStock: string[];
}

export async function getCatalog(): Promise<Catalog> {
  const sb = await supabaseServer();
  if (!sb) return { configured: false, categories: [], products: [], settings: EMPTY_SETTINGS, zones: [], promotions: [], ads: [], outOfStock: [] };
  const [cats, prods, sets, zones, promos, ads, avail] = await Promise.all([
    sb.from("categories").select("*").order("sort_order"),
    sb.from("products").select("*").order("sort_order"),
    sb.from("settings").select("key,value"),
    sb.from("delivery_zones").select("*").order("sort_order").order("name"),
    sb.from("promotions").select("*").order("created_at", { ascending: false }),
    sb.from("ads").select("*").order("sort_order"),
    sb.from("product_availability").select("*"),
  ]);
  const settings = { ...EMPTY_SETTINGS } as Record<string, unknown>;
  for (const row of sets.data ?? []) {
    const v = row.value;
    settings[row.key] = typeof EMPTY_SETTINGS[row.key as keyof PublicSettings] === "boolean" ? v === true || v === "true" : (v ?? null);
  }
  return {
    configured: true,
    categories: (cats.data ?? []) as Category[],
    products: ((prods.data ?? []) as Product[]).map((p) => ({ ...p, price: Number(p.price), options: p.options ?? [] })),
    settings: settings as unknown as PublicSettings,
    zones: ((zones.data ?? []) as DeliveryZone[]).map((z) => ({ ...z, fee: Number(z.fee) })),
    promotions: (promos.data ?? []) as Promotion[],
    ads: (ads.data ?? []) as Ad[],
    outOfStock: (avail.data ?? []).filter((a: { can_order: boolean }) => !a.can_order).map((a: { product_id: string }) => a.product_id),
  };
}
