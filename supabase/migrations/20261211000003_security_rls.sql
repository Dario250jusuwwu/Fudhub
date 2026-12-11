-- FUD HUB — permissões, RLS e armazenamento
-- Regra de ouro: o cliente nunca altera preços, custos ou stock. Encomendas só entram
-- pela função create_order (preço calculado no servidor). Tudo o resto é só para administradores.

-- ---------------------------------------------------------------- privilégios base
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

grant usage on schema public to anon, authenticated;
grant select on public.categories, public.products, public.delivery_zones, public.settings,
               public.promotions, public.product_availability to anon, authenticated;
-- utilizadores autenticados: RLS decide (só administradores passam nas políticas de escrita)
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
-- o histórico de actividades é só de leitura, mesmo para administradores
revoke insert, update, delete on public.activity_log from authenticated;

-- funções: fechar tudo e abrir só o necessário
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.price_order(jsonb), public.create_order(jsonb),
                          public.get_order_tracking(text, uuid), public.mark_whatsapp_sent(text, uuid),
                          public.is_admin(), public.current_email(), public.setting_text(text),
                          public.product_max_units(uuid)
  to anon, authenticated;
grant execute on function public.claim_admin(), public.admin_set_order_status(uuid, text, text),
                          public.admin_confirm_payment(uuid, text, text),
                          public.admin_stock_movement(uuid, text, numeric, numeric, uuid, text, boolean),
                          public.product_unit_cost(uuid), public.allowed_next_status(text, text)
  to authenticated;

-- ---------------------------------------------------------------- RLS em todas as tabelas
do $$
declare t text;
begin
  foreach t in array array['admins','profiles','customers','addresses','categories','products','suppliers',
    'ingredients','inventory','recipes','recipe_items','delivery_zones','settings','promotions','orders',
    'order_items','order_status_history','stock_movements','payments','expenses','financial_incomes',
    'cash_movements','notifications','activity_log'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists admin_all on public.%I', t);
    if t = 'activity_log' then
      execute format('create policy admin_all on public.%I for select to authenticated using (public.is_admin())', t);
    else
      execute format('create policy admin_all on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t);
    end if;
  end loop;
end $$;

-- tabelas que só mudam através de funções (stock, caixa, pagamentos, histórico): admin só lê
do $$
declare t text;
begin
  foreach t in array array['inventory','stock_movements','cash_movements','payments','order_status_history'] loop
    execute format('drop policy if exists admin_all on public.%I', t);
    execute format('drop policy if exists admin_read on public.%I', t);
    execute format('create policy admin_read on public.%I for select to authenticated using (public.is_admin())', t);
    execute format('revoke insert, update, delete on public.%I from authenticated', t);
  end loop;
end $$;

-- leitura pública do catálogo
drop policy if exists public_read on public.categories;
create policy public_read on public.categories for select to anon, authenticated using (active);
drop policy if exists public_read on public.products;
create policy public_read on public.products for select to anon, authenticated using (active and not is_test);
drop policy if exists public_read on public.delivery_zones;
create policy public_read on public.delivery_zones for select to anon, authenticated using (active);
drop policy if exists public_read on public.settings;
create policy public_read on public.settings for select to anon, authenticated using (is_public);
-- promoções com código ficam escondidas (validadas só pelo price_order)
drop policy if exists public_read on public.promotions;
create policy public_read on public.promotions for select to anon, authenticated
  using (active and code is null and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at >= now()));

-- o próprio utilizador
drop policy if exists own_profile on public.profiles;
create policy own_profile on public.profiles for all to authenticated using (id = auth.uid()) with check (id = auth.uid());
drop policy if exists own_customer on public.customers;
create policy own_customer on public.customers for select to authenticated using (user_id = auth.uid());
drop policy if exists own_orders on public.orders;
create policy own_orders on public.orders for select to authenticated
  using (customer_id in (select id from public.customers where user_id = auth.uid()));
drop policy if exists own_order_items on public.order_items;
create policy own_order_items on public.order_items for select to authenticated
  using (order_id in (select o.id from public.orders o join public.customers c on c.id = o.customer_id where c.user_id = auth.uid()));

-- ---------------------------------------------------------------- armazenamento (Supabase Storage)
insert into storage.buckets (id, name, public) values ('media', 'media', true) on conflict (id) do nothing;
insert into storage.buckets (id, name, public) values ('receipts', 'receipts', false) on conflict (id) do nothing;

drop policy if exists fh_media_admin_write on storage.objects;
create policy fh_media_admin_write on storage.objects for insert to authenticated
  with check (bucket_id in ('media','receipts','ads') and public.is_admin());
drop policy if exists fh_media_admin_update on storage.objects;
create policy fh_media_admin_update on storage.objects for update to authenticated
  using (bucket_id in ('media','receipts','ads') and public.is_admin());
drop policy if exists fh_media_admin_delete on storage.objects;
create policy fh_media_admin_delete on storage.objects for delete to authenticated
  using (bucket_id in ('media','receipts','ads') and public.is_admin());
drop policy if exists fh_receipts_admin_read on storage.objects;
create policy fh_receipts_admin_read on storage.objects for select to authenticated
  using (bucket_id in ('receipts','media','ads') and public.is_admin());
