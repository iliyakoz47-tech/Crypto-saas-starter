-- 0003_nowpayments_payments.sql
-- Append-only ledger of processed NowPayments payment_ids — the AUTHORITATIVE
-- idempotency record for the crypto webhook (/api/webhooks/nowpayments).
--
-- Why a ledger and not just a column on users: a single overwritten column
-- cannot tell a stale retry of an OLDER, already-processed payment (whose id was
-- since overwritten by a newer payment) apart from a genuinely new payment — so a
-- delayed duplicate "finished" IPN could grant paid time twice. A row per payment
-- with a PRIMARY KEY on payment_id makes the dedupe exact and atomic: the insert
-- conflict IS the idempotency check.

create table if not exists public.nowpayments_payments (
  payment_id   text primary key,
  user_id      uuid not null references public.users (id) on delete cascade,
  processed_at timestamptz not null default now()
);

create index if not exists nowpayments_payments_user_idx
  on public.nowpayments_payments (user_id);

-- Service-role only. The webhook writes with the service-role key (bypasses RLS);
-- no client ever needs to read or write this table.
alter table public.nowpayments_payments enable row level security;
-- (Intentionally NO policies → anon & authenticated roles have zero access.)

-- If you are adding this to an existing install that already recorded payments on
-- users.nowpayments_payment_id, seed the ledger so the first retry of an
-- already-processed payment is recognized as a duplicate instead of re-granting:
insert into public.nowpayments_payments (payment_id, user_id)
select nowpayments_payment_id, id
from public.users
where nowpayments_payment_id is not null
on conflict (payment_id) do nothing;
