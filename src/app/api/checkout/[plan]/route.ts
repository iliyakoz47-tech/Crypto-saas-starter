import { NextResponse } from "next/server";
import { getAuthUser } from "@/lib/supabase/server";
import { createInvoice, CRYPTO_PLANS, type CryptoPlan } from "@/lib/payments/nowpayments";
import { rateLimit, getClientIp } from "@/lib/rateLimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RATE = { max: 20, windowMs: 60 * 1000 };

/**
 * Create a NOWPayments crypto invoice for the signed-in user and return its
 * hosted checkout URL. Auth is required so order_id carries a trustworthy
 * user_id (the webhook upgrades exactly that user).
 *
 * Plan param: one of the keys in CRYPTO_PLANS (e.g. monthly | annual | lifetime).
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ plan: string }> },
) {
  const ip = getClientIp(request);
  if (!rateLimit("checkout-crypto", ip, RATE).ok) {
    return NextResponse.json({ error: "too many requests" }, { status: 429 });
  }

  const { plan } = await params;
  if (!(plan in CRYPTO_PLANS)) {
    return NextResponse.json({ error: "unknown plan" }, { status: 400 });
  }
  const planKey = plan as CryptoPlan;

  const user = await getAuthUser();
  if (!user) {
    return NextResponse.json({ error: "auth_required" }, { status: 401 });
  }

  // TODO: your app logic here — e.g. referral attribution, analytics, or other
  // pre-checkout side effects. Keep them best-effort so they never block payment.

  try {
    // Build absolute URLs from the configured site URL (never trust headers).
    const site = (process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin).replace(/\/$/, "");
    const cfg = CRYPTO_PLANS[planKey];

    const invoice = await createInvoice({
      userId: user.id,
      plan: planKey,
      amountUsd: cfg.amountUsd,
      orderDescription: cfg.label,
      successUrl: `${site}/checkout/success?provider=crypto`,
      cancelUrl: `${site}/pricing`,
      ipnCallbackUrl: `${site}/api/webhooks/nowpayments`,
      nowMs: Date.now(),
    });

    return NextResponse.json({ url: invoice.invoiceUrl });
  } catch (e) {
    console.error("[/api/checkout] error:", e);
    const msg = e instanceof Error ? e.message : "checkout failed";
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
