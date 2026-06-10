import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import {
  verifyIpnSignature,
  parseOrderId,
  CRYPTO_PLANS,
} from "@/lib/payments/nowpayments";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * NOWPayments IPN webhook. The ONLY thing that grants a crypto-paid plan.
 *
 * Security:
 *  - Verifies the x-nowpayments-sig HMAC-SHA512 over the (sorted-key) body
 *    BEFORE any state change. Unsigned/forged → 401, no exceptions.
 *  - Writes via the service-role client (RLS bypassed). Users can't self-upgrade.
 *  - Idempotent: a payment_id that already granted a plan to this user is a
 *    no-op, so NOWPayments retries / duplicate finals are safe.
 *
 * Plan grant happens only on payment_status === "finished" with full payment.
 * partially_paid / failed / expired → logged, no plan change.
 */

const FULLY_PAID = new Set(["finished", "confirmed"]);

export async function POST(request: Request) {
  // Raw text first (we need the exact bytes; verify re-serializes from parsed).
  const raw = await request.text();
  const signature = request.headers.get("x-nowpayments-sig");

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }

  if (!verifyIpnSignature(body, signature)) {
    console.warn("[np-webhook] rejected: bad/missing signature");
    return NextResponse.json({ error: "invalid signature" }, { status: 401 });
  }

  const paymentId = body.payment_id != null ? String(body.payment_id) : "";
  const status = typeof body.payment_status === "string" ? body.payment_status : "";
  const orderId = typeof body.order_id === "string" ? body.order_id : "";
  // price_amount is the USD we set on the invoice; pay_amount/actually_paid are
  // in the crypto currency. Coerce explicitly and validate numerics below.
  const priceUsd = Number(body.price_amount);
  const actuallyPaid = Number(body.actually_paid);
  const payAmount = Number(body.pay_amount);

  // Non-final states: acknowledge so NOWPayments stops retrying, change nothing.
  if (!FULLY_PAID.has(status)) {
    if (status === "partially_paid" || status === "failed" || status === "expired") {
      console.warn(`[np-webhook] ${status} for order ${orderId}`);
    }
    return NextResponse.json({ ok: true, status });
  }

  const parsed = parseOrderId(orderId);
  if (!parsed) {
    console.warn(`[np-webhook] finished but unparseable order_id: ${orderId}`);
    return NextResponse.json({ ok: true, ignored: "bad order_id" });
  }

  const { userId, plan } = parsed;
  const cfg = CRYPTO_PLANS[plan];

  // --- Payment validation (defense-in-depth; do NOT trust the webhook blindly
  // even though the signature is valid) ---

  // 1) A real payment_id is mandatory — it's our idempotency key. No id → refuse.
  if (!paymentId) {
    console.warn(`[np-webhook] finished with no payment_id for order ${orderId}`);
    return NextResponse.json({ ok: true, ignored: "no payment_id" });
  }

  // 2) The USD price on the invoice must match the plan's trusted price. This is
  // the authoritative amount check (USD vs USD, from our own CRYPTO_PLANS), and
  // it can't be dodged by sending pay_amount=0/NaN. Reject if missing or short.
  if (!Number.isFinite(priceUsd) || priceUsd < cfg.amountUsd - 0.01) {
    console.warn(`[np-webhook] price mismatch for ${plan}: got ${body.price_amount}, want ${cfg.amountUsd}`);
    return NextResponse.json({ ok: true, ignored: "price mismatch" });
  }

  // 3) Crypto-side underpayment guard. Require both amounts to be valid numbers;
  // a missing/NaN amount is treated as underpaid (rejected), not as a pass.
  if (!Number.isFinite(actuallyPaid) || !Number.isFinite(payAmount) || payAmount <= 0) {
    console.warn(`[np-webhook] invalid crypto amounts for order ${orderId}`);
    return NextResponse.json({ ok: true, ignored: "invalid amounts" });
  }
  if (actuallyPaid < payAmount * 0.99) {
    console.warn(`[np-webhook] underpaid order ${orderId}`);
    return NextResponse.json({ ok: true, ignored: "underpaid" });
  }

  const admin = getSupabaseAdmin();

  // 4) Idempotency via an append-only ledger of processed payment_ids. This is
  // the authoritative dedupe: a single overwritten column on the users row can't
  // tell a stale retry of an OLDER payment (already processed, then overwritten)
  // apart from a new one — so a delayed duplicate "finished" IPN could re-grant.
  // Claim the payment_id first; a conflict means it was already processed.
  {
    const { error: claimErr } = await admin
      .from("nowpayments_payments")
      .insert({ payment_id: paymentId, user_id: userId });
    if (claimErr) {
      if (claimErr.code === "23505") {
        return NextResponse.json({ ok: true, idempotent: "ledger" });
      }
      console.error("[np-webhook] ledger claim failed:", claimErr.code);
      return NextResponse.json({ error: "ledger claim failed" }, { status: 500 });
    }
  }

  // Read current state once (lifetime guard + expiry stacking).
  const { data: cur } = await admin
    .from("users")
    .select("plan, plan_expires_at")
    .eq("id", userId)
    .single();

  // Lifetime guard: never overwrite a lifetime holder with a finite pass — the
  // expiry sweep would later downgrade them to free, destroying a paid plan.
  if (cur?.plan === "lifetime" && cfg.resultPlan !== "lifetime") {
    console.warn(`[np-webhook] ${plan} purchase by lifetime user ${userId} — not downgrading`);
    return NextResponse.json({ ok: true, ignored: "already lifetime" });
  }

  // Compute expiry: time-limited passes get plan_expires_at; lifetime = null.
  // Stack on existing time: if they already have an unexpired pass, extend it.
  let expiresAt: string | null = null;
  if (cfg.days != null) {
    let base = Date.now();
    if (
      cur?.plan_expires_at &&
      cur.plan !== "lifetime" &&
      new Date(cur.plan_expires_at).getTime() > base
    ) {
      base = new Date(cur.plan_expires_at).getTime(); // extend from current expiry
    }
    expiresAt = new Date(base + cfg.days * 24 * 60 * 60 * 1000).toISOString();
  }

  const patch: Record<string, unknown> = {
    plan: cfg.resultPlan,
    plan_expires_at: cfg.resultPlan === "lifetime" ? null : expiresAt,
    nowpayments_payment_id: paymentId,
  };

  const { error } = await admin.from("users").update(patch).eq("id", userId);
  if (error) {
    console.error("[np-webhook] db update failed:", error.code);
    // The grant failed after we claimed the payment — release the claim so a
    // NowPayments retry can re-attempt (avoids a stuck, never-granted payment).
    await admin.from("nowpayments_payments").delete().eq("payment_id", paymentId);
    // 500 → NowPayments will retry (signature already valid).
    return NextResponse.json({ error: "db update failed" }, { status: 500 });
  }

  // TODO: your app logic here — post-payment side effects (referral payout,
  // welcome email, analytics). Keep them best-effort so they never break the
  // webhook response after the plan grant has succeeded.

  return NextResponse.json({ ok: true, plan: cfg.resultPlan, expiresAt });
}
