-- Apaga todos os dados de teste (is_test = true / nomes TESTE)
delete from public.orders where is_test;
delete from public.customers where is_test;
delete from public.expenses where is_test;
delete from public.financial_incomes where is_test;
delete from public.cash_movements where is_test;
delete from public.ads where is_test;
delete from public.recipes where product_id in (select id from public.products where is_test);
delete from public.products where is_test;
delete from public.ingredients where is_test;
delete from public.delivery_zones where name like 'TESTE %';
