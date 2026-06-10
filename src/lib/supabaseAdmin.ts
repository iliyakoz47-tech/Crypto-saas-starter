import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Service-role Supabase client (RLS BYPASSED). Server-only.
 *
 * This is the ONLY client allowed to write the `plan` / `plan_expires_at`
 * fields — the `users` table has no client insert/update RLS policy, so a user
 * can never self-upgrade. Payment webhooks (NOWPayments, Lemon Squeezy) and the
 * expiration cron use this to grant/revoke plans.
 *
 * NEVER import this into a client component or expose the key to the browser:
 * SUPABASE_SERVICE_ROLE_KEY bypasses Row Level Security entirely.
 *
 * Lazily constructed (and cached) so importing this module doesn't throw at
 * build time when the env vars aren't present — it only requires them when a
 * server route actually calls getSupabaseAdmin().
 */
let cached: SupabaseClient | null = null;

function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not set`);
  return v;
}

export function getSupabaseAdmin(): SupabaseClient {
  if (cached) return cached;

  cached = createClient(
    env("NEXT_PUBLIC_SUPABASE_URL"),
    env("SUPABASE_SERVICE_ROLE_KEY"),
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    },
  );

  return cached;
}
