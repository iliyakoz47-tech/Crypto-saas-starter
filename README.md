# Crypto SaaS Starter

A real, working starter kit for a crypto-friendly SaaS app built on **Next.js 16 (App Router) + Supabase**. It's the actual infrastructure behind [degenjournal.xyz](https://degenjournal.xyz), extracted and genericised so you can drop your own product on top.

This repo is the honest, no-fluff foundation: passwordless auth, a plan-gated app, crypto checkout, and read-only on-chain wallet readers. It does **not** pretend to be a finished product — it's the plumbing you'd otherwise spend a few weeks wiring up yourself.

## What it is

- **Framework:** Next.js 16 (App Router), React 19, TypeScript
- **Auth + DB:** Supabase (Postgres + Auth) via `@supabase/ssr`
- **Styling:** Tailwind CSS v4
- **Payments:** NowPayments hosted crypto invoices (USDC / SOL / ETH / BTC)
- **On-chain reads:** Helius (Solana) + Hyperliquid public `info` endpoint
- **License:** MIT

Path alias `@/*` maps to `./src/*`. App Router lives in `src/app`, shared libs in `src/lib`, components in `src/components`.

## Features (the real list — nothing more)

Everything below is implemented in this repo. No vapourware.

- **Supabase magic-link auth.** Passwordless email sign-in (`signInWithOtp`) with a server-side OAuth/magic-link callback at `src/app/auth/callback/route.ts` that exchanges the code for a session and guards against open redirects. Login page scaffold at `src/app/login/page.tsx`, plus an `AuthButton` component.
- **Plan-gated routes & features.** Three tiers (`free`, `pro`, `lifetime`) defined once in `src/lib/entitlements.ts` (limits + pricing constants). Server-side plan resolution in `src/lib/plan.ts` (`getUserPlan`, `hasPro`). Edge middleware (`src/middleware.ts` + `src/lib/supabase/middleware.ts`) refreshes the session on every request and redirects signed-out users away from protected route prefixes. A `requirePro()` guard (`src/lib/requirePro.ts`) returns `401`/`402` for route handlers, and a `ProGate` component + `useUserPlan` hook handle UI hints.
- **Plan API.** `GET /api/account/plan` returns the authenticated user's authoritative (non-spoofable) tier, limits, and expiry.
- **NowPayments crypto checkout.** `POST /api/checkout/[plan]` creates a hosted NowPayments invoice for the signed-in user and returns the checkout URL. The provider library (`src/lib/payments/nowpayments.ts`) handles invoice creation, status polling, a self-describing `order_id` scheme, and — importantly — **HMAC-SHA512 IPN webhook signature verification** with the exact recursive key-sorting NowPayments requires.
- **Helius Solana wallet reader (read-only).** `POST /api/wallet/solana` takes a public Solana address and returns normalized recent swap activity via the Helius Enhanced Transactions API. Library: `src/lib/helius.ts`. No private keys, public reads only.
- **Hyperliquid wallet reader (read-only).** `POST /api/wallet/hyperliquid` takes a `0x…` address and returns recent perp fills via the Hyperliquid public `info` endpoint. Library: `src/lib/hyperliquid/client.ts`. Read-only — no order placement, no keys.
- **Users + RLS migration.** `supabase/migrations/0001_users.sql` creates the `users` table linking Supabase Auth to a billing plan, with Row Level Security so a client can read **only its own row** and can **never** write the `plan` field. All plan changes go through a service-role webhook. Includes an auto-provision-on-signup trigger and an `updated_at` touch trigger.
- **Pricing / signup / dashboard scaffolds.** Starting points for the pages you'll customize. They render the tier matrix from `entitlements.ts` and wire up checkout + auth — they are scaffolds to build on, not a polished product UI.

> Wherever DegenJournal's product-specific logic lived (trade journaling, scoring, token lists), the source has a `// TODO: your app logic here` marker. The infra around it is fully wired; the product is yours to write.

## Prerequisites

- **Node.js 20+** and npm (or pnpm/yarn).
- **A Supabase project** — free tier is fine. Sign up at <https://supabase.com>. You'll need the project URL, the anon key, and the service-role key.
- **A Helius account** *(optional — only for the Solana wallet reader)*. Free API key at <https://www.helius.dev>.
- **A NowPayments account** *(optional — only for crypto checkout)*. Get an API key + IPN secret at <https://nowpayments.io>.
- **Hyperliquid** needs no account or key — the public `info` endpoint is open. (Optionally override the base URL for testnet.)

You can run the app with just Supabase configured; the Helius/NowPayments features simply error until you add their keys.

## Local setup

```bash
# 1. Install dependencies
npm install

# 2. Create your env file from the template
cp .env.example .env.local

# 3. Fill in .env.local (at minimum the three Supabase vars — see the table below)

# 4. Run the database migration (see "Running the SQL migrations" below)

# 5. Start the dev server
npm run dev
```

The app runs at <http://localhost:3000>. Set `NEXT_PUBLIC_APP_URL=http://localhost:3000` while developing so checkout redirect URLs resolve correctly.

### Configure Supabase Auth redirect

In your Supabase dashboard → **Authentication → URL Configuration**, add your callback to the allowed redirect URLs:

- Local: `http://localhost:3000/auth/callback`
- Production: `https://your-domain.com/auth/callback`

## Environment variables

Copy `.env.example` to `.env.local` and fill these in. Anything marked optional only gates the feature that uses it.

| Variable | Required | Where to get it |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | **Yes** | Supabase dashboard → Project Settings → API → **Project URL**. Safe to expose (it's public). |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | **Yes** | Supabase dashboard → Project Settings → API → **anon / public** key. Safe to expose; RLS protects your data. |
| `SUPABASE_SERVICE_ROLE_KEY` | **Yes** | Supabase dashboard → Project Settings → API → **service_role** key. **Server-only — bypasses RLS.** Never expose to the browser. Used by webhooks to write plan changes. |
| `NEXT_PUBLIC_APP_URL` | **Yes** | Your app's base URL (e.g. `http://localhost:3000` locally, `https://your-domain.com` in prod). Used to build absolute checkout redirect/callback URLs. |
| `HELIUS_API_KEY` | Optional | <https://www.helius.dev> → create a project → copy the API key. Needed only for `POST /api/wallet/solana`. |
| `NOWPAYMENTS_API_KEY` | Optional | <https://nowpayments.io> → Dashboard → Store Settings → **API key**. Needed only for crypto checkout. |
| `NOWPAYMENTS_IPN_SECRET` | Optional | NowPayments → Store Settings → **IPN secret key**. Used to verify webhook signatures. Keep server-only. |
| `NOWPAYMENTS_API_BASE` | Optional | Defaults to `https://api.nowpayments.io/v1`. Override to point at the NowPayments sandbox while testing. |
| `HYPERLIQUID_API_BASE` | Optional | Defaults to `https://api.hyperliquid.xyz`. Override (e.g. to the testnet base) if you need a different Hyperliquid network. |

## Running the SQL migrations

The migration is plain SQL in `supabase/migrations/`. Pick one of two ways (full details in `supabase/README.md`).

**Option A — Supabase SQL editor (no tooling):**

1. Open your project at <https://supabase.com/dashboard>.
2. Go to **SQL Editor → New query**.
3. Open `supabase/migrations/0001_users.sql`, copy the whole file, paste it, click **Run**.
4. Run any later `000N_*.sql` files the same way, in number order.

**Option B — Supabase CLI:**

```bash
supabase link --project-ref <your-project-ref>
supabase db push
```

After running, verify RLS: a signed-in client can `select` only its own row, and an attempt to `update users set plan = 'pro'` is blocked — only the service-role key can write the plan.

## Deploying to Vercel

1. Push this repo to GitHub/GitLab.
2. In [Vercel](https://vercel.com), **New Project → Import** the repo. It auto-detects Next.js — no build config needed (`npm run build`).
3. Add every variable from the table above under **Project → Settings → Environment Variables**. Set `NEXT_PUBLIC_APP_URL` to your production domain.
4. Deploy. Then add `https://your-domain.com/auth/callback` to your Supabase Auth redirect allow-list.
5. If you use NowPayments, point its IPN callback at `https://your-domain.com/api/webhooks/nowpayments` and confirm `NOWPAYMENTS_IPN_SECRET` matches.

The default middleware matcher already excludes `/api`, so payment webhooks are never redirected to login.

## License

MIT. See [`LICENSE`](./LICENSE). Use it, fork it, ship it commercially — just keep the copyright notice.

## Pro addon ($29)

This starter is the complete, honest foundation. There's an optional paid addon that layers card billing and automation on top — handy if you want auto-renewing subscriptions instead of (or alongside) crypto passes:

- **Lemon Squeezy** card checkout + webhook (merchant-of-record, true auto-renewing monthly subs)
- Subscription lifecycle handling (upgrade / cancel / expiry) writing to the same `users.plan` field
- Cron-driven plan-expiry reconciliation (`CRON_SECRET`-protected)
- Additional migrations and wiring for the above

Get it here → **[degenjournal.xyz/store/crypto-saas-starter](https://degenjournal.xyz/store/crypto-saas-starter)**

The Pro addon is entirely optional. Everything described in the *Features* section above works without it.
