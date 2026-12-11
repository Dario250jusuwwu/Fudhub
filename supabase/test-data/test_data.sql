-- FUD HUB — DADOS DE TESTE (NÃO correr em produção)
-- Tudo aqui tem is_test = true ou nomes "TESTE"; os relatórios ignoram is_test por defeito.
-- Remover com: supabase/test-data/clear_test_data.sql

insert into public.ingredients (name, unit, unit_cost, min_stock, is_test) values
  ('TESTE Pão', 'un', 8, 10, true), ('TESTE Carne', 'un', 25, 10, true), ('TESTE Batata', 'kg', 40, 2, true)
on conflict do nothing;

insert into public.products (slug, name, category_id, price, is_test, active, available)
select 'teste-hamburguer', 'TESTE Hambúrguer', (select id from public.categories where slug = 'hamburgueres'), 100, true, true, true
where not exists (select 1 from public.products where slug = 'teste-hamburguer');

insert into public.recipes (product_id)
select id from public.products where slug = 'teste-hamburguer' on conflict (product_id) do nothing;

insert into public.recipe_items (recipe_id, ingredient_id, quantity)
select r.id, i.id, q.qty
from public.recipes r join public.products p on p.id = r.product_id and p.slug = 'teste-hamburguer'
join (values ('TESTE Pão', 1.0), ('TESTE Carne', 1.0)) q(name, qty) on true
join public.ingredients i on i.name = q.name and i.is_test
on conflict (recipe_id, ingredient_id) do nothing;

update public.inventory set quantity = 100
 where ingredient_id in (select id from public.ingredients where is_test);

insert into public.delivery_zones (name, fee, eta_minutes, active)
select 'TESTE Zona', 50, 30, false
where not exists (select 1 from public.delivery_zones where name = 'TESTE Zona');
