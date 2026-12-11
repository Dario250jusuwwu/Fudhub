-- FUD HUB — módulo de Anúncios (banners e ecrã da loja)

create table if not exists public.ads (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  subtitle text,
  media_type text not null default 'image' check (media_type in ('image','video')),
  media_url text not null,
  poster_url text,
  link_type text not null default 'none' check (link_type in ('none','product','promotion','url')),
  product_id uuid references public.products(id) on delete set null,
  promotion_id uuid references public.promotions(id) on delete set null,
  link_url text,
  sort_order int not null default 0,
  duration_seconds int not null default 8 check (duration_seconds between 3 and 120),
  starts_at timestamptz,
  ends_at timestamptz,
  active boolean not null default true,
  is_test boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ads_dates_check check (starts_at is null or ends_at is null or ends_at > starts_at),
  constraint ads_link_url_check check (link_url is null or link_url ~* '^(https://|/)')
);
create index if not exists ads_order_idx on public.ads (sort_order, created_at);

drop trigger if exists trg_touch_ads on public.ads;
create trigger trg_touch_ads before update on public.ads for each row execute function public.touch_updated_at();
drop trigger if exists trg_audit_ads on public.ads;
create trigger trg_audit_ads after insert or update or delete on public.ads for each row execute function public.audit_row();

alter table public.ads enable row level security;
revoke all on public.ads from anon, authenticated;
grant select on public.ads to anon, authenticated;
grant insert, update, delete on public.ads to authenticated;

drop policy if exists admin_all on public.ads;
create policy admin_all on public.ads for all to authenticated using (public.is_admin()) with check (public.is_admin());
-- público: só anúncios activos dentro das datas
drop policy if exists public_read_active on public.ads;
create policy public_read_active on public.ads for select to anon, authenticated
  using (active and not is_test
         and (starts_at is null or starts_at <= now())
         and (ends_at is null or ends_at > now()));

insert into storage.buckets (id, name, public) values ('ads', 'ads', true) on conflict (id) do nothing;
