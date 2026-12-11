import type { Fulfillment, OrderStatus, WhatsAppStatus, PaymentStatus } from "./types";

export const STATUS_LABEL: Record<OrderStatus, string> = {
  recebido: "Recebido",
  confirmado: "Confirmado",
  em_preparacao: "Em preparação",
  pronto: "Pronto para levantamento",
  saiu_entrega: "Saiu para entrega",
  concluido: "Concluído",
  cancelado: "Cancelado",
};
export const STATUS_ORDER: OrderStatus[] = ["recebido", "confirmado", "em_preparacao", "pronto", "saiu_entrega", "concluido", "cancelado"];
export const WHATSAPP_LABEL: Record<WhatsAppStatus, string> = {
  nenhum: "—", iniciado: "WhatsApp iniciado", enviado: "WhatsApp enviado", confirmado: "WhatsApp confirmado",
};
export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  pendente: "Pagamento pendente", pago: "Pago", falhado: "Pagamento rejeitado/falhado", reembolsado: "Reembolsado",
};
export const PAYMENT_RECORD_STATUS_LABEL: Record<string, string> = {
  pendente: "Pendente", confirmado: "Confirmado", rejeitado: "Rejeitado", falhado: "Falhado", reembolsado: "Reembolsado",
};
export const PAYMENT_METHOD_LABEL: Record<string, string> = {
  dinheiro_entrega: "Dinheiro na entrega", dinheiro_levantamento: "Dinheiro no levantamento",
  mpesa: "M-Pesa", emola: "e-Mola", outro: "Outro",
};

/** Espelho de public.allowed_next_status (BD é a fonte de verdade). */
export function allowedNextStatus(from: OrderStatus, fulfillment: Fulfillment): OrderStatus[] {
  switch (from) {
    case "recebido": return ["confirmado", "cancelado"];
    case "confirmado": return ["em_preparacao", "cancelado"];
    case "em_preparacao": return fulfillment === "entrega" ? ["saiu_entrega", "pronto", "cancelado"] : ["pronto", "cancelado"];
    case "pronto": return fulfillment === "entrega" ? ["saiu_entrega", "concluido", "cancelado"] : ["concluido", "cancelado"];
    case "saiu_entrega": return ["concluido", "cancelado"];
    default: return [];
  }
}

const ERRORS: Record<string, string> = {
  carrinho_vazio: "O carrinho está vazio.",
  modalidade_invalida: "Escolha entrega ou levantamento.",
  zona_invalida: "Escolha uma zona de entrega disponível.",
  levantamento_nao_configurado: "O levantamento ainda não está disponível (endereço por configurar).",
  codigo_promocional_invalido: "Código promocional inválido ou expirado.",
  produto_indisponivel: "Produto indisponível",
  stock_insuficiente: "Sem ingredientes suficientes para",
  opcao_invalida: "Opção inválida",
  quantidade_invalida: "Quantidade inválida.",
  demasiados_itens: "Demasiados itens num só pedido.",
  idempotency_key_invalida: "Pedido inválido. Recarregue a página.",
  loja_fechada: "A loja está fechada neste momento.",
  nome_obrigatorio: "Indique o seu nome.",
  telefone_invalido: "Indique um número de telefone válido.",
  endereco_obrigatorio: "Indique o endereço de entrega.",
  metodo_pagamento_indisponivel: "Este método de pagamento ainda não está disponível.",
  demasiados_pedidos: "Muitos pedidos seguidos. Aguarde uns minutos.",
  sem_permissao: "Sem permissão.",
  transicao_invalida: "Mudança de estado não permitida.",
  referencia_obrigatoria: "Indique a referência da transacção.",
  quantidade_superior_ao_stock: "A quantidade é superior ao stock disponível.",
  encomenda_cancelada: "A encomenda está cancelada.",
  referencia_invalida: "Referência inválida (use 4 a 40 letras ou números).",
  referencia_ja_usada: "Esta referência já foi usada noutro pedido.",
  pagamento_nao_encontrado: "Pagamento não encontrado.",
  pagamento_nao_pendente: "Este pagamento já não está pendente.",
  encomenda_nao_encontrada: "Pedido não encontrado.",
};

/** Converte "FH:codigo:detalhe,..." em mensagens legíveis em português. */
export function humanizeError(raw: string): string {
  const m = raw.match(/FH:([^\n]+)/);
  if (!m) return "Ocorreu um erro. Tente novamente.";
  return m[1].split(",").map((part) => {
    const [code, ...rest] = part.split(":");
    const base = ERRORS[code] ?? code;
    return rest.length ? `${base}: ${rest.join(":")}` : base;
  }).join(" ");
}
