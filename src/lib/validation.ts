import { z } from "zod";
import { isValidReference } from "./payments/manual";

const item = z.object({
  product_id: z.string().uuid(),
  quantity: z.number().int().min(1).max(50),
  options: z.array(z.string().max(80)).max(10).default([]),
  notes: z.string().max(300).optional(),
});

export const quoteSchema = z.object({
  fulfillment: z.enum(["entrega", "levantamento"]),
  zone_id: z.string().uuid().nullable().optional(),
  promo_code: z.string().max(40).nullable().optional(),
  items: z.array(item).min(1).max(30),
});

export const orderSchema = quoteSchema.extend({
  idempotency_key: z.string().min(8).max(100),
  channel: z.enum(["app", "whatsapp"]),
  customer: z.object({ name: z.string().trim().min(2).max(120), phone: z.string().trim().min(8).max(20).regex(/^[+\d\s-]+$/) }),
  bairro: z.string().max(120).optional().nullable(),
  address: z.string().max(300).optional().nullable(),
  reference_point: z.string().max(200).optional().nullable(),
  delivery_instructions: z.string().max(300).optional().nullable(),
  pickup_time: z.string().max(40).optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
  payment_method: z.enum(["dinheiro_entrega", "dinheiro_levantamento", "mpesa", "emola"]),
  payment_reference: z.string().trim().max(60).optional().nullable(),
  payment_sender: z.string().trim().max(20).regex(/^[+\d\s-]*$/).optional().nullable(),
}).superRefine((v, ctx) => {
  if ((v.payment_method === "mpesa" || v.payment_method === "emola") && !isValidReference(v.payment_reference))
    ctx.addIssue({ code: "custom", message: "Escreva a referência da transacção (4 a 40 letras/números).", path: ["payment_reference"] });
  if (v.fulfillment === "entrega" && !v.zone_id) ctx.addIssue({ code: "custom", message: "Escolha a zona de entrega.", path: ["zone_id"] });
  if (v.fulfillment === "entrega" && (!v.address || v.address.trim().length < 3)) ctx.addIssue({ code: "custom", message: "Indique o endereço.", path: ["address"] });
  if (v.fulfillment === "levantamento" && !v.pickup_time) ctx.addIssue({ code: "custom", message: "Indique a hora pretendida.", path: ["pickup_time"] });
});
export type OrderInput = z.infer<typeof orderSchema>;

export const paymentReferenceSchema = z.object({
  code: z.string().regex(/^FH-\d+$/), t: z.string().uuid(),
  reference: z.string().trim().max(60).refine(isValidReference, "Referência inválida."),
  sender: z.string().trim().max(20).regex(/^[+\d\s-]*$/).optional().nullable(),
});
