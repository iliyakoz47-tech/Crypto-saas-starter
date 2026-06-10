-- NOWPayments crypto checkout support
-- Run ONCE in the Supabase SQL editor (after the users table migration).
--
-- Adds idempotency tracking for crypto payments. plan_expires_at is assumed to
-- already exist on public.users and is reused for time-limited passes
-- (e.g. 30-day / annual). Add it in your users migration if it isn't there yet:
--   alter table public.users add column if not exists plan text default 'free';
--   alter table public.users add column if not exists plan_expires_at timestamptz;

alter table public.users
  add column if not exists nowpayments_payment_id text;

-- UNIQUE (partial, ignoring NULLs) is the ATOMIC idempotency backstop: even if
-- two retried webhooks for the same payment race past the read-check, the second
-- UPDATE that tries to set an already-used payment_id will violate this and fail,
-- so a single payment can never grant/extend access twice.
create unique index if not exists users_nowpayments_payment_uniq
  on public.users (nowpayments_payment_id)
  where nowpayments_payment_id is not null;

-- Helper a daily expiration cron can use (and handy for manual checks):
-- everyone whose time-limited pass has lapsed.
create or replace view public.expired_passes as
  select id, email, plan, plan_expires_at
  from public.users
  where plan not in ('free', 'lifetime')
    and plan_expires_at is not null
    and plan_expires_at < now();
