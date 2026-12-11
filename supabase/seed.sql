-- FUD HUB — dados REAIS iniciais (menu oficial, secção 4). Sem bebidas.
-- Idempotente: não substitui preços já editados no painel. Se o menu já existir
-- (ex.: carregado antes sem "slug"), liga as linhas existentes pelo nome.

-- administradores (acesso ao /admin)
insert into public.admins (email, role) values
  ('garenadario3@gmail.com', 'owner'),
  ('anamaulele4@gmail.com', 'owner')
on conflict (lower(email)) do nothing;

-- categorias
update public.categories set slug = 'batatas-fritas' where slug is null and lower(name) in ('batatas fritas','batata frita','batatas');
update public.categories set slug = 'hamburgueres'  where slug is null and lower(name) in ('hambúrgueres','hamburgueres','hambúrguer','hamburguer');
insert into public.categories (slug, name, description, sort_order, active)
select v.slug, v.name, v.description, v.sort_order, true
from (values
  ('hamburgueres',   'Hambúrgueres',   'Pão tostado, carne grelhada na hora.', 1),
  ('batatas-fritas', 'Batatas fritas', 'Batata cortada em palitos e frita até dourar, sozinha ou em combinação.', 2)
) as v(slug, name, description, sort_order)
where not exists (select 1 from public.categories c where c.slug = v.slug);

-- produtos (preços oficiais em MT)
with menu(slug, name, cat, price, sort_order, description, ingredients_text) as (values
  ('batata-frita',              'Batata frita',                    'batatas-fritas',  50.00, 1, 'Batata frita dourada e estaladiça.', 'Batata, óleo, sal'),
  ('batata-salada',             'Batata + salada',                 'batatas-fritas',  70.00, 2, 'Batata frita com salada fresca.', 'Batata frita, alface, tomate, cebola, pepino'),
  ('batata-ovo',                'Batata + ovo',                    'batatas-fritas',  70.00, 3, 'Batata frita com ovo estrelado.', 'Batata frita, ovo estrelado'),
  ('batata-rachel',             'Batata + Rachel',                 'batatas-fritas',  80.00, 4, 'Batata frita com Rachel grelhada.', 'Batata frita, Rachel grelhada'),
  ('batata-salada-ovo-rachel',  'Batata + salada, ovo e Rachel',   'batatas-fritas', 140.00, 5, 'O prato completo: batata, salada, ovo e Rachel.', 'Batata frita, salada (alface, tomate, cebola), ovo estrelado, Rachel grelhada'),
  ('hamburguer-simples',        'Hambúrguer simples',              'hamburgueres',    50.00, 1, 'O clássico: pão, carne grelhada e molho.', 'Pão com sésamo, carne de vaca grelhada, molho'),
  ('hamburguer-normal',         'Hambúrguer normal',               'hamburgueres',   100.00, 2, 'Carne grelhada, queijo, alface e tomate.', 'Pão com sésamo, carne grelhada, queijo, alface, tomate'),
  ('hamburguer-completo',       'Hambúrguer completo',             'hamburgueres',   150.00, 3, 'Tudo dentro: carne, queijo, ovo, salada e molho.', 'Pão com sésamo, carne grelhada, queijo, ovo, alface, tomate, cebola, molho'),
  ('hamburguer-duplo-big',      'Hambúrguer duplo big',            'hamburgueres',   260.00, 4, 'Duas carnes, queijo a dobrar, para muita fome.', 'Pão com sésamo, 2 carnes grelhadas, 2 fatias de queijo, alface, tomate, cebola, molho')
)
, linked as (
  update public.products p set slug = m.slug
    from menu m where p.slug is null and lower(p.name) = lower(m.name)
  returning p.id
)
insert into public.products (slug, name, category_id, price, sort_order, description, ingredients_text, poster_url, active, available)
select m.slug, m.name, c.id, m.price, m.sort_order, m.description, m.ingredients_text, '/products/' || m.slug || '.webp', true, true
from menu m join public.categories c on c.slug = m.cat
where not exists (select 1 from public.products p where p.slug = m.slug or lower(p.name) = lower(m.name));

-- imagem por defeito onde ainda não houver
update public.products set poster_url = '/products/' || slug || '.webp'
 where poster_url is null and slug in ('batata-frita','batata-salada','batata-ovo','batata-rachel','batata-salada-ovo-rachel',
   'hamburguer-simples','hamburguer-normal','hamburguer-completo','hamburguer-duplo-big');

-- ingredientes base sugeridos (sem quantidades nem custos: o administrador regista-os)
insert into public.ingredients (name, unit)
select v.name, v.unit from (values
  ('Pão de hambúrguer','un'), ('Carne de hambúrguer','un'), ('Batata','kg'), ('Ovos','un'),
  ('Alface','un'), ('Tomate','kg'), ('Cebola','kg'), ('Queijo (fatias)','un'), ('Rachel','un'),
  ('Molhos','l'), ('Óleo','l'), ('Embalagens','un')
) as v(name, unit)
where not exists (select 1 from public.ingredients i where lower(i.name) = lower(v.name) and not i.is_test);

-- configurações (vazias até o administrador definir; nada inventado)
insert into public.settings (key, value, is_public) values
  ('pickup_address',        null, true),
  ('pickup_instructions',   null, true),
  ('opening_hours',         null, true),
  ('contact_phone',         null, true),
  ('contact_address',       null, true),
  ('store_open',            'true'::jsonb, true),
  ('hero_video_mp4',        null, true),
  ('hero_video_webm',       null, true),
  ('payments_mpesa_enabled','false'::jsonb, true),
  ('payments_emola_enabled','false'::jsonb, true),
  ('opening_cash_balance',  null, false),
  ('opening_cash_date',     null, false)
on conflict (key) do nothing;
