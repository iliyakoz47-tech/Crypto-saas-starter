-- Users + billing plan
-- Run ONCE in the Supabase SQL editor (Dashboard → SQL → New query → paste → Run).
--
-- Links Supabase Auth (auth.users) to a billing plan. Your payment webhook,
-- running with the service-role key, writes plan changes here; the app reads the
-- plan to gate features. Clients can read their own row but can NEVER write the
-- plan field, so self-upgrade is impossible.

create type public.user_plan as enum ('free', 'pro', 'lifetime');

create table if not exists public.users (
  id                    uuid primary key references auth.users (id) on delete cascade,
  email                 text,
  plan                  public.user_plan not null default 'free',
  -- Billing-provider linkage (null until they pay).
  lemon_customer_id     text,
  lemon_subscription_id text,
  -- When a subscription is cancelled, it stays Pro until this date, then expires.
  plan_expires_at       timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

create index if not exists users_lemon_sub_idx on public.users (lemon_subscription_id);
create index if not exists users_lemon_cust_idx on public.users (lemon_customer_id);

-- RLS: a user may read ONLY their own row. NOBODY can write via the anon/auth
-- key — all plan mutations go through the service-role webhook (RLS bypassed),
-- so a user can never set their own plan to 'pro'.
alter table public.users enable row level security;

drop policy if exists "users read own row" on public.users;
create policy "users read own row"
  on public.users for select
  using (auth.uid() = id);

-- (Intentionally NO insert/update/delete policy → blocked for anon & authed
--  clients. Only the service role, which bypasses RLS, can write.)

-- Auto-provision a free `users` row whenever someone signs up via Supabase Auth.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.users (id, email, plan)
  values (new.id, new.email, 'free')
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Keep updated_at fresh on any plan change.
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists users_touch_updated on public.users;
create trigger users_touch_updated
  before update on public.users
  for each row execute function public.touch_updated_at();
