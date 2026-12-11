import { describe, it, expect, beforeAll } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { freshDb, as, ADMIN, USER, expectError } from "./harness";

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
let db: PGlite;
const ids: Record<string, string> = {};

async function one<T = Row>(sql: string, params: unknown[] = []) {
  const r = await db.query<T>(sql, params);
  return r.rows[0];
}
function payload(extra: Partial<Row> = {}) {
  return {
    idempotency_key: "key-" + Math.random().toString(36).slice(2),
    fulfillment: "entrega",
    zone_id: ids.zone,
    customer: { name: "Cliente Teste", phone: "+25884" + String(Math.floor(Math.random() * 1e7)).padStart(7, "0") },
    address: "Rua 1, casa 2",
    bairro: "Central",
    items: [{ product_id: ids.burger, quantity: 2 }],
    payment_method: "dinheiro_entrega",
    ...extra,
  };
}
async function createOrder(who: Parameters<typeof as>[1], p: Row) {
  const rows = await as<Row>(db, who, "select public.create_order($1::jsonb) r", [JSON.stringify(p)]);
  return rows[0].r as Row;
}

beforeAll(async () => {
  db = await freshDb({ runTwice: true });
  ids.burger = (await one("select id from products where slug='hamburguer-normal'"))!.id;
  ids.fries = (await one("select id from products where slug='batata-frita'"))!.id;
  ids.pao = (await one("select id from ingredients where name='Pão de hambúrguer'"))!.id;
  ids.carne = (await one("select id from ingredients where name='Carne de hambúrguer'"))!.id;
  // configuração feita pelo admin (via RLS de admin)
  await as(db, ADMIN, "insert into delivery_zones (name, fee, eta_minutes) values ('Zona A', 60, 40)");
  ids.zone = (await one("select id from delivery_zones where name='Zona A'"))!.id;
  await as(db, ADMIN, "update settings set value = to_jsonb('Av. Teste 1'::text) where key='pickup_address'");
  await as(db, ADMIN, "insert into recipes (product_id) values ($1)", [ids.burger]);
  const rec = (await one("select id from recipes where product_id=$1", [ids.burger]))!.id;
  await as(db, ADMIN, "insert into recipe_items (recipe_id, ingredient_id, quantity) values ($1,$2,1),($1,$3,1)", [rec, ids.pao, ids.carne]);
  await as(db, ADMIN, "select admin_stock_movement($1,'entrada',100,8,null,'stock inicial',false)", [ids.pao]);
  await as(db, ADMIN, "select admin_stock_movement($1,'entrada',100,30,null,'stock inicial',false)", [ids.carne]);
});

describe("migrações e seed", () => {
  it("menu oficial com 9 produtos e preços exactos, sem bebidas", async () => {
    const rows = (await db.query<Row>("select slug, price::text from products where not is_test order by slug")).rows;
    expect(Object.fromEntries(rows.map((r) => [r.slug, r.price]))).toEqual({
      "batata-frita": "50.00", "batata-ovo": "70.00", "batata-rachel": "80.00", "batata-salada": "70.00",
      "batata-salada-ovo-rachel": "140.00", "hamburguer-completo": "150.00", "hamburguer-duplo-big": "260.00",
      "hamburguer-normal": "100.00", "hamburguer-simples": "50.00",
    });
  });
  it("RLS activo em todas as tabelas públicas", async () => {
    const rows = (await db.query<Row>("select relname from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and not c.relrowsecurity")).rows;
    expect(rows).toEqual([]);
  });
  it("dinheiro guardado como NUMERIC", async () => {
    const rows = (await db.query<Row>("select table_name, column_name, data_type from information_schema.columns where table_schema='public' and column_name in ('price','total','subtotal','amount','fee','unit_cost','cogs') and data_type <> 'numeric'")).rows;
    expect(rows).toEqual([]);
  });
  it("seed é idempotente sobre um menu já existente sem slug", async () => {
    const d2 = await freshDb({ withSeed: false });
    await d2.exec("insert into categories (name) values ('Hambúrgueres'); insert into products (name, price) values ('Hambúrguer simples', 55)");
    const { readFileSync } = await import("node:fs");
    const seed = readFileSync("supabase/seed.sql", "utf8");
    await d2.exec(seed); await d2.exec(seed);
    const r = (await d2.query<Row>("select count(*)::int n, max(price)::text p from products where slug='hamburguer-simples'")).rows[0];
    expect(r.n).toBe(1); expect(r.p).toBe("55.00"); // preço editado pelo dono é mantido
    expect((await d2.query<Row>("select count(*)::int n from products")).rows[0].n).toBe(9);
  });
});

describe("segurança (RLS)", () => {
  it("anónimo lê o menu mas não custos, stock nem encomendas", async () => {
    expect((await as(db, "anon", "select id from products")).length).toBe(9);
    await expectError(as(db, "anon", "select * from ingredients"), /permission denied/);
    await expectError(as(db, "anon", "select * from inventory"), /permission denied/);
    await expectError(as(db, "anon", "select * from orders"), /permission denied/);
    await expectError(as(db, "anon", "select * from activity_log"), /permission denied/);
  });
  it("cliente não altera preços, stock nem custos", async () => {
    await expectError(as(db, "anon", "update products set price = 1"), /permission denied/);
    const r = await as(db, USER, "update products set price = 1 returning id");
    expect(r).toEqual([]);
    await expectError(as(db, USER, "update inventory set quantity = 9999"), /permission denied/);
    expect(await as(db, USER, "update ingredients set unit_cost = 0 returning id")).toEqual([]);
    await expectError(as(db, USER, "insert into orders (idempotency_key, fulfillment, customer_name, customer_phone, subtotal, total) values ('xxxxxxxxx','entrega','a','1',1,1)"), /row-level security/);
    await expectError(as(db, USER, "select admin_stock_movement($1,'entrada',5)", [ids.pao]), /sem_permissao/);
    await expectError(as(db, "anon", "select admin_set_order_status(gen_random_uuid(),'confirmado')"), /permission denied/);
    expect((await one("select price::text p from products where id=$1", [ids.burger]))!.p).toBe("100.00");
  });
  it("nem o admin altera stock, caixa ou pagamentos sem passar pelas funções (histórico garantido)", async () => {
    await expectError(as(db, ADMIN, "update inventory set quantity = 999"), /permission denied/);
    await expectError(as(db, ADMIN, "insert into cash_movements (direction, amount, source) values ('entrada', 1, 'ajuste')"), /permission denied/);
    await expectError(as(db, ADMIN, "update payments set status = 'confirmado'"), /permission denied/);
    expect((await as(db, ADMIN, "select * from inventory")).length).toBeGreaterThan(0);
  });
  it("promoções com código ficam escondidas do público", async () => {
    await as(db, ADMIN, "insert into promotions (name, kind, value, code) values ('Secreta', 'percent', 10, 'SEGREDO')");
    expect((await as<Row>(db, "anon", "select code from promotions")).map((r) => r.code)).not.toContain("SEGREDO");
  });
  it("histórico de actividades regista alterações e não pode ser apagado", async () => {
    await as(db, ADMIN, "update products set description = 'x' where id = $1", [ids.fries]);
    const log = await as<Row>(db, ADMIN, "select actor_email from activity_log where entity='products' and action='update' order by id desc limit 1");
    expect(log[0].actor_email).toBe(ADMIN.email);
    await expectError(as(db, ADMIN, "delete from activity_log"), /permission denied/);
  });
  it("storage: só admin carrega ficheiros", async () => {
    await expectError(as(db, USER, "insert into storage.objects (bucket_id, name) values ('media','x.mp4')"), /row-level security/);
    await as(db, ADMIN, "insert into storage.objects (bucket_id, name) values ('media','products/x.mp4')");
    await as(db, ADMIN, "insert into storage.objects (bucket_id, name) values ('ads','a.webp')");
  });
});

describe("encomendas e preços no servidor", () => {
  it("calcula o preço a partir da BD, ignorando preços enviados pelo cliente", async () => {
    const p = payload({ items: [{ product_id: ids.burger, quantity: 2, unit_price: 1 }, { product_id: ids.fries, quantity: 1 }] });
    const r = await createOrder("anon", p);
    expect(r.ok).toBe(true);
    expect(Number(r.subtotal)).toBe(250);
    expect(Number(r.delivery_fee)).toBe(60);
    expect(Number(r.total)).toBe(310);
    expect(r.code).toMatch(/^FH-\d+$/);
  });
  it("chave de idempotência impede encomendas duplicadas", async () => {
    const p = payload();
    const a = await createOrder("anon", p);
    const b = await createOrder("anon", p);
    expect(b.duplicate).toBe(true);
    expect(b.order_id).toBe(a.order_id);
    expect((await one("select count(*)::int n from orders where idempotency_key=$1", [p.idempotency_key]))!.n).toBe(1);
  });
  it("rejeita zona inexistente, produto indisponível e pagamento digital não configurado", async () => {
    await expectError(createOrder("anon", payload({ zone_id: "00000000-0000-0000-0000-000000000000" })), /zona_invalida/);
    await as(db, ADMIN, "update products set available=false where id=$1", [ids.fries]);
    await expectError(createOrder("anon", payload({ items: [{ product_id: ids.fries, quantity: 1 }] })), /produto_indisponivel/);
    await as(db, ADMIN, "update products set available=true where id=$1", [ids.fries]);
    await expectError(createOrder("anon", payload({ payment_method: "mpesa" })), /metodo_pagamento_indisponivel/);
  });
  it("levantamento usa endereço configurado e não cobra taxa", async () => {
    const r = await createOrder("anon", payload({ fulfillment: "levantamento", zone_id: null, address: null, pickup_time: "12:30", payment_method: "dinheiro_levantamento" }));
    expect(Number(r.delivery_fee)).toBe(0);
    expect(Number(r.total)).toBe(200);
  });
  it("aplica código promocional válido", async () => {
    const r = await createOrder("anon", payload({ promo_code: "segredo" }));
    expect(Number(r.discount)).toBe(20);
    expect(Number(r.total)).toBe(240);
    await expectError(createOrder("anon", payload({ promo_code: "NAOEXISTE" })), /codigo_promocional_invalido/);
  });
  it("limita pedidos repetidos do mesmo telefone (anti-abuso)", async () => {
    const phone = "+258849999999";
    for (let i = 0; i < 5; i++) await createOrder("anon", payload({ customer: { name: "Abuso", phone } }));
    await expectError(createOrder("anon", payload({ customer: { name: "Abuso", phone } })), /demasiados_pedidos/);
  });
  it("estados do WhatsApp: iniciado → enviado → confirmado", async () => {
    const r = await createOrder("anon", payload({ channel: "whatsapp" }));
    let o = (await one("select whatsapp_status from orders where id=$1", [r.order_id]))!;
    expect(o.whatsapp_status).toBe("iniciado");
    expect((await as<Row>(db, "anon", "select mark_whatsapp_sent($1,$2) ok", [r.code, r.tracking_token]))[0].ok).toBe(true);
    expect((await as<Row>(db, "anon", "select mark_whatsapp_sent($1,gen_random_uuid()) ok", [r.code]))[0].ok).toBe(false);
    await as(db, ADMIN, "select admin_set_order_status($1,'confirmado')", [r.order_id]);
    o = (await one("select whatsapp_status, status from orders where id=$1", [r.order_id]))!;
    expect(o).toEqual({ whatsapp_status: "confirmado", status: "confirmado" });
  });
  it("acompanhamento só com o token secreto", async () => {
    const r = await createOrder("anon", payload());
    const ok = await as<Row>(db, "anon", "select get_order_tracking($1,$2) t", [r.code, r.tracking_token]);
    expect(ok[0].t.status).toBe("recebido");
    const bad = await as<Row>(db, "anon", "select get_order_tracking($1,gen_random_uuid()) t", [r.code]);
    expect(bad[0].t).toBeNull();
  });
});

describe("stock automático", () => {
  const qty = async (id: string) => Number((await one("select quantity from inventory where ingredient_id=$1", [id]))!.quantity);

  it("desconta ao confirmar, nunca duas vezes, e calcula o custo (CMV)", async () => {
    const before = await qty(ids.pao);
    const r = await createOrder("anon", payload({ items: [{ product_id: ids.burger, quantity: 5 }] }));
    await as(db, ADMIN, "select admin_set_order_status($1,'confirmado')", [r.order_id]);
    expect(await qty(ids.pao)).toBe(before - 5);
    await as(db, ADMIN, "select admin_set_order_status($1,'em_preparacao')", [r.order_id]);
    expect(await qty(ids.pao)).toBe(before - 5); // não desconta de novo
    await as(db, ADMIN, "select deduct_order_stock($1)", [r.order_id]).catch(() => null);
    expect(await qty(ids.pao)).toBe(before - 5);
    const o = (await one("select cogs::numeric c from orders where id=$1", [r.order_id]))!;
    expect(Number(o.c)).toBe(5 * (8 + 30));
  });
  it("cancelamento antes da preparação reverte o stock (uma vez)", async () => {
    const before = await qty(ids.carne);
    const r = await createOrder("anon", payload({ items: [{ product_id: ids.burger, quantity: 3 }] }));
    await as(db, ADMIN, "select admin_set_order_status($1,'confirmado')", [r.order_id]);
    expect(await qty(ids.carne)).toBe(before - 3);
    await as(db, ADMIN, "select admin_set_order_status($1,'cancelado','cliente desistiu')", [r.order_id]);
    expect(await qty(ids.carne)).toBe(before);
    const o = (await one("select cogs::numeric c, stock_reverted_at is not null rev from orders where id=$1", [r.order_id]))!;
    expect(Number(o.c)).toBe(0); expect(o.rev).toBe(true);
    await expectError(as(db, ADMIN, "select admin_set_order_status($1,'confirmado')", [r.order_id]), /transicao_invalida/);
  });
  it("cancelamento depois da preparação não devolve ingredientes", async () => {
    const before = await qty(ids.carne);
    const r = await createOrder("anon", payload({ items: [{ product_id: ids.burger, quantity: 1 }] }));
    await as(db, ADMIN, "select admin_set_order_status($1,'confirmado')", [r.order_id]);
    await as(db, ADMIN, "select admin_set_order_status($1,'em_preparacao')", [r.order_id]);
    await as(db, ADMIN, "select admin_set_order_status($1,'cancelado')", [r.order_id]);
    expect(await qty(ids.carne)).toBe(before - 1);
  });
  it("impede encomendas sem ingredientes suficientes e notifica stock baixo", async () => {
    await as(db, ADMIN, "update ingredients set min_stock = (select quantity + 10 from inventory where ingredient_id=$1) where id=$1", [ids.pao]);
    await as(db, ADMIN, "select admin_stock_movement($1,'desperdicio',1,null,null,'caiu ao chão',false)", [ids.pao]);
    const n = await as<Row>(db, ADMIN, "select kind from notifications where ingredient_id=$1", [ids.pao]);
    expect(n.map((x) => x.kind)).toContain("stock_baixo");
    await expectError(createOrder("anon", payload({ items: [{ product_id: ids.burger, quantity: 50 }, { product_id: ids.burger, quantity: 50 }] })), /stock_insuficiente/);
  });
  it("entrada actualiza custo médio ponderado e ajuste regista diferença", async () => {
    const id = (await one("select id from ingredients where name='Batata'"))!.id;
    await as(db, ADMIN, "select admin_stock_movement($1,'entrada',10,40,null,null,true)", [id]);
    await as(db, ADMIN, "select admin_stock_movement($1,'entrada',10,60,null,null,false)", [id]);
    expect(Number((await one("select unit_cost from ingredients where id=$1", [id]))!.unit_cost)).toBe(50);
    await as(db, ADMIN, "select admin_stock_movement($1,'ajuste',18)", [id]);
    expect(await qty(id)).toBe(18);
    const mv = await one("select kind, quantity::numeric q from stock_movements where ingredient_id=$1 order by id desc limit 1", [id]);
    expect(mv!.kind).toBe("ajuste"); expect(Number(mv!.q)).toBe(-2);
    // a entrada com despesa gerou uma despesa e saída de caixa
    expect((await one("select count(*)::int n from cash_movements where source='despesa' and amount=400"))!.n).toBe(1);
    await expectError(as(db, ADMIN, "select admin_stock_movement($1,'perda',999)", [id]), /quantidade_superior_ao_stock/);
  });
});

describe("pagamentos e caixa", () => {
  it("encomenda não paga não entra no caixa; confirmação cria entrada uma vez", async () => {
    const r = await createOrder("anon", payload());
    expect((await one("select count(*)::int n from cash_movements cm join payments p on p.id=cm.payment_id where p.order_id=$1", [r.order_id]))!.n).toBe(0);
    await as(db, ADMIN, "select admin_confirm_payment($1)", [r.order_id]);
    await as(db, ADMIN, "select admin_confirm_payment($1)", [r.order_id]);
    expect((await one("select count(*)::int n, sum(cm.amount)::numeric s from cash_movements cm join payments p on p.id=cm.payment_id where p.order_id=$1", [r.order_id]))!).toEqual({ n: 1, s: "260.00" });
    expect((await one("select payment_status from orders where id=$1", [r.order_id]))!.payment_status).toBe("pago");
  });
  it("M-Pesa manual exige referência", async () => {
    const r = await createOrder("anon", payload());
    await expectError(as(db, ADMIN, "select admin_confirm_payment($1,'mpesa',null)", [r.order_id]), /referencia_obrigatoria/);
  });
  it("despesas geram saída de caixa", async () => {
    await as(db, ADMIN, "insert into expenses (description, category, amount) values ('Energia Dez', 'energia', 1500)");
    expect((await one("select direction, amount::text a from cash_movements where description='Energia Dez'"))!).toEqual({ direction: "saida", a: "1500.00" });
  });
});

describe("anúncios", () => {
  it("público vê só anúncios activos dentro das datas; admin vê todos", async () => {
    await as(db, ADMIN, `insert into ads (title, media_url, sort_order, active, starts_at, ends_at) values
      ('Activo', '/a.webp', 1, true, now() - interval '1 day', now() + interval '1 day'),
      ('Inactivo', '/b.webp', 2, false, null, null),
      ('Expirado', '/c.webp', 3, true, now() - interval '3 day', now() - interval '1 day'),
      ('Futuro', '/d.webp', 4, true, now() + interval '1 day', null)`);
    expect((await as<Row>(db, "anon", "select title from ads order by sort_order")).map((r) => r.title)).toEqual(["Activo"]);
    expect((await as<Row>(db, ADMIN, "select title from ads")).length).toBe(4);
    await expectError(as(db, "anon", "insert into ads (title, media_url) values ('x','/x')"), /permission denied/);
    expect(await as(db, USER, "update ads set title='hack' returning id")).toEqual([]);
    await expectError(as(db, ADMIN, "insert into ads (title, media_url, link_type, link_url) values ('x','/x','url','javascript:alert(1)')"), /ads_link_url_check/);
  });
});
