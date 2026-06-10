/**
 * Single source of truth for pricing tiers + what each unlocks.
 *
 * Client-safe: pure constants + helpers, NO server imports, so it can be used
 * in client components for display. Real per-user tier resolution lives in
 * `@/lib/plan` (server) and `@/hooks/useUserPlan` (client), both of which read
 * the authenticated user's row and then index LIMITS[tier] from here.
 *
 * Plan changes are written by your payment provider webhook (service role) into
 * public.users.plan. See the pro addon for a Lemon Squeezy webhook example, or
 * wire up your own.
 */

export type Tier = "free" | "pro" | "lifetime";

export interface TierLimits {
  /** How many days of history are visible. null = unlimited. */
  historyDays: number | null;
  /** Max primary records a user can create/track. null = unlimited. */
  maxItems: number | null;
  /** Max connected wallets/accounts. */
  maxWallets: number;
  /** Feature flags — add/remove to match your product. */
  advancedAnalytics: boolean;
  csvExport: boolean;
  realtimeAlerts: boolean;
  apiAccess: boolean;
}

// pro and lifetime share the same capabilities — lifetime just never expires.
// TODO: tune for your app — these are generic example capabilities.
const PRO_LIMITS: TierLimits = {
  historyDays: null,
  maxItems: null,
  maxWallets: 25,
  advancedAnalytics: true,
  csvExport: true,
  realtimeAlerts: true,
  apiAccess: true,
};

// TODO: tune for your app — these are generic example limits.
export const LIMITS: Record<Tier, TierLimits> = {
  free: {
    historyDays: 30,
    maxItems: 30,
    maxWallets: 1,
    advancedAnalytics: false,
    csvExport: false,
    realtimeAlerts: false,
    apiAccess: false,
  },
  pro: PRO_LIMITS,
  lifetime: PRO_LIMITS,
};

/**
 * PRICING MATRIX. Two payment rails are common for a crypto SaaS:
 *  - CARD (e.g. Lemon Squeezy, merchant of record): true auto-renewing monthly
 *    sub. See the pro addon for an integration example.
 *  - CRYPTO (e.g. NowPayments): crypto can't do true recurring, so sell
 *    time-limited passes (30-day / annual) + lifetime.
 *
 * Display constants only. Card amounts live in your payment provider's variants;
 * crypto amounts live in your crypto plan config — keep them in sync with these.
 *
 * TODO: tune for your app — these are example prices.
 */
export const PRICING = {
  proMonthlyUsd: 19, // card auto-renew
  proPass30Usd: 19, // crypto 30-day pass
  proAnnualUsd: 190, // crypto 1-year pass (~17% off monthly)
  lifetimeUsd: 199, // crypto (or card)
  earlyCoupon: { code: "EARLY50", percentOff: 50, label: "early users get 50% off forever" },
} as const;

/**
 * NOTE: real tier resolution lives in `@/lib/plan` (getUserPlan), which reads
 * the authenticated user's row from Supabase. This module stays the pure,
 * client-safe source of truth for LIMITS + PRICING constants (no server deps),
 * so it can be imported into client components for display.
 */
export function limitsFor(tier: Tier): TierLimits {
  return LIMITS[tier] ?? LIMITS.free;
}
