import "server-only";
import { createClient, getAuthUser } from "@/lib/supabase/server";
import { LIMITS, type Tier, type TierLimits } from "@/lib/entitlements";

/**
 * Server-side source of truth for "what plan is the current user on".
 *
 * Reads the authenticated user's row from public.users (RLS lets a user read
 * their own row). Treats a cancelled-but-not-yet-expired subscription as still
 * Pro until plan_expires_at passes. Falls back to 'free' for anyone signed out
 * or without a row yet.
 */
export interface UserPlan {
  userId: string | null;
  email: string | null;
  tier: Tier;
  limits: TierLimits;
  expiresAt: string | null;
}

const FREE: UserPlan = {
  userId: null,
  email: null,
  tier: "free",
  limits: LIMITS.free,
  expiresAt: null,
};

export async function getUserPlan(): Promise<UserPlan> {
  const user = await getAuthUser();
  if (!user) return FREE;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("users")
    .select("plan, plan_expires_at, email")
    .eq("id", user.id)
    .single();

  if (error || !data) {
    // Row may not exist yet (trigger lag) — treat as free, still authed.
    return { ...FREE, userId: user.id, email: user.email ?? null };
  }

  let tier = (data.plan as Tier) ?? "free";

  // Defensive: if a subscription expiry has passed but the webhook hasn't
  // downgraded yet, treat them as free now. (Lifetime never expires.)
  if (
    tier === "pro" &&
    data.plan_expires_at &&
    new Date(data.plan_expires_at).getTime() < Date.now()
  ) {
    tier = "free";
  }

  return {
    userId: user.id,
    email: data.email ?? user.email ?? null,
    tier,
    limits: LIMITS[tier] ?? LIMITS.free,
    expiresAt: data.plan_expires_at ?? null,
  };
}

/** True if the user has Pro-level access (pro or lifetime). */
export async function hasPro(): Promise<boolean> {
  const { tier } = await getUserPlan();
  return tier === "pro" || tier === "lifetime";
}
