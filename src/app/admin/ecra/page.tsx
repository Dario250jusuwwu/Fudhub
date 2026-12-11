import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/admin";
import { AdsScreenLauncher } from "@/components/admin/AdsScreenLauncher";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Ecrã de anúncios", robots: { index: false } };

/** Endereço directo para o ecrã da loja (pode ser guardado como favorito no ecrã/TV). */
export default async function AdsScreenPage() {
  if (!(await requireAdmin())) redirect("/admin/login?next=/admin/ecra");
  return <AdsScreenLauncher autoStart />;
}
