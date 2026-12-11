"use client";
import Link from "next/link";
import { AdsScreenLauncher } from "@/components/admin/AdsScreenLauncher";
import { CrudManager } from "@/components/admin/CrudManager";

export default function AdsAdmin() {
  return (
    <div className="space-y-6">
      <div className="card p-6 brush-red flex flex-col sm:flex-row items-start sm:items-center gap-4">
        <div className="flex-1">
          <h1 className="h-display text-3xl">Anúncios</h1>
          <p className="text-white/70">Os anúncios activos aparecem no topo da página inicial (carrossel). Para o ecrã da loja, use o modo ecrã inteiro.</p>
        </div>
        <div className="flex flex-col items-start gap-2"><AdsScreenLauncher /><Link href="/admin/ecra" className="text-xs text-white/60 underline">Endereço directo para o ecrã da loja</Link></div>
      </div>
      <CrudManager table="ads" title="Lista de anúncios" orderBy="sort_order" ascending searchKeys={["title"]}
        fields={[
          { key: "media_url", label: "Imagem ou vídeo", type: "file", bucket: "ads", folder: "ads", accept: "image/*,video/mp4,video/webm", required: true, help: "Ideal: horizontal 16:9 (ex.: 1920×1080). Imagens WebP/JPG, vídeos MP4." },
          { key: "media_type", label: "Tipo", type: "select", required: true, choices: [{ value: "image", label: "Imagem" }, { value: "video", label: "Vídeo" }] },
          { key: "poster_url", label: "Capa do vídeo (opcional)", type: "file", bucket: "ads", folder: "ads", accept: "image/*", hideInTable: true },
          { key: "title", label: "Título", type: "text", required: true },
          { key: "subtitle", label: "Subtítulo", type: "text", hideInTable: true },
          { key: "link_type", label: "Ligação", type: "select", required: true, choices: [
            { value: "none", label: "Sem ligação" }, { value: "product", label: "Produto" }, { value: "promotion", label: "Promoção" }, { value: "url", label: "Endereço (URL)" }] },
          { key: "product_id", label: "Produto", type: "relation", relation: { table: "products", labelKey: "name" }, hideInTable: true },
          { key: "promotion_id", label: "Promoção", type: "relation", relation: { table: "promotions", labelKey: "name" }, hideInTable: true },
          { key: "link_url", label: "URL (https://… ou /caminho)", type: "text", hideInTable: true },
          { key: "sort_order", label: "Ordem", type: "number" },
          { key: "duration_seconds", label: "Duração (s)", type: "number", help: "Tempo de cada anúncio no ecrã (3–120 s)." },
          { key: "starts_at", label: "Início", type: "datetime" },
          { key: "ends_at", label: "Fim", type: "datetime" },
          { key: "active", label: "Activo", type: "bool" },
        ]}
        defaults={{ active: true, media_type: "image", link_type: "none", duration_seconds: 8, sort_order: 0 }} />
    </div>
  );
}
