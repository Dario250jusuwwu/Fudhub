"use client";
import { CrudManager } from "@/components/admin/CrudManager";

export default function PromotionsAdmin() {
  return (
    <CrudManager table="promotions" title="Promoções" searchKeys={["name", "code"]}
      fields={[
        { key: "name", label: "Nome", type: "text", required: true },
        { key: "description", label: "Descrição (visível ao cliente)", type: "textarea", hideInTable: true },
        { key: "kind", label: "Tipo", type: "select", required: true, choices: [
          { value: "percent", label: "Desconto %" }, { value: "fixed", label: "Desconto fixo (MT)" },
          { value: "combo_price", label: "Combo (preço fixo para os produtos escolhidos)" }, { value: "offer", label: "Oferta especial (só anúncio)" }] },
        { key: "value", label: "Valor (% ou MT)", type: "money", required: true },
        { key: "code", label: "Código promocional", type: "text", help: "Deixe vazio para aplicar automaticamente." },
        { key: "product_ids", label: "Produtos abrangidos", type: "relations", relation: { table: "products", labelKey: "name" }, help: "Vazio = todo o pedido. Combo: escolha os produtos do combo.", hideInTable: true },
        { key: "min_subtotal", label: "Subtotal mínimo (MT)", type: "money", hideInTable: true },
        { key: "starts_at", label: "Início", type: "datetime" },
        { key: "ends_at", label: "Fim", type: "datetime" },
        { key: "max_uses", label: "Limite de utilizações", type: "number", hideInTable: true },
        { key: "uses", label: "Utilizações", type: "number", hideInForm: true },
        { key: "active", label: "Activa", type: "bool" },
      ]}
      defaults={{ active: true, kind: "percent", value: 0, min_subtotal: 0, product_ids: [] }} />
  );
}
