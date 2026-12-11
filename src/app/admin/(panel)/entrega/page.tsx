"use client";
import { CrudManager } from "@/components/admin/CrudManager";
import { SettingsForm } from "@/components/admin/SettingsForm";

export default function DeliveryAdmin() {
  return (
    <div className="space-y-8">
      <CrudManager table="delivery_zones" title="Zonas de entrega" orderBy="sort_order" ascending
        fields={[
          { key: "name", label: "Zona / bairros", type: "text", required: true },
          { key: "fee", label: "Taxa (MT)", type: "money", required: true, help: "Taxa personalizada desta zona." },
          { key: "eta_minutes", label: "Tempo estimado (min)", type: "number" },
          { key: "sort_order", label: "Ordem", type: "number" },
          { key: "active", label: "Disponível", type: "bool" },
        ]} defaults={{ active: true, fee: 0 }} />
      <SettingsForm title="Loja, levantamento e contactos" fields={[
        { key: "store_open", label: "Loja aberta a pedidos", type: "bool", isPublic: true },
        { key: "opening_hours", label: "Horário de funcionamento", type: "textarea", isPublic: true, help: "Ex.: Seg–Sáb 10h–22h" },
        { key: "pickup_address", label: "Endereço de levantamento", type: "text", isPublic: true, help: "Obrigatório para aceitar pedidos de levantamento." },
        { key: "pickup_instructions", label: "Instruções de levantamento", type: "text", isPublic: true },
        { key: "contact_phone", label: "Telefone de contacto", type: "text", isPublic: true },
        { key: "contact_address", label: "Morada", type: "text", isPublic: true },
        { key: "hero_video_mp4", label: "Vídeo principal da página inicial (MP4)", type: "video", isPublic: true },
        { key: "hero_video_webm", label: "Vídeo principal (WebM, opcional)", type: "video", isPublic: true },
      ]} />
    </div>
  );
}
