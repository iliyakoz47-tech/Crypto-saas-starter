import "server-only";
import crypto from "node:crypto";

/**
 * NOWPayments crypto checkout — invoice creation, status polling, and (most
 * importantly) IPN webhook signature verification.
 *
 * Docs: https://documenter.getpostman.com/view/7907941/S1a32n38
 *
 * We use plain fetch + node:crypto (no SDK) so the security-critical signature
 * path is explicit and auditable. Base URL comes from NOWPAYMENTS_API_BASE so
 * sandbox vs production is a config switch, never hardcoded.
 */

function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not set`);
  return v;
}

function apiBase(): string {
  return (process.env.NOWPAYMENTS_API_BASE || "https://api.nowpayments.io/v1").replace(/\/$/, "");
}

// Generic example plans. Swap these keys for whatever your app sells.
export type CryptoPlan = "monthly" | "annual" | "lifetime";

// order_id encodes who+what so the webhook can attribute payment with no DB
// lookup of an invoice table: `<userId>_<plan>_<timestampMs>`.
// userId is a UUID (no underscores), plan is from a fixed allowlist, so we can
// parse unambiguously by splitting on "_" and validating each part.
export function buildOrderId(userId: string, plan: CryptoPlan, nowMs: number): string {
  return `${userId}_${plan}_${nowMs}`;
}

export function parseOrderId(
  orderId: string,
): { userId: string; plan: CryptoPlan } | null {
  const parts = orderId.split("_");
  if (parts.length !== 3) return null;
  const [userId, plan, ts] = parts;
  if (!/^[0-9a-fA-F-]{36}$/.test(userId)) return null;
  if (plan !== "monthly" && plan !== "annual" && plan !== "lifetime") return null;
  // Timestamp must be a positive integer (sanity — rejects tampered ids).
  if (!/^[0-9]{10,}$/.test(ts)) return null;
  return { userId, plan };
}

interface CreateInvoiceArgs {
  userId: string;
  plan: CryptoPlan;
  amountUsd: number;
  orderDescription: string;
  successUrl: string;
  cancelUrl: string;
  ipnCallbackUrl: string;
  nowMs: number;
}

export interface InvoiceResult {
  invoiceUrl: string;
  orderId: string;
  invoiceId: string;
}

/**
 * Create a hosted NOWPayments invoice. We let the customer choose the pay
 * currency (USDC/SOL/ETH/BTC) on NOWPayments' own checkout page, so we send the
 * price in USD and omit pay_currency. Returns the hosted invoice URL.
 */
export async function createInvoice(args: CreateInvoiceArgs): Promise<InvoiceResult> {
  const orderId = buildOrderId(args.userId, args.plan, args.nowMs);

  const res = await fetch(`${apiBase()}/invoice`, {
    method: "POST",
    headers: {
      "x-api-key": env("NOWPAYMENTS_API_KEY"),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      price_amount: args.amountUsd,
      price_currency: "usd",
      order_id: orderId,
      order_description: args.orderDescription,
      ipn_callback_url: args.ipnCallbackUrl,
      success_url: args.successUrl,
      cancel_url: args.cancelUrl,
      is_fixed_rate: true, // lock the quoted rate so the user pays exactly USD-equiv
    }),
    cache: "no-store",
  });

  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`NOWPayments invoice failed: ${res.status} ${txt.slice(0, 300)}`);
  }

  const json = (await res.json()) as { id?: string | number; invoice_url?: string };
  if (!json.invoice_url) throw new Error("NOWPayments returned no invoice_url");
  return {
    invoiceUrl: json.invoice_url,
    orderId,
    invoiceId: String(json.id ?? ""),
  };
}

export interface PaymentStatus {
  payment_id: string;
  payment_status: string;
  order_id?: string;
  pay_currency?: string;
  actually_paid?: number;
  price_amount?: number;
}

/** Poll a payment's status (used by the success page / debugging). */
export async function getPaymentStatus(paymentId: string): Promise<PaymentStatus> {
  const res = await fetch(`${apiBase()}/payment/${encodeURIComponent(paymentId)}`, {
    headers: { "x-api-key": env("NOWPAYMENTS_API_KEY") },
    cache: "no-store",
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`NOWPayments status failed: ${res.status} ${txt.slice(0, 200)}`);
  }
  return (await res.json()) as PaymentStatus;
}

/**
 * Verify a NOWPayments IPN webhook signature.
 *
 * NOWPayments signs the JSON body with HMAC-SHA512 using your IPN secret, where
 * the JSON is serialized with keys **sorted alphabetically (recursively)**. The
 * signature arrives in the `x-nowpayments-sig` header. We must reproduce that
 * exact serialization or every legit webhook would be rejected.
 *
 * Pass the PARSED body object (we re-serialize with sorted keys ourselves).
 */
export function verifyIpnSignature(
  body: unknown,
  signatureHeader: string | null,
): boolean {
  if (!signatureHeader) return false;
  const secret = process.env.NOWPAYMENTS_IPN_SECRET;
  if (!secret) return false;

  const sortedJson = stableStringify(body);
  const expected = crypto
    .createHmac("sha512", secret)
    .update(sortedJson, "utf8")
    .digest("hex");

  const a = Buffer.from(expected, "hex");
  let b: Buffer;
  try {
    b = Buffer.from(signatureHeader.trim(), "hex");
  } catch {
    return false;
  }
  if (a.length !== b.length || a.length === 0) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Deterministic JSON.stringify with recursively sorted object keys — matches
 * NOWPayments' IPN signing (PHP ksort-style). Arrays keep order; objects are
 * key-sorted at every level.
 */
function stableStringify(value: unknown): string {
  return JSON.stringify(sortKeys(value));
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(obj).sort()) {
      out[key] = sortKeys(obj[key]);
    }
    return out;
  }
  return value;
}

// Plan → USD amount + how long the pass lasts. Lifetime never expires.
// TODO: your app logic here — set real prices/durations for what you sell.
export const CRYPTO_PLANS: Record<
  CryptoPlan,
  { amountUsd: number; days: number | null; label: string; resultPlan: "pro" | "lifetime" }
> = {
  monthly: { amountUsd: 9, days: 30, label: "Pro — 30 days", resultPlan: "pro" },
  annual: { amountUsd: 90, days: 365, label: "Pro — 1 year", resultPlan: "pro" },
  lifetime: { amountUsd: 199, days: null, label: "Lifetime", resultPlan: "lifetime" },
};
