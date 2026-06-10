import "server-only";
import { NextResponse } from "next/server";
import { getUserPlan } from "@/lib/plan";

/**
 * Server-side Pro gate for Route Handlers / Server Actions. This is the gate
 * that MATTERS — UI hints (useUserPlan) are cosmetic and bypassable; any feature
 * that costs money or exposes Pro-only data must call this on the server.
 *
 * Usage in a route handler:
 *   const gate = await requirePro();
 *   if (!gate.ok) return gate.response;   // 401 (signed out) or 402 (needs Pro)
 *   // ...proceed; gate.userId is the verified user
 */
export async function requirePro(): Promise<
  | { ok: true; userId: string; tier: "pro" | "lifetime" }
  | { ok: false; response: NextResponse }
> {
  const plan = await getUserPlan();

  if (!plan.userId) {
    return {
      ok: false,
      response: NextResponse.json({ error: "auth_required" }, { status: 401 }),
    };
  }
  if (plan.tier !== "pro" && plan.tier !== "lifetime") {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "pro_required", upgrade: "/pricing" },
        { status: 402 },
      ),
    };
  }
  return { ok: true, userId: plan.userId, tier: plan.tier };
}
