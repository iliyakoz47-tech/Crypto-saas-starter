import { NextResponse } from "next/server";
import { getUserPlan } from "@/lib/plan";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Server source of truth for the current user's plan. Client code that needs an
 * authoritative (non-spoofable) answer calls this instead of trusting the
 * useUserPlan hook alone. Returns free for signed-out users.
 */
export async function GET() {
  const plan = await getUserPlan();
  return NextResponse.json({
    tier: plan.tier,
    isPro: plan.tier === "pro" || plan.tier === "lifetime",
    limits: plan.limits,
    expiresAt: plan.expiresAt,
  });
}
