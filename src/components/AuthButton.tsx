"use client";

/**
 * Compact auth/plan control for nav bars. Shows:
 *  - signed out → "sign in" link
 *  - free user  → "upgrade" link + sign out
 *  - pro user   → a plan badge + sign out
 *
 * Reads session via useUserPlan (client, RLS-safe). UI only — real gating is
 * server-side.
 */

import Link from "next/link";
import { useUserPlan } from "@/hooks/useUserPlan";

export default function AuthButton() {
  const { loading, signedIn, isPro } = useUserPlan();

  if (loading) {
    return <div className="h-8 w-16 rounded-lg bg-white/5 animate-pulse" />;
  }

  if (!signedIn) {
    return (
      <Link
        href="/login"
        className="text-sm px-3 py-1.5 rounded-lg border border-white/10 hover:bg-white/5 transition"
      >
        sign in
      </Link>
    );
  }

  return (
    <div className="flex items-center gap-2">
      {isPro ? (
        <span className="text-xs px-2 py-1 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 font-semibold uppercase tracking-wide">
          pro
        </span>
      ) : (
        <Link
          href="/pricing"
          className="text-sm px-3 py-1.5 rounded-lg font-semibold bg-gradient-to-r from-indigo-500 to-emerald-500 text-black hover:opacity-90 transition"
        >
          upgrade
        </Link>
      )}
      <form action="/auth/signout" method="post">
        <button
          type="submit"
          className="text-xs text-white/40 hover:text-white/70 transition px-2 py-1.5"
          title="sign out"
        >
          sign out
        </button>
      </form>
    </div>
  );
}
