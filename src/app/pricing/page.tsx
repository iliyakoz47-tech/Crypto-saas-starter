"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useUserPlan } from "@/hooks/useUserPlan";
import { PRICING } from "@/lib/entitlements";

/**
 * Pricing page. Free / Pro / Lifetime cards wired to the crypto checkout route.
 * Crypto can't do true recurring billing, so Pro is sold as time-limited passes
 * (monthly / annual) plus a one-time lifetime. Each button POSTs to
 * /api/checkout/{plan} and redirects to the hosted invoice URL it returns.
 *
 * The plan keys (monthly | annual | lifetime) must match CRYPTO_PLANS in
 * @/lib/payments/nowpayments.
 *
 * TODO: your app logic here — tune copy, features, and prices for your product.
 */
type CryptoPlan = "monthly" | "annual" | "lifetime";

export default function PricingPage() {
  const router = useRouter();
  const { isPro, tier, signedIn } = useUserPlan();
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function payCrypto(plan: CryptoPlan) {
    setLoading(plan);
    setError(null);
    try {
      const r = await fetch(`/api/checkout/${plan}`, { method: "POST" });
      if (r.status === 401) {
        // Not signed in — send them to sign in, then back here.
        router.push(`/login?next=${encodeURIComponent("/pricing")}`);
        return;
      }
      const data = await r.json();
      if (!r.ok || !data.url) {
        setError(data.error ?? `checkout failed (${r.status})`);
        setLoading(null);
        return;
      }
      window.location.href = data.url; // → hosted crypto checkout
    } catch (e) {
      setError(e instanceof Error ? e.message : "network error");
      setLoading(null);
    }
  }

  return (
    <div className="flex flex-col flex-1 w-full text-white">
      <nav className="w-full px-6 py-5 flex items-center justify-between max-w-6xl mx-auto">
        <Link href="/" className="flex items-center gap-2 hover:opacity-80 transition">
          <span className="text-2xl">🚀</span>
          <span className="font-bold text-lg tracking-tight">Your App</span>
        </Link>
        <Link
          href="/dashboard"
          className="text-sm text-white/70 hover:text-white transition px-3 py-1.5 rounded-lg hover:bg-white/5"
        >
          dashboard
        </Link>
      </nav>

      <main className="w-full max-w-4xl mx-auto px-6 py-10">
        <div className="text-center mb-10">
          <h1 className="text-4xl sm:text-5xl font-bold mb-3">simple pricing</h1>
          <p className="text-white/60">start free. upgrade when you need more.</p>
          {isPro && (
            <div className="mt-4 inline-block text-sm px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
              you&apos;re on {tier} — you&apos;re all set 🎉
            </div>
          )}
        </div>

        {/* Free + Pro top row */}
        <div className="grid md:grid-cols-2 gap-4 mb-4">
          {/* Free */}
          <div className="p-8 rounded-2xl bg-white/[0.03] border border-white/10">
            <div className="text-sm text-white/50 mb-1">free</div>
            <div className="text-4xl font-bold mb-6">$0</div>
            <ul className="space-y-3 text-sm text-white/70 mb-8">
              <li>✓ core features</li>
              <li>✓ last 30 days of history</li>
              <li>✓ 1 connected wallet</li>
              <li>✓ no card required</li>
            </ul>
            <Link
              href="/signup"
              className="block text-center h-12 px-5 rounded-xl border border-white/10 text-white/80 hover:bg-white/5 transition leading-[3rem]"
            >
              get started
            </Link>
          </div>

          {/* Pro */}
          <div className="p-8 rounded-2xl bg-gradient-to-br from-indigo-500/20 to-emerald-500/10 border border-indigo-500/30 relative">
            <div className="text-sm text-emerald-400 mb-1">pro</div>
            <div className="text-4xl font-bold mb-1">
              ${PRICING.proPass30Usd}
              <span className="text-base text-white/50"> / 30 days</span>
            </div>
            <div className="text-xs text-white/40 mb-6">
              or ${PRICING.proAnnualUsd}/yr (save ~17%) · ${PRICING.lifetimeUsd} lifetime
            </div>
            <ul className="space-y-3 text-sm text-white/80 mb-6">
              <li>✓ unlimited history</li>
              <li>✓ advanced analytics</li>
              <li>✓ up to 25 connected wallets</li>
              <li>✓ CSV export</li>
              <li>✓ real-time alerts</li>
              <li>✓ API access</li>
            </ul>

            {/* Crypto — live now */}
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 mb-3">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-emerald-400">⚡ pay with crypto</span>
                <span className="text-[10px] text-white/40">USDC · SOL · ETH · BTC</span>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => payCrypto("monthly")}
                  disabled={loading !== null || isPro}
                  className="flex-1 h-10 rounded-lg text-sm font-semibold bg-gradient-to-r from-indigo-500 to-emerald-500 text-black hover:opacity-90 active:scale-[0.98] transition disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {loading === "monthly" ? "opening…" : `30 days · $${PRICING.proPass30Usd}`}
                </button>
                <button
                  onClick={() => payCrypto("annual")}
                  disabled={loading !== null || isPro}
                  className="flex-1 h-10 rounded-lg text-sm font-semibold border border-emerald-500/40 text-emerald-400 hover:bg-emerald-500/10 transition disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {loading === "annual" ? "opening…" : `1 year · $${PRICING.proAnnualUsd}`}
                </button>
              </div>
            </div>

            {/* Card — coming soon (wire up via the Pro addon / Lemon Squeezy) */}
            <button
              disabled
              title="Coming soon — wire up a card processor (see the Pro addon)"
              className="block w-full text-center h-10 px-5 rounded-lg text-sm font-medium border border-white/10 text-white/40 cursor-not-allowed"
            >
              💳 pay with card — coming soon
            </button>
          </div>
        </div>

        {/* Lifetime */}
        <div className="p-6 rounded-2xl border border-emerald-500/30 bg-gradient-to-r from-emerald-500/10 to-indigo-500/10 flex items-center justify-between gap-4 flex-wrap">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-sm font-semibold text-emerald-400">lifetime</span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-white/10 text-white/70">pay once</span>
            </div>
            <p className="text-sm text-white/60">
              Pro forever, no renewals. Pay once with crypto and never think about
              billing again.
            </p>
          </div>
          <div className="text-right">
            <div className="text-3xl font-bold mb-2">
              ${PRICING.lifetimeUsd}
              <span className="text-sm text-white/50"> once</span>
            </div>
            <button
              onClick={() => payCrypto("lifetime")}
              disabled={loading !== null || tier === "lifetime"}
              className="h-10 px-5 rounded-xl font-semibold bg-white text-black hover:opacity-90 active:scale-[0.98] transition disabled:opacity-50 disabled:cursor-not-allowed text-sm"
            >
              {tier === "lifetime"
                ? "you own this"
                : loading === "lifetime"
                  ? "opening…"
                  : "get lifetime · crypto"}
            </button>
          </div>
        </div>

        {error && <div className="mt-4 text-sm text-red-400 text-center">{error}</div>}

        <p className="text-center text-xs text-white/40 mt-8">
          crypto checkout via NOWPayments · add card billing with the Pro addon
        </p>
        {!signedIn && (
          <p className="text-center text-xs text-white/30 mt-2">
            you&apos;ll sign in with a magic link before checkout.
          </p>
        )}
      </main>

      <footer className="w-full px-6 py-8 mt-12 border-t border-white/5 text-center text-xs text-white/40">
        © {new Date().getFullYear()} Your App. Built on the Crypto SaaS Starter.
      </footer>
    </div>
  );
}
