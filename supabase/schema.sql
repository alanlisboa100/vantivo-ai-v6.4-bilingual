-- ============================================================================
-- VANTIVO AI v6.1 BILINGUAL (PT-BR / EN-US) — PRODUCTION SCHEMA
-- Paste everything into Supabase SQL Editor and click RUN.
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1) USER PROFILES
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  display_name text not null default 'Vantivo Creator',
  handle text unique not null,
  bio text default '',
  avatar_url text default '',
  points integer not null default 30 check (points >= 0),
  plan_tier text not null default 'free' check (plan_tier in ('free','start','pulse','neon','eclipse','sovereign')),
  is_admin boolean not null default false,
  theme_pref text not null default 'cyber' check (theme_pref in ('cyber','light')),
  lang_pref text not null default 'en' check (lang_pref in ('pt','en')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Trigger: auto-create profile on signup (Google or Email)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  base_handle text;
  final_handle text;
begin
  base_handle := lower(regexp_replace(
    coalesce(new.raw_user_meta_data->>'preferred_username', split_part(new.email, '@', 1), 'user'),
    '[^a-z0-9_]', '', 'g'
  ));
  if length(base_handle) < 3 then
    base_handle := 'vantivo';
  end if;
  final_handle := '@' || left(base_handle, 16) || '_' || substr(md5(new.id::text), 1, 4);

  insert into public.profiles (id, email, display_name, handle, avatar_url, points)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(new.email, '@', 1), 'Creator'),
    final_handle,
    coalesce(new.raw_user_meta_data->>'avatar_url', ''),
    30
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 2) MIZUKI PACKAGES (20% PROFIT MARGIN • BRL + USD • PIX + GOOGLE PLAY)
create table if not exists public.point_packages (
  id text primary key,
  play_sku text unique not null,
  name text not null,
  badge_tier text not null default 'free',
  price_brl numeric(10,2) not null,
  price_usd numeric(10,2) not null default 2.00,
  play_price_brl numeric(10,2) not null default 11.90,
  play_price_usd numeric(10,2) not null default 2.49,
  points integer not null,
  profit_margin_pct numeric(5,2) not null default 30.00,
  highlight boolean not null default false,
  active boolean not null default true
);

insert into public.point_packages (id, play_sku, name, badge_tier, price_brl, price_usd, points, profit_margin_pct, highlight)
values
  ('mizuki_start',     'mizuki_start_1000',     'Mizuki Start',     'start',     10.00,   2.00,   1000, 30.00, false),
  ('mizuki_pulse',     'mizuki_pulse_2600',     'Mizuki Pulse',     'pulse',     25.00,   5.00,   2600, 30.00, false),
  ('mizuki_neon',      'mizuki_neon_5400',      'Mizuki Neon',      'neon',      50.00,  10.00,   5400, 30.00, true),
  ('mizuki_eclipse',   'mizuki_eclipse_11200',  'Mizuki Eclipse',   'eclipse',  100.00,  30.00,  11200, 30.00, false),
  ('mizuki_sovereign', 'mizuki_sovereign_29000','Mizuki Sovereign', 'sovereign',250.00,  50.00,  29000, 30.00, false)
on conflict (id) do update set
  play_sku = excluded.play_sku,
  name = excluded.name,
  badge_tier = excluded.badge_tier,
  price_brl = excluded.price_brl,
  price_usd = excluded.price_usd,
  play_price_brl = excluded.play_price_brl,
  play_price_usd = excluded.play_price_usd,
  points = excluded.points,
  highlight = excluded.highlight;

-- 3) POINT ORDERS (PIX + GOOGLE PLAY)
create table if not exists public.point_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  package_id text not null references public.point_packages(id),
  payment_method text not null default 'pix' check (payment_method in ('pix', 'google_play')),
  currency text not null default 'BRL' check (currency in ('BRL', 'USD')),
  amount_brl numeric(10,2) not null,
  points integer not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  pix_reference text,
  play_purchase_token text unique,
  play_order_id text,
  created_at timestamptz not null default now(),
  approved_at timestamptz
);

-- 4) USAGE LOGS
create table if not exists public.usage_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  action_type text not null,
  points_spent integer not null check (points_spent > 0),
  metadata jsonb default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- 5) CHATS & 1K/2K GALLERY
create table if not exists public.vantivo_chats (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null default 'New Chat',
  messages jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.vantivo_gallery (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  engine text not null,
  mode text not null,
  resolution text not null,
  ratio text not null default '1:1',
  prompt text not null,
  image_url text not null,
  before_url text,
  created_at timestamptz not null default now()
);

-- 6) MINI SOCIAL NETWORK
create table if not exists public.social_posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  caption text not null default '',
  image_url text,
  before_url text,
  prompt_used text,
  engine_tag text,
  tags text[] default '{}',
  likes_count integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.social_likes (
  user_id uuid not null references public.profiles(id) on delete cascade,
  post_id uuid not null references public.social_posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);

create table if not exists public.social_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.social_posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  content text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.social_follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  following_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);

create table if not exists public.social_messages (
  id uuid primary key default gen_random_uuid(),
  room_id text not null default 'global',
  sender_id uuid not null references public.profiles(id) on delete cascade,
  content text not null default '',
  image_url text,
  created_at timestamptz not null default now()
);

-- 7) SECURE RPC FUNCTIONS
create or replace function public.spend_points(
  p_user_id uuid,
  p_amount integer,
  p_action text,
  p_meta jsonb default '{}'::jsonb
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  new_balance integer;
begin
  update public.profiles
     set points = points - p_amount,
         updated_at = now()
   where id = p_user_id
     and points >= p_amount
  returning points into new_balance;

  if new_balance is null then
    raise exception 'INSUFFICIENT_POINTS';
  end if;

  insert into public.usage_logs (user_id, action_type, points_spent, metadata)
  values (p_user_id, p_action, p_amount, p_meta);

  return new_balance;
end;
$$;

create or replace function public.approve_point_order(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  ord record;
  pkg record;
  new_balance integer;
begin
  select * into ord from public.point_orders where id = p_order_id and status = 'pending' for update;
  if not found then
    raise exception 'ORDER_NOT_FOUND_OR_APPROVED';
  end if;

  select * into pkg from public.point_packages where id = ord.package_id;

  update public.point_orders
     set status = 'approved', approved_at = now()
   where id = p_order_id;

  update public.profiles
     set points = points + ord.points,
         plan_tier = coalesce(pkg.badge_tier, plan_tier),
         updated_at = now()
   where id = ord.user_id
  returning points into new_balance;

  return jsonb_build_object('ok', true, 'new_balance', new_balance, 'user_id', ord.user_id);
end;
$$;

create or replace function public.credit_play_purchase(
  p_user_id uuid,
  p_play_sku text,
  p_purchase_token text,
  p_order_id text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  pkg record;
  existing_id uuid;
  new_balance integer;
begin
  select id into existing_id from public.point_orders where play_purchase_token = p_purchase_token;
  if existing_id is not null then
    select points into new_balance from public.profiles where id = p_user_id;
    return jsonb_build_object('ok', true, 'already_processed', true, 'new_balance', new_balance);
  end if;

  select * into pkg from public.point_packages where play_sku = p_play_sku and active = true;
  if not found then
    raise exception 'INVALID_SKU';
  end if;

  insert into public.point_orders (user_id, package_id, payment_method, currency, amount_brl, points, status, play_purchase_token, play_order_id, approved_at)
  values (p_user_id, pkg.id, 'google_play', 'USD', pkg.price_brl, pkg.points, 'approved', p_purchase_token, p_order_id, now());

  update public.profiles
     set points = points + pkg.points,
         plan_tier = pkg.badge_tier,
         updated_at = now()
   where id = p_user_id
  returning points into new_balance;

  return jsonb_build_object('ok', true, 'credited', pkg.points, 'new_balance', new_balance, 'plan_tier', pkg.badge_tier);
end;
$$;

-- Mandatory Google Play Store self-service account deletion
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if auth.uid() is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

-- 8) ROW LEVEL SECURITY (RLS)
alter table public.profiles enable row level security;
alter table public.point_packages enable row level security;
alter table public.point_orders enable row level security;
alter table public.usage_logs enable row level security;
alter table public.vantivo_chats enable row level security;
alter table public.vantivo_gallery enable row level security;
alter table public.social_posts enable row level security;
alter table public.social_likes enable row level security;
alter table public.social_comments enable row level security;
alter table public.social_follows enable row level security;
alter table public.social_messages enable row level security;

drop policy if exists "profiles_read_all" on public.profiles;
create policy "profiles_read_all" on public.profiles for select using (true);
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles for update using (auth.uid() = id);

drop policy if exists "packages_read_all" on public.point_packages;
create policy "packages_read_all" on public.point_packages for select using (active = true);

drop policy if exists "orders_read_own" on public.point_orders;
create policy "orders_read_own" on public.point_orders for select using (auth.uid() = user_id);
drop policy if exists "orders_insert_own" on public.point_orders;
create policy "orders_insert_own" on public.point_orders for insert with check (auth.uid() = user_id and status = 'pending' and payment_method = 'pix');

drop policy if exists "usage_own" on public.usage_logs;
create policy "usage_own" on public.usage_logs for select using (auth.uid() = user_id);
drop policy if exists "chats_own" on public.vantivo_chats;
create policy "chats_own" on public.vantivo_chats for all using (auth.uid() = user_id);
drop policy if exists "gallery_own" on public.vantivo_gallery;
create policy "gallery_own" on public.vantivo_gallery for all using (auth.uid() = user_id);

drop policy if exists "posts_read_all" on public.social_posts;
create policy "posts_read_all" on public.social_posts for select using (true);
drop policy if exists "posts_write_own" on public.social_posts;
create policy "posts_write_own" on public.social_posts for all using (auth.uid() = user_id);

drop policy if exists "likes_read_all" on public.social_likes;
create policy "likes_read_all" on public.social_likes for select using (true);
drop policy if exists "likes_write_own" on public.social_likes;
create policy "likes_write_own" on public.social_likes for all using (auth.uid() = user_id);

drop policy if exists "comments_read_all" on public.social_comments;
create policy "comments_read_all" on public.social_comments for select using (true);
drop policy if exists "comments_write_own" on public.social_comments;
create policy "comments_write_own" on public.social_comments for all using (auth.uid() = user_id);

drop policy if exists "follows_read_all" on public.social_follows;
create policy "follows_read_all" on public.social_follows for select using (true);
drop policy if exists "follows_write_own" on public.social_follows;
create policy "follows_write_own" on public.social_follows for all using (auth.uid() = follower_id);

drop policy if exists "messages_read_all" on public.social_messages;
create policy "messages_read_all" on public.social_messages for select using (true);
drop policy if exists "messages_insert_own" on public.social_messages;
create policy "messages_insert_own" on public.social_messages for insert with check (auth.uid() = sender_id);

-- 9) SUPABASE STORAGE BUCKETS
insert into storage.buckets (id, name, public) values ('avatars', 'avatars', true) on conflict (id) do nothing;
insert into storage.buckets (id, name, public) values ('creations', 'creations', true) on conflict (id) do nothing;

drop policy if exists "storage_public_read" on storage.objects;
create policy "storage_public_read" on storage.objects for select using (bucket_id in ('avatars', 'creations'));
drop policy if exists "storage_auth_upload" on storage.objects;
create policy "storage_auth_upload" on storage.objects for insert with check (
  bucket_id in ('avatars', 'creations') and auth.role() = 'authenticated'
);
