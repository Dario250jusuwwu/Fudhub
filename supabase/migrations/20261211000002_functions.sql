-- FUD HUB — funções de negócio (preços no servidor, encomendas, stock, pagamentos, auditoria)
-- Todas as funções são "create or replace": seguras para correr várias vezes.

-- ---------------------------------------------------------------- identidade e permissões
create or replace function public.current_email() returns text
language sql stable as $$
  select lower(coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'email', ''))
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.admins a
    where (a.user_id is not null and a.user_id = auth.uid())
       or (public.current_email() <> '' and lower(a.email) = public.current_email())
  )
$$;

-- liga o user_id do admin na primeira entrada (chamado pela app depois do login)
create or replace function public.claim_admin() returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.current_email() = '' then return false; end if;
  update public.admins set user_id = auth.uid()
   where lower(email) = public.current_email() and (user_id is null or user_id = auth.uid());
  return found;
end $$;

-- ---------------------------------------------------------------- auditoria
create or replace function public.audit_row() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_id text;
begin
  v_id := coalesce(
    case when tg_op = 'DELETE' then to_jsonb(old) ->> 'id' else to_jsonb(new) ->> 'id' end,
    case when tg_op = 'DELETE' then to_jsonb(old) ->> 'key' else to_jsonb(new) ->> 'key' end);
  insert into public.activity_log (actor_id, actor_email, action, entity, entity_id, old_data, new_data)
  values (auth.uid(), nullif(public.current_email(), ''), lower(tg_op), tg_table_name, v_id,
          case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
          case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end);
  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  foreach t in array array['admins','categories','products','ingredients','recipes','recipe_items','suppliers',
                           'delivery_zones','settings','promotions','payments','expenses','financial_incomes',
                           'customers','orders'] loop
    execute format('drop trigger if exists trg_audit_%1$s on public.%1$s', t);
    execute format('create trigger trg_audit_%1$s after insert or update or delete on public.%1$s for each row execute function public.audit_row()', t);
  end loop;
end $$;

-- ingrediente novo => linha de inventário
create or replace function public.ensure_inventory_row() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.inventory (ingredient_id, quantity) values (new.id, 0) on conflict do nothing;
  return new;
end $$;
drop trigger if exists trg_ingredient_inventory on public.ingredients;
create trigger trg_ingredient_inventory after insert on public.ingredients
  for each row execute function public.ensure_inventory_row();

-- ---------------------------------------------------------------- custos e disponibilidade
create or replace function public.product_unit_cost(p_product_id uuid) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(sum(ri.quantity * i.unit_cost), 0)::numeric(14,4)
  from public.recipes r
  join public.recipe_items ri on ri.recipe_id = r.id
  join public.ingredients i on i.id = ri.ingredient_id
  where r.product_id = p_product_id
$$;

-- quantas unidades se podem fazer com o stock actual (null = sem ficha técnica)
create or replace function public.product_max_units(p_product_id uuid) returns int
language sql stable security definer set search_path = public as $$
  select case when count(ri.id) = 0 then null
              else greatest(0, floor(min(coalesce(inv.quantity, 0) / ri.quantity)))::int end
  from public.recipes r
  join public.recipe_items ri on ri.recipe_id = r.id
  left join public.inventory inv on inv.ingredient_id = ri.ingredient_id
  where r.product_id = p_product_id
$$;

-- vista pública de disponibilidade (não expõe custos nem quantidades de stock)
create or replace view public.product_availability
with (security_invoker = false) as
select p.id as product_id,
       (p.active and p.available and coalesce(public.product_max_units(p.id), 1) > 0) as can_order,
       (public.product_max_units(p.id) is not null and public.product_max_units(p.id) = 0) as out_of_stock
from public.products p
where p.active;

-- ---------------------------------------------------------------- definições
create or replace function public.setting_text(p_key text) returns text
language sql stable security definer set search_path = public as $$
  select nullif(trim(both '"' from (select value::text from public.settings where key = p_key)), '')
$$;

-- ---------------------------------------------------------------- cálculo de preço (fonte de verdade)
-- payload: { fulfillment, zone_id, promo_code, items:[{product_id, quantity, options:[nomes], notes}] }
create or replace function public.price_order(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_item jsonb;
  v_prod record;
  v_qty int;
  v_opt text;
  v_opt_price numeric;
  v_unit numeric;
  v_lines jsonb := '[]'::jsonb;
  v_subtotal numeric := 0;
  v_fee numeric := 0;
  v_zone record;
  v_zone_name text;
  v_eta int;
  v_promo record;
  v_best_promo uuid;
  v_discount numeric := 0;
  v_d numeric;
  v_errors jsonb := '[]'::jsonb;
  v_needed jsonb := '{}'::jsonb;
  v_ing record;
  v_fulfillment text := p ->> 'fulfillment';
  v_code text := nullif(upper(trim(coalesce(p ->> 'promo_code', ''))), '');
  v_count int := 0;
begin
  if v_fulfillment not in ('entrega','levantamento') then
    v_errors := v_errors || jsonb_build_array('modalidade_invalida');
  end if;
  if jsonb_typeof(p -> 'items') <> 'array' or jsonb_array_length(p -> 'items') = 0 then
    return jsonb_build_object('ok', false, 'errors', jsonb_build_array('carrinho_vazio'));
  end if;
  if jsonb_array_length(p -> 'items') > 30 then
    return jsonb_build_object('ok', false, 'errors', jsonb_build_array('demasiados_itens'));
  end if;

  for v_item in select * from jsonb_array_elements(p -> 'items') loop
    v_qty := coalesce((v_item ->> 'quantity')::int, 0);
    if v_qty < 1 or v_qty > 50 then
      v_errors := v_errors || jsonb_build_array('quantidade_invalida');
      continue;
    end if;
    select pr.id, pr.name, pr.price, pr.active, pr.available, pr.options, c.name as category_name
      into v_prod
      from public.products pr left join public.categories c on c.id = pr.category_id
     where pr.id = (v_item ->> 'product_id')::uuid;
    if not found or not v_prod.active or not v_prod.available then
      v_errors := v_errors || jsonb_build_array('produto_indisponivel:' || coalesce(v_prod.name, v_item ->> 'product_id'));
      continue;
    end if;
    v_unit := v_prod.price;
    -- opções: só se aceitam as que o administrador definiu; o preço vem da BD
    for v_opt in select jsonb_array_elements_text(coalesce(v_item -> 'options', '[]'::jsonb)) loop
      select (o ->> 'price')::numeric into v_opt_price
        from jsonb_array_elements(v_prod.options) o where o ->> 'name' = v_opt limit 1;
      if v_opt_price is null then
        v_errors := v_errors || jsonb_build_array('opcao_invalida:' || v_opt);
      else
        v_unit := v_unit + v_opt_price;
      end if;
    end loop;
    v_lines := v_lines || jsonb_build_object(
      'product_id', v_prod.id, 'product_name', v_prod.name, 'category_name', v_prod.category_name,
      'unit_price', round(v_unit, 2), 'quantity', v_qty, 'line_total', round(v_unit * v_qty, 2),
      'options', coalesce(v_item -> 'options', '[]'::jsonb),
      'notes', left(coalesce(v_item ->> 'notes', ''), 300));
    v_subtotal := v_subtotal + round(v_unit * v_qty, 2);
    -- ingredientes necessários
    for v_ing in select ri.ingredient_id, ri.quantity from public.recipes r
                   join public.recipe_items ri on ri.recipe_id = r.id where r.product_id = v_prod.id loop
      v_needed := jsonb_set(v_needed, array[v_ing.ingredient_id::text],
        to_jsonb(coalesce((v_needed ->> v_ing.ingredient_id::text)::numeric, 0) + v_ing.quantity * v_qty));
    end loop;
  end loop;

  -- stock suficiente?
  for v_ing in select i.name, inv.quantity as have, (n.value)::numeric as need
                 from jsonb_each_text(v_needed) n
                 join public.ingredients i on i.id = n.key::uuid
                 left join public.inventory inv on inv.ingredient_id = i.id loop
    if coalesce(v_ing.have, 0) < v_ing.need then
      v_errors := v_errors || jsonb_build_array('stock_insuficiente:' || v_ing.name);
    end if;
  end loop;

  -- entrega
  if v_fulfillment = 'entrega' then
    select * into v_zone from public.delivery_zones where id = nullif(p ->> 'zone_id', '')::uuid;
    if not found or not v_zone.active then
      v_errors := v_errors || jsonb_build_array('zona_invalida');
    else
      v_fee := v_zone.fee; v_zone_name := v_zone.name; v_eta := v_zone.eta_minutes;
    end if;
  elsif v_fulfillment = 'levantamento' then
    if public.setting_text('pickup_address') is null then
      v_errors := v_errors || jsonb_build_array('levantamento_nao_configurado');
    end if;
  end if;

  -- promoções: código explícito, senão a melhor automática (sem código)
  for v_promo in
    select * from public.promotions pr
     where pr.active
       and (pr.starts_at is null or pr.starts_at <= now())
       and (pr.ends_at is null or pr.ends_at >= now())
       and (pr.max_uses is null or pr.uses < pr.max_uses)
       and pr.kind <> 'offer'
       and ((v_code is not null and upper(pr.code) = v_code) or (v_code is null and pr.code is null))
  loop
    v_d := 0;
    if v_subtotal >= v_promo.min_subtotal then
      if v_promo.kind = 'percent' then
        select round(coalesce(sum((l ->> 'line_total')::numeric), 0) * least(v_promo.value, 100) / 100, 2) into v_d
          from jsonb_array_elements(v_lines) l
         where cardinality(v_promo.product_ids) = 0 or (l ->> 'product_id')::uuid = any (v_promo.product_ids);
      elsif v_promo.kind = 'fixed' then
        v_d := least(v_promo.value, v_subtotal);
      elsif v_promo.kind = 'combo_price' and cardinality(v_promo.product_ids) > 0 then
        select count(distinct (l ->> 'product_id')) into v_count from jsonb_array_elements(v_lines) l
         where (l ->> 'product_id')::uuid = any (v_promo.product_ids);
        if v_count = cardinality(v_promo.product_ids) then
          select greatest(0, sum(x.price) - v_promo.value) into v_d
            from (select distinct on (l ->> 'product_id') (l ->> 'unit_price')::numeric as price
                    from jsonb_array_elements(v_lines) l
                   where (l ->> 'product_id')::uuid = any (v_promo.product_ids)) x;
        end if;
      end if;
    end if;
    if v_d > v_discount then v_discount := v_d; v_best_promo := v_promo.id; end if;
  end loop;
  if v_code is not null and v_best_promo is null then
    v_errors := v_errors || jsonb_build_array('codigo_promocional_invalido');
  end if;
  v_discount := least(v_discount, v_subtotal);

  return jsonb_build_object(
    'ok', jsonb_array_length(v_errors) = 0,
    'errors', v_errors,
    'items', v_lines,
    'subtotal', round(v_subtotal, 2),
    'discount', round(v_discount, 2),
    'delivery_fee', round(v_fee, 2),
    'total', round(v_subtotal - v_discount + v_fee, 2),
    'promotion_id', v_best_promo,
    'zone_name', v_zone_name,
    'eta_minutes', v_eta);
end $$;

-- ---------------------------------------------------------------- notificações
create or replace function public.notify(p_kind text, p_title text, p_body text, p_order uuid default null, p_ingredient uuid default null)
returns void language sql security definer set search_path = public as $$
  insert into public.notifications (kind, title, body, order_id, ingredient_id)
  values (p_kind, p_title, p_body, p_order, p_ingredient);
$$;

-- ---------------------------------------------------------------- criar encomenda (cliente anónimo ou autenticado)
create or replace function public.create_order(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_key text := trim(coalesce(p ->> 'idempotency_key', ''));
  v_existing record;
  v_quote jsonb;
  v_name text := left(trim(coalesce(p #>> '{customer,name}', '')), 120);
  v_phone text := regexp_replace(coalesce(p #>> '{customer,phone}', ''), '[^0-9+]', '', 'g');
  v_channel text := coalesce(nullif(p ->> 'channel', ''), 'app');
  v_method text := coalesce(nullif(p ->> 'payment_method', ''), 'dinheiro_entrega');
  v_customer uuid;
  v_order record;
  v_line jsonb;
  v_is_test boolean := coalesce((p ->> 'is_test')::boolean, false) and public.is_admin();
  v_store_open text := public.setting_text('store_open');
begin
  if length(v_key) < 8 or length(v_key) > 100 then raise exception 'FH:idempotency_key_invalida'; end if;
  select id, code, tracking_token, total, status into v_existing from public.orders where idempotency_key = v_key;
  if found then
    return jsonb_build_object('ok', true, 'duplicate', true, 'order_id', v_existing.id, 'code', v_existing.code,
                              'tracking_token', v_existing.tracking_token, 'total', v_existing.total);
  end if;

  if v_store_open = 'false' then raise exception 'FH:loja_fechada'; end if;
  if length(v_name) < 2 then raise exception 'FH:nome_obrigatorio'; end if;
  if length(regexp_replace(v_phone, '[^0-9]', '', 'g')) < 8 then raise exception 'FH:telefone_invalido'; end if;
  if v_channel not in ('app','whatsapp') then raise exception 'FH:canal_invalido'; end if;
  -- só dinheiro até haver integração digital configurada
  if v_method not in ('dinheiro_entrega','dinheiro_levantamento')
     and coalesce(public.setting_text('payments_' || v_method || '_enabled'), 'false') <> 'true' then
    raise exception 'FH:metodo_pagamento_indisponivel';
  end if;
  if (p ->> 'fulfillment') = 'entrega' and length(trim(coalesce(p ->> 'address', ''))) < 3 then
    raise exception 'FH:endereco_obrigatorio';
  end if;
  -- protecção simples contra abuso
  if (select count(*) from public.orders where customer_phone = v_phone and created_at > now() - interval '10 minutes') >= 5 then
    raise exception 'FH:demasiados_pedidos';
  end if;

  v_quote := public.price_order(p);
  if not (v_quote ->> 'ok')::boolean then
    raise exception 'FH:%', (select string_agg(e, ',') from jsonb_array_elements_text(v_quote -> 'errors') e);
  end if;

  insert into public.customers (name, phone, user_id, is_test)
  values (v_name, v_phone, auth.uid(), v_is_test)
  on conflict (phone, is_test) do update set name = excluded.name,
    user_id = coalesce(public.customers.user_id, excluded.user_id)
  returning id into v_customer;

  if (p ->> 'fulfillment') = 'entrega' and coalesce((p ->> 'save_address')::boolean, true) then
    insert into public.addresses (customer_id, bairro, address, reference_point, instructions)
    select v_customer, left(p ->> 'bairro', 120), left(p ->> 'address', 300), left(p ->> 'reference_point', 200), left(p ->> 'delivery_instructions', 300)
    where not exists (select 1 from public.addresses a where a.customer_id = v_customer and a.address = left(p ->> 'address', 300));
  end if;

  begin
    insert into public.orders (idempotency_key, customer_id, channel, fulfillment, whatsapp_status,
      customer_name, customer_phone, zone_id, zone_name, bairro, address, reference_point, delivery_instructions,
      pickup_time, notes, subtotal, discount, delivery_fee, total, promotion_id, promo_code, payment_method, is_test)
    values (v_key, v_customer, v_channel, p ->> 'fulfillment',
      case when v_channel = 'whatsapp' then 'iniciado' else 'nenhum' end,
      v_name, v_phone,
      case when p ->> 'fulfillment' = 'entrega' then nullif(p ->> 'zone_id', '')::uuid end,
      v_quote ->> 'zone_name',
      left(p ->> 'bairro', 120), left(p ->> 'address', 300), left(p ->> 'reference_point', 200),
      left(p ->> 'delivery_instructions', 300), left(p ->> 'pickup_time', 40), left(p ->> 'notes', 500),
      (v_quote ->> 'subtotal')::numeric, (v_quote ->> 'discount')::numeric, (v_quote ->> 'delivery_fee')::numeric,
      (v_quote ->> 'total')::numeric, nullif(v_quote ->> 'promotion_id', '')::uuid,
      nullif(upper(trim(coalesce(p ->> 'promo_code', ''))), ''), v_method, v_is_test)
    returning * into v_order;
  exception when unique_violation then
    select id, code, tracking_token, total into v_existing from public.orders where idempotency_key = v_key;
    return jsonb_build_object('ok', true, 'duplicate', true, 'order_id', v_existing.id, 'code', v_existing.code,
                              'tracking_token', v_existing.tracking_token, 'total', v_existing.total);
  end;

  for v_line in select * from jsonb_array_elements(v_quote -> 'items') loop
    insert into public.order_items (order_id, product_id, product_name, category_name, unit_price, quantity, line_total, options, notes)
    values (v_order.id, (v_line ->> 'product_id')::uuid, v_line ->> 'product_name', v_line ->> 'category_name',
            (v_line ->> 'unit_price')::numeric, (v_line ->> 'quantity')::int, (v_line ->> 'line_total')::numeric,
            coalesce(v_line -> 'options', '[]'::jsonb), nullif(v_line ->> 'notes', ''));
  end loop;

  insert into public.payments (order_id, method, amount, status) values (v_order.id, v_method, v_order.total, 'pendente');
  if v_order.promotion_id is not null then
    update public.promotions set uses = uses + 1 where id = v_order.promotion_id;
  end if;
  insert into public.order_status_history (order_id, from_status, to_status, changed_by, note)
  values (v_order.id, null, 'recebido', auth.uid(), v_channel);
  perform public.notify('nova_encomenda', 'Nova encomenda ' || v_order.code,
    v_order.customer_name || ' — ' || v_order.total || ' MT (' || v_order.fulfillment || ')', v_order.id);

  return jsonb_build_object('ok', true, 'duplicate', false, 'order_id', v_order.id, 'code', v_order.code,
    'tracking_token', v_order.tracking_token, 'subtotal', v_order.subtotal, 'discount', v_order.discount,
    'delivery_fee', v_order.delivery_fee, 'total', v_order.total, 'items', v_quote -> 'items',
    'zone_name', v_order.zone_name, 'eta_minutes', v_quote -> 'eta_minutes');
end $$;

-- ---------------------------------------------------------------- acompanhamento pelo cliente (código + token secreto)
create or replace function public.get_order_tracking(p_code text, p_token uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'code', o.code, 'status', o.status, 'whatsapp_status', o.whatsapp_status, 'fulfillment', o.fulfillment,
    'channel', o.channel, 'customer_name', o.customer_name, 'customer_phone', o.customer_phone,
    'zone_name', o.zone_name, 'bairro', o.bairro, 'address', o.address, 'reference_point', o.reference_point,
    'pickup_time', o.pickup_time, 'notes', o.notes, 'subtotal', o.subtotal, 'discount', o.discount,
    'delivery_fee', o.delivery_fee, 'total', o.total, 'payment_method', o.payment_method,
    'payment_status', o.payment_status, 'created_at', o.created_at, 'updated_at', o.updated_at,
    'items', (select coalesce(jsonb_agg(jsonb_build_object('product_name', i.product_name, 'quantity', i.quantity,
                'unit_price', i.unit_price, 'line_total', i.line_total, 'options', i.options, 'notes', i.notes)), '[]'::jsonb)
              from public.order_items i where i.order_id = o.id),
    'history', (select coalesce(jsonb_agg(jsonb_build_object('status', h.to_status, 'at', h.created_at) order by h.created_at), '[]'::jsonb)
              from public.order_status_history h where h.order_id = o.id))
  from public.orders o where o.code = p_code and o.tracking_token = p_token
$$;

-- o cliente indica que enviou a mensagem no WhatsApp (não confirma o pedido)
create or replace function public.mark_whatsapp_sent(p_code text, p_token uuid) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  update public.orders set whatsapp_status = 'enviado'
   where code = p_code and tracking_token = p_token and channel = 'whatsapp' and whatsapp_status = 'iniciado';
  return found;
end $$;

-- ---------------------------------------------------------------- stock: saída automática e reversão
create or replace function public.deduct_order_stock(p_order_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_order record;
  r record;
  v_cogs numeric := 0;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if v_order.stock_deducted_at is not null and v_order.stock_reverted_at is null then
    return; -- nunca descontar duas vezes
  end if;

  -- verificar primeiro (tudo ou nada)
  for r in
    select i.id, i.name, coalesce(inv.quantity, 0) as have, sum(ri.quantity * oi.quantity) as need
      from public.order_items oi
      join public.recipes rc on rc.product_id = oi.product_id
      join public.recipe_items ri on ri.recipe_id = rc.id
      join public.ingredients i on i.id = ri.ingredient_id
      left join public.inventory inv on inv.ingredient_id = i.id
     where oi.order_id = p_order_id
     group by i.id, i.name, inv.quantity
  loop
    if r.have < r.need then raise exception 'FH:stock_insuficiente:%', r.name; end if;
  end loop;

  for r in
    select ri.ingredient_id, i.unit_cost, sum(ri.quantity * oi.quantity) as qty
      from public.order_items oi
      join public.recipes rc on rc.product_id = oi.product_id
      join public.recipe_items ri on ri.recipe_id = rc.id
      join public.ingredients i on i.id = ri.ingredient_id
     where oi.order_id = p_order_id
     group by ri.ingredient_id, i.unit_cost
  loop
    update public.inventory set quantity = quantity - r.qty, updated_at = now() where ingredient_id = r.ingredient_id;
    insert into public.stock_movements (ingredient_id, kind, quantity, unit_cost, order_id, created_by, notes)
    values (r.ingredient_id, 'saida_venda', -r.qty, r.unit_cost, p_order_id, auth.uid(), 'Encomenda ' || v_order.code);
    perform public.check_low_stock(r.ingredient_id);
  end loop;

  update public.order_items oi set unit_cost = public.product_unit_cost(oi.product_id) where oi.order_id = p_order_id;
  select coalesce(sum(unit_cost * quantity), 0) into v_cogs from public.order_items where order_id = p_order_id;
  update public.orders set stock_deducted_at = now(), stock_reverted_at = null, cogs = v_cogs where id = p_order_id;
end $$;

create or replace function public.revert_order_stock(p_order_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_order record;
  r record;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if v_order.stock_deducted_at is null or v_order.stock_reverted_at is not null then
    return; -- nada para reverter / já revertido
  end if;
  for r in
    select ingredient_id, unit_cost, -sum(quantity) as qty
      from public.stock_movements
     where order_id = p_order_id and kind in ('saida_venda','reversao_venda')
     group by ingredient_id, unit_cost
    having sum(quantity) <> 0
  loop
    update public.inventory set quantity = quantity + r.qty, updated_at = now() where ingredient_id = r.ingredient_id;
    insert into public.stock_movements (ingredient_id, kind, quantity, unit_cost, order_id, created_by, notes)
    values (r.ingredient_id, 'reversao_venda', r.qty, r.unit_cost, p_order_id, auth.uid(), 'Cancelamento ' || v_order.code);
  end loop;
  update public.orders set stock_reverted_at = now(), cogs = 0 where id = p_order_id;
end $$;

create or replace function public.check_low_stock(p_ingredient uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v record;
begin
  select i.id, i.name, i.unit, i.min_stock, coalesce(inv.quantity, 0) as qty into v
    from public.ingredients i left join public.inventory inv on inv.ingredient_id = i.id where i.id = p_ingredient;
  if v.qty <= 0 then
    if not exists (select 1 from public.notifications where ingredient_id = v.id and kind = 'stock_esgotado' and read_at is null) then
      perform public.notify('stock_esgotado', 'Esgotado: ' || v.name, 'Sem stock. Reponha para continuar a vender.', null, v.id);
    end if;
  elsif v.qty <= v.min_stock then
    if not exists (select 1 from public.notifications where ingredient_id = v.id and kind = 'stock_baixo' and read_at is null) then
      perform public.notify('stock_baixo', 'Stock baixo: ' || v.name, 'Restam ' || v.qty || ' ' || v.unit || ' (mínimo ' || v.min_stock || ').', null, v.id);
    end if;
  end if;
end $$;

-- ---------------------------------------------------------------- estados da encomenda (admin)
create or replace function public.allowed_next_status(p_from text, p_fulfillment text) returns text[]
language sql immutable as $$
  select case p_from
    when 'recebido' then array['confirmado','cancelado']
    when 'confirmado' then array['em_preparacao','cancelado']
    when 'em_preparacao' then case when p_fulfillment = 'entrega' then array['saiu_entrega','pronto','cancelado'] else array['pronto','cancelado'] end
    when 'pronto' then case when p_fulfillment = 'entrega' then array['saiu_entrega','concluido','cancelado'] else array['concluido','cancelado'] end
    when 'saiu_entrega' then array['concluido','cancelado']
    else array[]::text[] end
$$;

create or replace function public.admin_set_order_status(p_order_id uuid, p_status text, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_order record;
  v_title text;
begin
  if not public.is_admin() then raise exception 'FH:sem_permissao'; end if;
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'FH:encomenda_nao_encontrada'; end if;
  if not (p_status = any (public.allowed_next_status(v_order.status, v_order.fulfillment))) then
    raise exception 'FH:transicao_invalida:%->%', v_order.status, p_status;
  end if;

  -- saída de stock ao confirmar / entrar em preparação (uma única vez)
  if p_status in ('confirmado','em_preparacao') then
    perform public.deduct_order_stock(p_order_id);
  end if;
  -- reversão: cancelado antes de entrar em preparação
  if p_status = 'cancelado' and v_order.status in ('recebido','confirmado') then
    perform public.revert_order_stock(p_order_id);
  end if;

  update public.orders set
    status = p_status,
    confirmed_at = case when p_status = 'confirmado' then now() else confirmed_at end,
    completed_at = case when p_status = 'concluido' then now() else completed_at end,
    cancelled_at = case when p_status = 'cancelado' then now() else cancelled_at end,
    cancel_reason = case when p_status = 'cancelado' then left(p_note, 300) else cancel_reason end,
    whatsapp_status = case when channel = 'whatsapp' and p_status = 'confirmado' then 'confirmado' else whatsapp_status end
  where id = p_order_id;

  if p_status = 'cancelado' then
    update public.payments set status = 'falhado' where order_id = p_order_id and status = 'pendente';
  end if;

  insert into public.order_status_history (order_id, from_status, to_status, changed_by, note)
  values (p_order_id, v_order.status, p_status, auth.uid(), left(p_note, 300));

  v_title := case p_status
    when 'confirmado' then 'Pedido confirmado' when 'em_preparacao' then 'Pedido em preparação'
    when 'pronto' then 'Pedido pronto' when 'saiu_entrega' then 'Pedido saiu para entrega'
    when 'concluido' then 'Pedido concluído' when 'cancelado' then 'Pedido cancelado' end;
  perform public.notify('pedido_' || p_status, v_title || ' — ' || v_order.code, v_order.customer_name, p_order_id);

  return jsonb_build_object('ok', true, 'status', p_status);
end $$;

-- ---------------------------------------------------------------- pagamentos (confirmação manual pelo admin)
create or replace function public.admin_confirm_payment(p_order_id uuid, p_method text default null, p_reference text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_order record;
  v_pay record;
  v_method text;
begin
  if not public.is_admin() then raise exception 'FH:sem_permissao'; end if;
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'FH:encomenda_nao_encontrada'; end if;
  if v_order.status = 'cancelado' then raise exception 'FH:encomenda_cancelada'; end if;
  if v_order.payment_status = 'pago' then return jsonb_build_object('ok', true, 'already', true); end if;
  v_method := coalesce(nullif(p_method, ''), v_order.payment_method);
  if v_method in ('mpesa','emola') and coalesce(trim(p_reference), '') = '' then
    raise exception 'FH:referencia_obrigatoria';
  end if;

  select * into v_pay from public.payments where order_id = p_order_id and status = 'pendente' order by created_at limit 1;
  if found then
    update public.payments set status = 'confirmado', method = v_method, amount = v_order.total,
      provider_ref = nullif(trim(p_reference), ''), confirmed_by = auth.uid(), confirmed_at = now()
     where id = v_pay.id returning * into v_pay;
  else
    insert into public.payments (order_id, method, amount, status, provider_ref, confirmed_by, confirmed_at)
    values (p_order_id, v_method, v_order.total, 'confirmado', nullif(trim(p_reference), ''), auth.uid(), now())
    returning * into v_pay;
  end if;

  update public.orders set payment_status = 'pago' where id = p_order_id;
  insert into public.cash_movements (direction, amount, source, payment_id, description, is_test, created_by)
  values ('entrada', v_order.total, 'venda', v_pay.id, 'Pagamento ' || v_order.code || ' (' || v_method || ')', v_order.is_test, auth.uid())
  on conflict (payment_id) do nothing;
  return jsonb_build_object('ok', true, 'payment_id', v_pay.id);
end $$;

-- ---------------------------------------------------------------- movimentos de stock manuais (admin)
-- p_kind: entrada | desperdicio | perda | consumo_interno | ajuste (p_quantity = quantidade contada)
create or replace function public.admin_stock_movement(
  p_ingredient uuid, p_kind text, p_quantity numeric, p_unit_cost numeric default null,
  p_supplier uuid default null, p_notes text default null, p_create_expense boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_ing record;
  v_have numeric;
  v_delta numeric;
  v_cost numeric;
  v_new_cost numeric;
begin
  if not public.is_admin() then raise exception 'FH:sem_permissao'; end if;
  if p_kind not in ('entrada','desperdicio','perda','consumo_interno','ajuste') then raise exception 'FH:tipo_invalido'; end if;
  if p_quantity is null or p_quantity < 0 or (p_kind <> 'ajuste' and p_quantity = 0) then raise exception 'FH:quantidade_invalida'; end if;
  select * into v_ing from public.ingredients where id = p_ingredient for update;
  if not found then raise exception 'FH:ingrediente_nao_encontrado'; end if;
  insert into public.inventory (ingredient_id, quantity) values (p_ingredient, 0) on conflict do nothing;
  select quantity into v_have from public.inventory where ingredient_id = p_ingredient for update;

  v_cost := v_ing.unit_cost;
  if p_kind = 'entrada' then
    v_delta := p_quantity;
    if p_unit_cost is not null then
      if p_unit_cost < 0 then raise exception 'FH:custo_invalido'; end if;
      v_cost := p_unit_cost;
      v_new_cost := case when v_have > 0 then (v_have * v_ing.unit_cost + p_quantity * p_unit_cost) / (v_have + p_quantity)
                         else p_unit_cost end;
      update public.ingredients set unit_cost = round(v_new_cost, 4), last_entry_at = now(),
        supplier_id = coalesce(p_supplier, supplier_id) where id = p_ingredient;
    else
      update public.ingredients set last_entry_at = now(), supplier_id = coalesce(p_supplier, supplier_id) where id = p_ingredient;
    end if;
    if p_create_expense and p_unit_cost is not null and p_quantity * p_unit_cost > 0 then
      insert into public.expenses (description, category, amount, payment_method, notes, created_by)
      values ('Compra: ' || v_ing.name || ' (' || p_quantity || ' ' || v_ing.unit || ')', 'ingredientes',
              round(p_quantity * p_unit_cost, 2), 'dinheiro', p_notes, auth.uid());
    end if;
  elsif p_kind = 'ajuste' then
    v_delta := p_quantity - v_have;
    if v_delta = 0 then return jsonb_build_object('ok', true, 'quantity', v_have); end if;
  else
    if p_quantity > v_have then raise exception 'FH:quantidade_superior_ao_stock'; end if;
    v_delta := -p_quantity;
  end if;

  update public.inventory set quantity = quantity + v_delta, updated_at = now() where ingredient_id = p_ingredient;
  insert into public.stock_movements (ingredient_id, kind, quantity, unit_cost, supplier_id, notes, created_by)
  values (p_ingredient, p_kind, v_delta, v_cost, p_supplier, left(p_notes, 300), auth.uid());
  perform public.check_low_stock(p_ingredient);
  return jsonb_build_object('ok', true, 'quantity', v_have + v_delta);
end $$;

-- ---------------------------------------------------------------- caixa: despesas e receitas geram movimentos
create or replace function public.expense_cash_movement() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into public.cash_movements (direction, amount, source, expense_id, description, movement_date, is_test, created_by)
    values ('saida', new.amount, 'despesa', new.id, new.description, new.expense_date, new.is_test, new.created_by);
  else
    update public.cash_movements set amount = new.amount, description = new.description, movement_date = new.expense_date
     where expense_id = new.id;
  end if;
  return new;
end $$;
drop trigger if exists trg_expense_cash on public.expenses;
create trigger trg_expense_cash after insert or update of amount, description, expense_date on public.expenses
  for each row execute function public.expense_cash_movement();

create or replace function public.income_cash_movement() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into public.cash_movements (direction, amount, source, income_id, description, movement_date, is_test, created_by)
    values ('entrada', new.amount, 'receita', new.id, new.description, new.income_date, new.is_test, new.created_by);
  else
    update public.cash_movements set amount = new.amount, description = new.description, movement_date = new.income_date
     where income_id = new.id;
  end if;
  return new;
end $$;
drop trigger if exists trg_income_cash on public.financial_incomes;
create trigger trg_income_cash after insert or update of amount, description, income_date on public.financial_incomes
  for each row execute function public.income_cash_movement();

-- created_by automático
create or replace function public.set_created_by() returns trigger
language plpgsql as $$
begin
  if new.created_by is null then new.created_by := auth.uid(); end if;
  return new;
end $$;
drop trigger if exists trg_expense_created_by on public.expenses;
create trigger trg_expense_created_by before insert on public.expenses for each row execute function public.set_created_by();
drop trigger if exists trg_income_created_by on public.financial_incomes;
create trigger trg_income_created_by before insert on public.financial_incomes for each row execute function public.set_created_by();
