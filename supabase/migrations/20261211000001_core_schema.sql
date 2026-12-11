-- FUD HUB — esquema principal
-- Idempotente: pode correr num projecto Supabase que já tenha parte das tabelas
-- (ex.: categorias/produtos do menu já carregados). Usa IF NOT EXISTS e
-- ADD COLUMN IF NOT EXISTS para completar tabelas existentes sem apagar dados.

-- gen_random_uuid() é nativo no Postgres 13+ (Supabase usa 15+)

-- ---------------------------------------------------------------- utilitários
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------- administradores
create table if not exists public.admins (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  user_id uuid,
  role text not null default 'admin',
  created_at timestamptz not null default now()
);
alter table public.admins add column if not exists user_id uuid;
alter table public.admins add column if not exists role text not null default 'admin';
create unique index if not exists admins_email_key on public.admins (lower(email));
do $$ begin
  alter table public.admins add constraint admins_role_check check (role in ('owner','admin','staff'));
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------- utilizadores (perfil ligado ao auth.users)
create table if not exists public.profiles (
  id uuid primary key,
  full_name text,
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- clientes
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid,
  name text not null,
  phone text not null,
  email text,
  notes text,
  is_test boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists customers_phone_key on public.customers (phone, is_test);

create table if not exists public.addresses (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  label text,
  bairro text,
  address text not null,
  reference_point text,
  instructions text,
  authorized boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- catálogo
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);
alter table public.categories add column if not exists slug text;
alter table public.categories add column if not exists description text;
alter table public.categories add column if not exists sort_order int not null default 0;
alter table public.categories add column if not exists active boolean not null default true;
alter table public.categories add column if not exists updated_at timestamptz not null default now();
create unique index if not exists categories_slug_key on public.categories (slug);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);
alter table public.products add column if not exists category_id uuid references public.categories(id) on delete set null;
alter table public.products add column if not exists slug text;
alter table public.products add column if not exists description text;
alter table public.products add column if not exists ingredients_text text;
alter table public.products add column if not exists price numeric(12,2) not null default 0;
alter table public.products add column if not exists active boolean not null default true;
alter table public.products add column if not exists available boolean not null default true;
alter table public.products add column if not exists sort_order int not null default 0;
alter table public.products add column if not exists poster_url text;
alter table public.products add column if not exists video_mp4_url text;
alter table public.products add column if not exists video_webm_url text;
alter table public.products add column if not exists options jsonb not null default '[]'::jsonb;
alter table public.products add column if not exists is_test boolean not null default false;
alter table public.products add column if not exists updated_at timestamptz not null default now();
create unique index if not exists products_slug_key on public.products (slug);
do $$ begin
  alter table public.products add constraint products_price_nonneg check (price >= 0);
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------- fornecedores, ingredientes, inventário
create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  email text,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.ingredients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  unit text not null default 'un',
  unit_cost numeric(14,4) not null default 0 check (unit_cost >= 0),
  min_stock numeric(14,3) not null default 0 check (min_stock >= 0),
  supplier_id uuid references public.suppliers(id) on delete set null,
  last_entry_at timestamptz,
  active boolean not null default true,
  is_test boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists ingredients_name_key on public.ingredients (lower(name), is_test);

-- quantidade disponível de cada ingrediente (1 linha por ingrediente)
create table if not exists public.inventory (
  ingredient_id uuid primary key references public.ingredients(id) on delete cascade,
  quantity numeric(14,3) not null default 0,
  updated_at timestamptz not null default now()
);

-- fichas técnicas
create table if not exists public.recipes (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null unique references public.products(id) on delete cascade,
  notes text,
  updated_at timestamptz not null default now()
);

create table if not exists public.recipe_items (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.recipes(id) on delete cascade,
  ingredient_id uuid not null references public.ingredients(id) on delete restrict,
  quantity numeric(14,3) not null check (quantity > 0),
  unique (recipe_id, ingredient_id)
);

-- ---------------------------------------------------------------- entrega, configurações, promoções
create table if not exists public.delivery_zones (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  fee numeric(12,2) not null check (fee >= 0),
  eta_minutes int check (eta_minutes is null or eta_minutes > 0),
  active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.settings (
  key text primary key,
  value jsonb,
  is_public boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.promotions (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  kind text not null default 'percent',
  value numeric(12,2) not null default 0 check (value >= 0),
  code text,
  product_ids uuid[] not null default '{}',
  min_subtotal numeric(12,2) not null default 0,
  starts_at timestamptz,
  ends_at timestamptz,
  max_uses int,
  uses int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists promotions_code_key on public.promotions (upper(code)) where code is not null;
do $$ begin
  alter table public.promotions add constraint promotions_kind_check check (kind in ('percent','fixed','combo_price','offer'));
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------- encomendas
create sequence if not exists public.order_number_seq start 1001;

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default ('FH-' || nextval('public.order_number_seq')::text),
  tracking_token uuid not null default gen_random_uuid(),
  idempotency_key text not null unique,
  customer_id uuid references public.customers(id) on delete set null,
  channel text not null default 'app' check (channel in ('app','whatsapp','balcao')),
  fulfillment text not null check (fulfillment in ('entrega','levantamento')),
  status text not null default 'recebido'
    check (status in ('recebido','confirmado','em_preparacao','pronto','saiu_entrega','concluido','cancelado')),
  whatsapp_status text not null default 'nenhum'
    check (whatsapp_status in ('nenhum','iniciado','enviado','confirmado')),
  customer_name text not null,
  customer_phone text not null,
  zone_id uuid references public.delivery_zones(id) on delete set null,
  zone_name text,
  bairro text,
  address text,
  reference_point text,
  delivery_instructions text,
  pickup_time text,
  notes text,
  subtotal numeric(12,2) not null check (subtotal >= 0),
  discount numeric(12,2) not null default 0 check (discount >= 0),
  delivery_fee numeric(12,2) not null default 0 check (delivery_fee >= 0),
  total numeric(12,2) not null check (total >= 0),
  promotion_id uuid references public.promotions(id) on delete set null,
  promo_code text,
  payment_method text not null default 'dinheiro_entrega',
  payment_status text not null default 'pendente' check (payment_status in ('pendente','pago','falhado','reembolsado')),
  cogs numeric(14,4) not null default 0,
  stock_deducted_at timestamptz,
  stock_reverted_at timestamptz,
  confirmed_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  cancel_reason text,
  is_test boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists orders_created_idx on public.orders (created_at desc);
create index if not exists orders_status_idx on public.orders (status);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  category_name text,
  unit_price numeric(12,2) not null check (unit_price >= 0),
  quantity int not null check (quantity > 0 and quantity <= 50),
  line_total numeric(12,2) not null check (line_total >= 0),
  unit_cost numeric(14,4) not null default 0,
  options jsonb not null default '[]'::jsonb,
  notes text
);
create index if not exists order_items_order_idx on public.order_items (order_id);

create table if not exists public.order_status_history (
  id bigserial primary key,
  order_id uuid not null references public.orders(id) on delete cascade,
  from_status text,
  to_status text not null,
  changed_by uuid,
  note text,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- stock
create table if not exists public.stock_movements (
  id bigserial primary key,
  ingredient_id uuid not null references public.ingredients(id) on delete cascade,
  kind text not null check (kind in ('entrada','saida_venda','reversao_venda','desperdicio','perda','consumo_interno','ajuste')),
  quantity numeric(14,3) not null,            -- com sinal: + entra, - sai
  unit_cost numeric(14,4) not null default 0,
  order_id uuid references public.orders(id) on delete set null,
  supplier_id uuid references public.suppliers(id) on delete set null,
  notes text,
  created_by uuid,
  created_at timestamptz not null default now()
);
create index if not exists stock_movements_ingredient_idx on public.stock_movements (ingredient_id, created_at desc);
create index if not exists stock_movements_order_idx on public.stock_movements (order_id);

-- ---------------------------------------------------------------- financeiro
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  method text not null check (method in ('dinheiro_entrega','dinheiro_levantamento','mpesa','emola','outro')),
  amount numeric(12,2) not null check (amount >= 0),
  status text not null default 'pendente' check (status in ('pendente','confirmado','falhado','reembolsado')),
  provider_ref text,
  confirmed_by uuid,
  confirmed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists payments_order_idx on public.payments (order_id);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  description text not null,
  category text not null check (category in ('ingredientes','embalagens','transporte','energia','agua','internet','salarios','manutencao','publicidade','outras')),
  amount numeric(12,2) not null check (amount > 0),
  expense_date date not null default current_date,
  payment_method text not null default 'dinheiro',
  receipt_path text,
  notes text,
  is_test boolean not null default false,
  created_by uuid,
  created_at timestamptz not null default now()
);

create table if not exists public.financial_incomes (
  id uuid primary key default gen_random_uuid(),
  description text not null,
  amount numeric(12,2) not null check (amount > 0),
  income_date date not null default current_date,
  method text not null default 'dinheiro',
  notes text,
  is_test boolean not null default false,
  created_by uuid,
  created_at timestamptz not null default now()
);

create table if not exists public.cash_movements (
  id bigserial primary key,
  direction text not null check (direction in ('entrada','saida')),
  amount numeric(12,2) not null check (amount > 0),
  source text not null check (source in ('venda','receita','despesa','ajuste')),
  payment_id uuid unique references public.payments(id) on delete cascade,
  expense_id uuid unique references public.expenses(id) on delete cascade,
  income_id uuid unique references public.financial_incomes(id) on delete cascade,
  description text,
  movement_date date not null default current_date,
  is_test boolean not null default false,
  created_by uuid,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- notificações e auditoria
create table if not exists public.notifications (
  id bigserial primary key,
  kind text not null,
  title text not null,
  body text,
  order_id uuid references public.orders(id) on delete cascade,
  ingredient_id uuid references public.ingredients(id) on delete cascade,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_created_idx on public.notifications (created_at desc);

create table if not exists public.activity_log (
  id bigserial primary key,
  actor_id uuid,
  actor_email text,
  action text not null,
  entity text not null,
  entity_id text,
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz not null default now()
);
create index if not exists activity_log_created_idx on public.activity_log (created_at desc);

-- updated_at
do $$
declare t text;
begin
  foreach t in array array['profiles','customers','categories','products','ingredients','delivery_zones','promotions','orders'] loop
    execute format('drop trigger if exists trg_touch_%1$s on public.%1$s', t);
    execute format('create trigger trg_touch_%1$s before update on public.%1$s for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;
