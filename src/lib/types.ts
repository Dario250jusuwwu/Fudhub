export type Fulfillment = "entrega" | "levantamento";
export type OrderStatus = "recebido" | "confirmado" | "em_preparacao" | "pronto" | "saiu_entrega" | "concluido" | "cancelado";
export type WhatsAppStatus = "nenhum" | "iniciado" | "enviado" | "confirmado";
export type PaymentMethod = "dinheiro_entrega" | "dinheiro_levantamento" | "mpesa" | "emola" | "outro";
export type PaymentStatus = "pendente" | "pago" | "falhado" | "reembolsado";

export interface ProductOption { name: string; price: number }
export interface Category { id: string; slug: string; name: string; description: string | null; sort_order: number; active: boolean }
export interface Product {
  id: string; slug: string; name: string; category_id: string | null; description: string | null;
  ingredients_text: string | null; price: number; active: boolean; available: boolean; sort_order: number;
  poster_url: string | null; video_mp4_url: string | null; video_webm_url: string | null; options: ProductOption[];
}
export interface DeliveryZone { id: string; name: string; fee: number; eta_minutes: number | null; active: boolean; sort_order: number }
export interface Promotion {
  id: string; name: string; description: string | null; kind: "percent" | "fixed" | "combo_price" | "offer";
  value: number; code: string | null; product_ids: string[]; min_subtotal: number;
  starts_at: string | null; ends_at: string | null; max_uses: number | null; uses: number; active: boolean;
}
export interface Ad {
  id: string; title: string; subtitle: string | null; media_type: "image" | "video"; media_url: string;
  poster_url: string | null; link_type: "none" | "product" | "promotion" | "url"; product_id: string | null;
  promotion_id: string | null; link_url: string | null; sort_order: number; duration_seconds: number;
  starts_at: string | null; ends_at: string | null; active: boolean;
}
export interface CartLine { product_id: string; quantity: number; options: string[]; notes?: string }
