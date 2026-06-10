"use client";

/**
 * Wrap any Pro-only UI. Free/signed-out users see a compact upgrade prompt
 * instead of the children. This is a UI affordance only — the actual data/
 * feature must ALSO be gated server-side (requirePro) so it can't be bypassed
 * by tampering with client state.
 */

import Link from "next/link";
import { useUserPlan } from "@/hooks/useUserPlan";

export default function ProGate({
  children,
  feature = "this feature",
  compact = false,
}: {
  children: React.ReactNode;
  feature?: string;
  compact?: boolean;
}) {
  const { loading, isPro } = useUserPlan();

  if (loading) {
    return <div className="h-10 rounded-lg bg-black/5 animate-pulse" />;
  }
  if (isPro) return <>{children}</>;

  if (compact) {
    return (
      <Link
        href="/pricing"
        className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full bg-indigo-500/20 text-indigo-600 border border-indigo-500/30 hover:bg-indigo-500/30 transition"
        title={`Upgrade to unlock ${feature}`}
      >
        🔒 pro
      </Link>
    );
  }

  return (
    <div className="rounded-2xl border border-indigo-500/30 bg-gradient-to-r from-indigo-500/10 to-indigo-400/5 p-6 text-center">
      <div className="text-2xl mb-2">🔒</div>
      <div className="font-semibold mb-1">{feature} is a Pro feature</div>
      <p className="text-sm text-black/55 mb-4">
        {/* TODO: your app logic here — describe what upgrading unlocks. */}
        upgrade to unlock unlimited usage and Pro-only features.
      </p>
      <Link
        href="/pricing"
        className="inline-block h-10 px-5 rounded-xl font-semibold bg-gradient-to-r from-indigo-500 to-indigo-400 text-white hover:opacity-90 transition leading-[2.5rem]"
      >
        see pricing →
      </Link>
    </div>
  );
}
