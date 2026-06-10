# Supabase migrations

SQL migrations for the crypto SaaS starter. They set up the `users` table that
links Supabase Auth to a billing plan, with Row Level Security (RLS) wired so a
client can read its own row but can **never** write the `plan` field. All plan
changes go through your payment webhook using the service-role key, which
bypasses RLS — so a user can't self-upgrade to `pro`.

## Files

- `migrations/0001_users.sql` — `users` table, the `user_plan` enum, RLS policy,
  the auto-provision-on-signup trigger, and an `updated_at` touch trigger.

## How to run

You only need a Supabase project. Pick **one** of the two ways below.

### Option A — SQL editor (simplest, no tooling)

1. Open your project at <https://supabase.com/dashboard>.
2. Go to **SQL Editor → New query**.
3. Open `migrations/0001_users.sql`, copy the whole file, paste it in, click **Run**.
4. Run each later migration file (`0002_*.sql`, …) the same way, **in number order**.

Each file is idempotent where possible (`create table if not exists`,
`drop policy if exists`, etc.), so re-running is generally safe.

### Option B — Supabase CLI

```bash
# install once: https://supabase.com/docs/guides/cli
supabase link --project-ref <your-project-ref>
supabase db push
```

`db push` applies every file in `migrations/` in filename order against the
linked project.

## Verifying RLS

After running `0001_users.sql`:

- A signed-in client querying `select * from users` sees **only their own row**.
- A client trying `update users set plan = 'pro'` is **blocked** — there is no
  insert/update/delete policy for the anon/auth key.
- Only code using the `SUPABASE_SERVICE_ROLE_KEY` (your webhook / server routes)
  can write plan fields, because the service role bypasses RLS.

> Keep `SUPABASE_SERVICE_ROLE_KEY` server-side only. Never ship it to the browser.

## Env vars

These migrations need no env vars to run. The app that reads/writes these tables
uses:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (server only — bypasses RLS to write plan fields)
