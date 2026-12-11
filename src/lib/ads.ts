import type { Ad } from "./types";

/** Anúncios visíveis agora (mesma regra da política RLS pública). */
export function activeAds<T extends Pick<Ad, "active" | "starts_at" | "ends_at" | "sort_order">>(ads: T[], now = new Date()): T[] {
  return ads
    .filter((a) => a.active && (!a.starts_at || new Date(a.starts_at) <= now) && (!a.ends_at || new Date(a.ends_at) > now))
    .sort((a, b) => a.sort_order - b.sort_order);
}

export function nextIndex(current: number, length: number, step = 1): number {
  if (length <= 0) return 0;
  return (((current + step) % length) + length) % length;
}

export function adHref(ad: Pick<Ad, "link_type" | "link_url">, productSlug?: string | null): string | null {
  if (ad.link_type === "product" && productSlug) return `/produto/${productSlug}`;
  if (ad.link_type === "promotion") return "/#promocoes";
  if (ad.link_type === "url" && ad.link_url && /^(https:\/\/|\/)/i.test(ad.link_url)) return ad.link_url;
  return null;
}

/** Direcção de um gesto de deslizar (swipe) no carrossel. */
export function swipeDirection(dx: number, threshold = 40): -1 | 0 | 1 {
  if (dx <= -threshold) return 1;
  if (dx >= threshold) return -1;
  return 0;
}
