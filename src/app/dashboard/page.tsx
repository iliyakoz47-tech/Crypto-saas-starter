"use client";

import Link from "next/link";
import { useUserPlan } from "@/hooks/useUserPlan";
import AuthButton from "@/components/AuthButton";
import ProGate from "@/components/ProGate";
import WalletReader from "@/components/WalletReader";

/**
 * Signed-in dashboard. Reads the user's plan with useUserPlan (client, RLS-safe)
 * and renders:
 *  - a plan summary card (tier + limits + expiry for time-limited passes)
 *  - the <WalletReader/> on-chain data tool
 *  - a Pro-gated example section (UI gate via <ProGate>; the real feature must
 *    ALSO be gated server-side with requirePro — see @/lib/requirePro)
 *
 * Signed-out users get a sign-in prompt instead of the app.
 *
 * TODO: your app logic here — replace the example sections with your product.
 */
export default function DashboardPage() {
  const { loading, signedIn, email, tier, limits, isPro, daysLeft } = useUserPlan();

  return (
    <div className="flex flex-col flex-1 w-full text-white">
      {/* Nav */}
      <nav className="w-full px-6 py-5 flex items-center justify-between gap-4 max-w-6xl mx-auto">
        <Link href="/" className="flex items-center gap-2 hover:opacity-80 transition shrink-0">
          <span className="text-2xl">🚀</span>
          <span className="font-bold text-lg tracking-tight hidden sm:inline">Your App</span>
        </Link>
        <div className="flex items-center gap-3 shrink-0">
          <Link
            href="/pricing"
            className="text-sm text-white/70 hover:text-white transition px-3 py-1.5 rounded-lg hover:bg-white/5 hidden sm:inline-block"
          >
            pricing
          </Link>
          <AuthButton />
        </div>
      </nav>

      <main className="w-full max-w-5xl mx-auto px-6 py-10">
        {/* Loading skeleton */}
        {loading && (
          <div className="space-y-3">
            <div className="h-8 w-48 rounded bg-white/5 animate-pulse" />
            <div className="h-24 rounded-2xl bg-white/[0.03] border border-white/10 animate-pulse" />
          </div>
        )}

        {/* Signed-out prompt */}
        {!loading && !signedIn && (
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-10 text-center">
            <div className="text-5xl mb-4">🔒</div>
            <h2 className="text-xl font-semibold mb-2">sign in to continue</h2>
            <p className="text-white/60 mb-6 text-sm max-w-md mx-auto">
              your dashboard is behind a magic-link sign in. no password — we just
              email you a link.
            </p>
            <Link
              href="/signup?next=/dashboard"
              className="inline-block h-11 px-6 rounded-xl font-semibold bg-gradient-to-r from-indigo-500 to-emerald-500 text-black hover:opacity-90 transition leading-[2.75rem]"
            >
              sign in with email →
            </Link>
          </div>
        )}

        {/* Signed-in app */}
        {!loading && signedIn && (
          <>
            {/* Header */}
            <div className="mb-8">
              <h1 className="text-3xl sm:text-4xl font-bold mb-2">dashboard</h1>
              {email && <p className="text-white/50 text-sm">signed in as {email}</p>}
            </div>

            {/* Plan summary */}
            <section className="mb-10 grid grid-cols-2 sm:grid-cols-4 gap-3">
              <PlanStat
                label="plan"
                value={tier}
                tone={isPro ? "good" : "default"}
                sub={
                  tier === "lifetime"
                    ? "never expires"
                    : daysLeft != null
                      ? `${daysLeft} day${daysLeft === 1 ? "" : "s"} left`
                      : undefined
                }
              />
              <PlanStat
                label="history"
                value={limits.historyDays == null ? "unlimited" : `${limits.historyDays}d`}
              />
              <PlanStat label="wallets" value={String(limits.maxWallets)} />
              <PlanStat
                label="exports"
                value={limits.csvExport ? "on" : "off"}
                tone={limits.csvExport ? "good" : "muted"}
              />
            </section>

            {/* Upgrade nudge for free users */}
            {!isPro && (
              <div className="mb-10 p-4 rounded-xl bg-gradient-to-r from-indigo-500/20 to-emerald-500/10 border border-indigo-500/30 flex items-center justify-between gap-4 flex-wrap">
                <div className="text-sm text-white/70">
                  you&apos;re on the free plan. upgrade to unlock advanced analytics,
                  unlimited history, and more.
                </div>
                <Link
                  href="/pricing"
                  className="text-sm font-semibold px-4 py-2 rounded-lg bg-white text-black hover:opacity-90 transition whitespace-nowrap"
                >
                  see pricing →
                </Link>
              </div>
            )}

            {/* Wallet reader — public on-chain data, no signing */}
            <section className="mb-10">
              <h2 className="text-xl font-semibold mb-4">read a wallet</h2>
              <div className="p-6 rounded-2xl bg-white/[0.03] border border-white/10">
                <WalletReader />
              </div>
            </section>

            {/* Pro-gated example. <ProGate> swaps in an upgrade prompt for free
                users. The data/feature itself must ALSO be gated server-side. */}
            <section className="mb-10">
              <h2 className="text-xl font-semibold mb-4">advanced analytics</h2>
              <ProGate feature="advanced analytics">
                <div className="p-6 rounded-2xl bg-white/[0.03] border border-white/10 text-sm text-white/60">
                  {/* TODO: your app logic here — Pro-only content goes here. */}
                  🎉 you have Pro access. drop your Pro-only feature in here.
                </div>
              </ProGate>
            </section>
          </>
        )}
      </main>

      <footer className="w-full px-6 py-8 mt-12 border-t border-white/5 text-center text-xs text-white/40">
        © {new Date().getFullYear()} Your App. Built on the Crypto SaaS Starter.
      </footer>
    </div>
  );
}

function PlanStat({
  label,
  value,
  sub,
  tone = "default",
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: "default" | "muted" | "good";
}) {
  const tones: Record<string, string> = {
    default: "text-white",
    muted: "text-white/60",
    good: "text-emerald-400",
  };
  return (
    <div className="p-4 rounded-xl bg-white/[0.03] border border-white/10">
      <div className="text-xs text-white/40 uppercase tracking-wider mb-1">{label}</div>
      <div className={`text-2xl font-bold capitalize ${tones[tone]}`}>{value}</div>
      {sub && <div className="text-xs text-white/50 mt-1">{sub}</div>}
    </div>
  );
}
