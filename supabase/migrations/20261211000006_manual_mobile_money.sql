-- FUD HUB — pagamentos manuais por M-Pesa / e-Mola (transferência para o número da loja) + dinheiro.
-- Decisão do dono (2026-12-11): sem integração de API. O cliente transfere o total para o número
-- configurado (por defeito 85 380 6180, nome FUD HUB) e escreve a referência da transacção; o admin
-- confirma ou rejeita. O caixa só é actualizado na confirmação (uma única vez).
-- Migração aditiva e idempotente: pode ser corrida mais de uma vez.

-- ---------------------------------------------------------------- definições (não sobrepõe valores já editados)
insert into public.settings (key, value, is_public) values
  ('payments_mode',                 '"manual"'::jsonb,    true),
  ('payments_mobile_number',        '"853806180"'::jsonb, true),
  ('payments_mobile_name',          '"FUD HUB"'::jsonb,   true),
  ('payments_mpesa_manual_enabled', 'true'::jsonb,        true),
  ('payments_emola_manual_enabled', 'true'::jsonb,        true)
on conflict (key) do nothing;

-- ---------------------------------------------------------------- pagamentos: novos campos e estado "rejeitado"
alter table public.payments add column if not exists sender_phone text;
alter table public.payments add column if not exists source text not null default 'checkout';
alter table public.payments add column if not exists note text;
alter table public.payments add column if not exists reject_reason text;
alter table public.payments add column if not exists rejected_by uuid;
alter table public.payments add column if not exists rejected_at timestamptz;

alter table public.payments drop constraint if exists payments_status_check;
alter table public.payments add constraint payments_status_check
  check (status in ('pendente','confirmado','falhado','reembolsado','rejeitado'));
alter table public.payments drop constraint if exists payments_source_check;
alter table public.payments add constraint payments_source_check
  check (source in ('checkout','admin','cliente'));

create index if not exists payments_status_idx on public.payments (status, created_at desc);
create index if not exists payments_ref_idx on public.payments (method, upper(provider_ref)) where provider_ref is not null;

-- ---------------------------------------------------------------- histórico de estados de pagamento (só leitura para admin)
create table if not exists public.payment_events (
  id bigserial primary key,
  payment_id uuid not null references public.payments(id) on delete cascade,
  order_id uuid not null references public.orders(id) on delete cascade,
  from_status text,
  to_status text not null,
  reference text,
  note text,
  changed_by uuid,
  created_at timestamptz not null default now()
);
create index if not exists payment_events_payment_idx on public.payment_events (payment_id, created_at);
create index if not exists payment_events_order_idx on public.payment_events (order_id, created_at);

alter table public.payment_events enable row level security;
revoke all on public.payment_events from anon, authenticated;
grant select on public.payment_events to authenticated;
drop policy if exists admin_read on public.payment_events;
create policy admin_read on public.payment_events for select to authenticated using (public.is_admin());

-- registos antigos sem histórico ganham a linha inicial (uma vez)
insert into public.payment_events (payment_id, order_id, from_status, to_status, reference, note, created_at)
select p.id, p.order_id, null, p.status, p.provider_ref, 'histórico inicial', p.created_at
  from public.payments p
 where not exists (select 1 from public.payment_events e where e.payment_id = p.id);

-- ---------------------------------------------------------------- criar encomenda (com referência de pagamento)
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
  v_ref text := upper(regexp_replace(trim(coalesce(p ->> 'payment_reference', '')), '\s+', '', 'g'));
  v_sender text := nullif(regexp_replace(coalesce(p ->> 'payment_sender', ''), '[^0-9+]', '', 'g'), '');
  v_pay_id uuid;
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
  -- dinheiro sempre; M-Pesa / e-Mola por transferência manual (por defeito activa) ou API (desligada)
  if v_method not in ('dinheiro_entrega','dinheiro_levantamento','mpesa','emola') then
    raise exception 'FH:metodo_pagamento_indisponivel';
  end if;
  if v_method in ('mpesa','emola') then
    if coalesce(public.setting_text('payments_' || v_method || '_manual_enabled'), 'true') <> 'true'
       and coalesce(public.setting_text('payments_' || v_method || '_enabled'), 'false') <> 'true' then
      raise exception 'FH:metodo_pagamento_indisponivel';
    end if;
    if v_ref = '' then raise exception 'FH:referencia_obrigatoria'; end if;
    if v_ref !~ '^[A-Z0-9.\-/]{4,40}$' then raise exception 'FH:referencia_invalida'; end if;
    if exists (select 1 from public.payments where method = v_method and upper(provider_ref) = v_ref
                and status in ('pendente','confirmado')) then
      raise exception 'FH:referencia_ja_usada';
    end if;
  else
    v_ref := ''; v_sender := null;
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

  insert into public.payments (order_id, method, amount, status, provider_ref, sender_phone, source)
  values (v_order.id, v_method, v_order.total, 'pendente', nullif(v_ref, ''), left(v_sender, 20), 'checkout')
  returning id into v_pay_id;
  insert into public.payment_events (payment_id, order_id, from_status, to_status, reference, note, changed_by)
  values (v_pay_id, v_order.id, null, 'pendente', nullif(v_ref, ''),
          case when v_ref <> '' then 'Referência indicada pelo cliente' end, auth.uid());
  if v_ref <> '' then
    perform public.notify('pagamento_pendente', 'Pagamento por confirmar — ' || v_order.code,
      v_order.total || ' MT por ' || v_method || ' · ref. ' || v_ref, v_order.id);
  end if;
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
    'zone_name', v_order.zone_name, 'eta_minutes', v_quote -> 'eta_minutes',
    'payment_method', v_order.payment_method, 'payment_status', v_order.payment_status,
    'payment_reference', nullif(v_ref, ''));
end $$;

-- ---------------------------------------------------------------- acompanhamento (inclui o último pagamento)
create or replace function public.get_order_tracking(p_code text, p_token uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'code', o.code, 'status', o.status, 'whatsapp_status', o.whatsapp_status, 'fulfillment', o.fulfillment,
    'channel', o.channel, 'customer_name', o.customer_name, 'customer_phone', o.customer_phone,
    'zone_name', o.zone_name, 'bairro', o.bairro, 'address', o.address, 'reference_point', o.reference_point,
    'pickup_time', o.pickup_time, 'notes', o.notes, 'subtotal', o.subtotal, 'discount', o.discount,
    'delivery_fee', o.delivery_fee, 'total', o.total, 'payment_method', o.payment_method,
    'payment_status', o.payment_status, 'created_at', o.created_at, 'updated_at', o.updated_at,
    'payment', (select jsonb_build_object('status', p.status, 'reference', p.provider_ref, 'reject_reason', p.reject_reason)
                from public.payments p where p.order_id = o.id order by p.created_at desc limit 1),
    'items', (select coalesce(jsonb_agg(jsonb_build_object('product_name', i.product_name, 'quantity', i.quantity,
                'unit_price', i.unit_price, 'line_total', i.line_total, 'options', i.options, 'notes', i.notes)), '[]'::jsonb)
              from public.order_items i where i.order_id = o.id),
    'history', (select coalesce(jsonb_agg(jsonb_build_object('status', h.to_status, 'at', h.created_at) order by h.created_at), '[]'::jsonb)
              from public.order_status_history h where h.order_id = o.id))
  from public.orders o where o.code = p_code and o.tracking_token = p_token
$$;

-- ---------------------------------------------------------------- confirmar pagamento (mesma função auditada, agora com histórico)
create or replace function public.admin_confirm_payment(p_order_id uuid, p_method text default null, p_reference text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_order record;
  v_pay record;
  v_method text;
  v_ref text;
  v_has_pending boolean;
begin
  if not public.is_admin() then raise exception 'FH:sem_permissao'; end if;
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'FH:encomenda_nao_encontrada'; end if;
  if v_order.status = 'cancelado' then raise exception 'FH:encomenda_cancelada'; end if;
  if v_order.payment_status = 'pago' then return jsonb_build_object('ok', true, 'already', true); end if;
  v_method := coalesce(nullif(p_method, ''), v_order.payment_method);
  if v_method not in ('dinheiro_entrega','dinheiro_levantamento','mpesa','emola','outro') then
    raise exception 'FH:metodo_pagamento_indisponivel';
  end if;

  select * into v_pay from public.payments where order_id = p_order_id and status = 'pendente'
   order by created_at desc limit 1 for update;
  v_has_pending := found;
  v_ref := nullif(upper(trim(coalesce(p_reference, ''))), '');
  if v_ref is null and v_has_pending then v_ref := v_pay.provider_ref; end if;
  if v_method in ('mpesa','emola') and v_ref is null then
    raise exception 'FH:referencia_obrigatoria';
  end if;

  if v_has_pending then
    update public.payments set status = 'confirmado', method = v_method, amount = v_order.total,
      provider_ref = v_ref, confirmed_by = auth.uid(), confirmed_at = now()
     where id = v_pay.id returning * into v_pay;
    insert into public.payment_events (payment_id, order_id, from_status, to_status, reference, changed_by)
    values (v_pay.id, p_order_id, 'pendente', 'confirmado', v_ref, auth.uid());
  else
    insert into public.payments (order_id, method, amount, status, provider_ref, confirmed_by, confirmed_at, source)
    values (p_order_id, v_method, v_order.total, 'confirmado', v_ref, auth.uid(), now(), 'admin')
    returning * into v_pay;
    insert into public.payment_events (payment_id, order_id, from_status, to_status, reference, note, changed_by)
    values (v_pay.id, p_order_id, null, 'confirmado', v_ref, 'registado pelo admin', auth.uid());
  end if;
  -- outros pedidos de pagamento pendentes da mesma encomenda deixam de contar
  update public.payments set status = 'falhado' where order_id = p_order_id and status = 'pendente' and id <> v_pay.id;

  update public.orders set payment_status = 'pago', payment_method = v_method where id = p_order_id;
  insert into public.cash_movements (direction, amount, source, payment_id, description, is_test, created_by)
  values ('entrada', v_order.total, 'venda', v_pay.id, 'Pagamento ' || v_order.code || ' (' || v_method || ')', v_order.is_test, auth.uid())
  on conflict (payment_id) do nothing;
  return jsonb_build_object('ok', true, 'payment_id', v_pay.id);
end $$;

-- ---------------------------------------------------------------- rejeitar pagamento (referência errada, valor em falta…)
create or replace function public.admin_reject_payment(p_payment_id uuid, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_pay record;
  v_order record;
begin
  if not public.is_admin() then raise exception 'FH:sem_permissao'; end if;
  select * into v_pay from public.payments where id = p_payment_id for update;
  if not found then raise exception 'FH:pagamento_nao_encontrado'; end if;
  if v_pay.status = 'rejeitado' then return jsonb_build_object('ok', true, 'already', true); end if;
  if v_pay.status <> 'pendente' then raise exception 'FH:pagamento_nao_pendente'; end if;
  select * into v_order from public.orders where id = v_pay.order_id for update;

  update public.payments set status = 'rejeitado', reject_reason = left(nullif(trim(p_reason), ''), 300),
    rejected_by = auth.uid(), rejected_at = now() where id = p_payment_id;
  insert into public.payment_events (payment_id, order_id, from_status, to_status, reference, note, changed_by)
  values (p_payment_id, v_pay.order_id, 'pendente', 'rejeitado', v_pay.provider_ref, left(p_reason, 300), auth.uid());
  if v_order.payment_status = 'pendente'
     and not exists (select 1 from public.payments where order_id = v_pay.order_id and status = 'pendente') then
    update public.orders set payment_status = 'falhado' where id = v_pay.order_id;
  end if;
  perform public.notify('pagamento_rejeitado', 'Pagamento rejeitado — ' || v_order.code,
    coalesce(nullif(trim(p_reason), ''), 'Sem motivo'), v_pay.order_id);
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- registo manual pelo admin (dinheiro, WhatsApp, etc.)
create or replace function public.admin_register_payment(p_order_id uuid, p_method text, p_reference text default null, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_res jsonb;
begin
  if not public.is_admin() then raise exception 'FH:sem_permissao'; end if;
  v_res := public.admin_confirm_payment(p_order_id, p_method, p_reference);
  if nullif(trim(p_note), '') is not null and v_res ? 'payment_id' then
    update public.payments set note = left(trim(p_note), 300), source = 'admin' where id = (v_res ->> 'payment_id')::uuid;
    insert into public.payment_events (payment_id, order_id, from_status, to_status, note, changed_by)
    values ((v_res ->> 'payment_id')::uuid, p_order_id, 'confirmado', 'confirmado', left(trim(p_note), 300), auth.uid());
  end if;
  return v_res;
end $$;

-- ---------------------------------------------------------------- cliente reenvia a referência (após rejeição ou se faltou)
create or replace function public.submit_payment_reference(p_code text, p_token uuid, p_reference text, p_sender text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_order record;
  v_pay record;
  v_ref text := upper(regexp_replace(trim(coalesce(p_reference, '')), '\s+', '', 'g'));
  v_sender text := left(nullif(regexp_replace(coalesce(p_sender, ''), '[^0-9+]', '', 'g'), ''), 20);
begin
  select * into v_order from public.orders where code = p_code and tracking_token = p_token for update;
  if not found then raise exception 'FH:encomenda_nao_encontrada'; end if;
  if v_order.status = 'cancelado' then raise exception 'FH:encomenda_cancelada'; end if;
  if v_order.payment_status = 'pago' then return jsonb_build_object('ok', true, 'already', true); end if;
  if v_order.payment_method not in ('mpesa','emola') then raise exception 'FH:metodo_pagamento_indisponivel'; end if;
  if v_ref = '' then raise exception 'FH:referencia_obrigatoria'; end if;
  if v_ref !~ '^[A-Z0-9.\-/]{4,40}$' then raise exception 'FH:referencia_invalida'; end if;
  if exists (select 1 from public.payments where method = v_order.payment_method and upper(provider_ref) = v_ref
              and status in ('pendente','confirmado') and order_id <> v_order.id) then
    raise exception 'FH:referencia_ja_usada';
  end if;
  if (select count(*) from public.payment_events where order_id = v_order.id and created_at > now() - interval '10 minutes') >= 6 then
    raise exception 'FH:demasiados_pedidos';
  end if;

  select * into v_pay from public.payments where order_id = v_order.id and status = 'pendente'
   order by created_at desc limit 1 for update;
  if found then
    update public.payments set provider_ref = v_ref, sender_phone = coalesce(v_sender, sender_phone) where id = v_pay.id;
    insert into public.payment_events (payment_id, order_id, from_status, to_status, reference, note)
    values (v_pay.id, v_order.id, 'pendente', 'pendente', v_ref, 'Referência actualizada pelo cliente');
  else
    insert into public.payments (order_id, method, amount, status, provider_ref, sender_phone, source)
    values (v_order.id, v_order.payment_method, v_order.total, 'pendente', v_ref, v_sender, 'cliente')
    returning * into v_pay;
    insert into public.payment_events (payment_id, order_id, from_status, to_status, reference, note)
    values (v_pay.id, v_order.id, null, 'pendente', v_ref, 'Nova referência indicada pelo cliente');
  end if;
  update public.orders set payment_status = 'pendente' where id = v_order.id;
  perform public.notify('pagamento_pendente', 'Pagamento por confirmar — ' || v_order.code,
    v_order.total || ' MT por ' || v_order.payment_method || ' · ref. ' || v_ref, v_order.id);
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- permissões das funções (fechar e abrir só o necessário)
revoke execute on function public.admin_reject_payment(uuid, text),
                           public.admin_register_payment(uuid, text, text, text),
                           public.submit_payment_reference(text, uuid, text, text)
  from public, anon, authenticated;
revoke execute on function public.create_order(jsonb), public.get_order_tracking(text, uuid),
                           public.admin_confirm_payment(uuid, text, text)
  from public;
grant execute on function public.create_order(jsonb), public.get_order_tracking(text, uuid),
                          public.submit_payment_reference(text, uuid, text, text)
  to anon, authenticated;
grant execute on function public.admin_confirm_payment(uuid, text, text),
                          public.admin_reject_payment(uuid, text),
                          public.admin_register_payment(uuid, text, text, text)
  to authenticated;
revoke execute on function public.admin_confirm_payment(uuid, text, text) from anon;

-- tempo real: o painel vê novos pagamentos por confirmar
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table public.payments; exception when duplicate_object then null; end;
  end if;
end $$;
