"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { LIMITS, type Tier, type TierLimits } from "@/lib/entitlements";

export interface UserPlanState {
  loading: boolean;
  signedIn: boolean;
  email: string | null;
  /** The user's tier. "free" when signed out or without a paid plan. */
  tier: Tier;
  /** Capability limits for the current tier (from entitlements.LIMITS). */
  limits: TierLimits;
  /**
   * Whether the user has a paid entitlement (tier === "pro" | "lifetime").
   * Derived from the authoritative server plan; UI-only — real gating is
   * server-side (see @/lib/requirePro).
   */
  isPro: boolean;
  /**
   * Whole days left on a time-limited pass, or null for lifetime / no expiry.
   */
  daysLeft: number | null;
}

const INITIAL: UserPlanState = {
  loading: true,
  signedIn: false,
  email: null,
  tier: "free",
  limits: LIMITS.free,
  isPro: false,
  daysLeft: null,
};

/**
 * Client hook: the signed-in user's session + plan, for UI. Reads the session
 * from Supabase Auth, then fetches the AUTHORITATIVE tier/limits/expiry from
 * GET /api/account/plan (server source of truth — see @/lib/plan). Re-checks on
 * auth state changes (sign in/out, token refresh).
 *
 * For gating that must not be bypassable, ALSO enforce on the server — this hook
 * is for UI, not security.
 */
export function useUserPlan(): UserPlanState {
  const [state, setState] = useState<UserPlanState>(INITIAL);

  useEffect(() => {
    const supabase = createClient();
    let active = true;

    async function load() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        if (active) setState({ ...INITIAL, loading: false });
        return;
      }

      // Authoritative plan from the server (non-spoofable). Falls back to free
      // if the request fails so the UI still renders.
      let tier: Tier = "free";
      let limits: TierLimits = LIMITS.free;
      let daysLeft: number | null = null;
      try {
        const res = await fetch("/api/account/plan", { cache: "no-store" });
        if (res.ok) {
          const data = (await res.json()) as {
            tier?: Tier;
            limits?: TierLimits;
            expiresAt?: string | null;
          };
          tier = data.tier ?? "free";
          limits = data.limits ?? LIMITS[tier] ?? LIMITS.free;
          if (data.expiresAt) {
            const ms = new Date(data.expiresAt).getTime() - Date.now();
            daysLeft = ms > 0 ? Math.ceil(ms / (24 * 60 * 60 * 1000)) : 0;
          }
        }
      } catch {
        // Network error — keep the free defaults above.
      }

      if (active) {
        setState({
          loading: false,
          signedIn: true,
          email: user.email ?? null,
          tier,
          limits,
          isPro: tier === "pro" || tier === "lifetime",
          daysLeft,
        });
      }
    }

    load();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(() => load());

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  return state;
}
