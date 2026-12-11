"use client";
import { CrudManager } from "@/components/admin/CrudManager";

export default function ProductsAdmin() {
  return (
    <div className="space-y-10">
      <CrudManager table="products" title="Produtos" orderBy="sort_order" ascending searchKeys={["name", "slug"]}
        fields={[
          { key: "poster_url", label: "Imagem (poster)", type: "file", bucket: "media", folder: "products", accept: "image/webp,image/jpeg,image/png", help: "Mostrada enquanto o vídeo carrega ou se não houver vídeo." },
          { key: "name", label: "Nome", type: "text", required: true },
          { key: "slug", label: "Endereço (slug)", type: "text", required: true, help: "Ex.: hamburguer-normal (só letras, números e hífens)." },
          { key: "category_id", label: "Categoria", type: "relation", relation: { table: "categories", labelKey: "name" } },
          { key: "price", label: "Preço (MT)", type: "money", required: true },
          { key: "description", label: "Descrição", type: "textarea", hideInTable: true },
          { key: "ingredients_text", label: "Ingredientes (texto para o cliente)", type: "textarea", hideInTable: true },
          { key: "options", label: "Opções de personalização", type: "options", hideInTable: true },
          { key: "video_mp4_url", label: "Vídeo MP4", type: "file", bucket: "media", folder: "videos", accept: "video/mp4", hideInTable: true, help: "Vídeo próprio deste produto. Sem som, em ciclo." },
          { key: "video_webm_url", label: "Vídeo WebM", type: "file", bucket: "media", folder: "videos", accept: "video/webm", hideInTable: true },
          { key: "sort_order", label: "Ordem", type: "number" },
          { key: "available", label: "Disponível", type: "bool" },
          { key: "active", label: "Visível no menu", type: "bool" },
        ]}
        defaults={{ active: true, available: true, price: 0, options: [] }} />
      <CrudManager table="categories" title="Categorias" orderBy="sort_order" ascending
        fields={[
          { key: "name", label: "Nome", type: "text", required: true },
          { key: "slug", label: "Slug", type: "text", required: true },
          { key: "description", label: "Descrição", type: "text" },
          { key: "sort_order", label: "Ordem", type: "number" },
          { key: "active", label: "Activa", type: "bool" },
        ]} defaults={{ active: true }} />
    </div>
  );
}
