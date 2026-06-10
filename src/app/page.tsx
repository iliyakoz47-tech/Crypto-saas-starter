import Link from "next/link";

/**
 * Landing page. Server component (no client hooks) so it stays static and fast.
 * Explains what the starter is and routes to the three core flows:
 * /pricing (plans + crypto checkout), /signup (magic-link auth), /dashboard
 * (the signed-in, plan-gated area).
 *
 * TODO: your app logic here — swap the copy/branding for your product.
 */
export default function LandingPage() {
  return (
    <div className="flex flex-col flex-1 w-full text-white">
      {/* Nav */}
      <nav className="w-full px-6 py-5 flex items-center justify-between max-w-6xl mx-auto">
        <Link href="/" className="flex items-center gap-2 hover:opacity-80 transition">
          <span className="text-2xl">🚀</span>
          <span className="font-bold text-lg tracking-tight">Your App</span>
        </Link>
        <div className="flex items-center gap-2">
          <Link
            href="/pricing"
            className="text-sm text-white/70 hover:text-white transition px-3 py-1.5 rounded-lg hover:bg-white/5"
          >
            pricing
          </Link>
          <Link
            href="/signup"
            className="text-sm px-3 py-1.5 rounded-lg border border-white/10 hover:bg-white/5 transition"
          >
            sign in
          </Link>
        </div>
      </nav>

      {/* Hero */}
      <main className="w-full max-w-4xl mx-auto px-6 py-16 text-center">
        <div className="inline-block mb-5 text-xs px-3 py-1 rounded-full bg-white/5 border border-white/10 text-white/60">
          Next.js · Supabase · crypto payments · on-chain data
        </div>
        <h1 className="text-4xl sm:text-6xl font-bold mb-5 leading-tight">
          ship a crypto SaaS
          <br />
          <span className="bg-gradient-to-r from-indigo-400 to-emerald-400 bg-clip-text text-transparent">
            in a weekend
          </span>
        </h1>
        <p className="text-white/60 text-lg max-w-2xl mx-auto mb-10">
          A production-ready starter that ties together magic-link auth, plan
          entitlements, and crypto checkout. Drop in your own logic and go.
        </p>

        <div className="flex flex-col sm:flex-row gap-3 justify-center items-center mb-16">
          <Link
            href="/signup"
            className="h-12 px-7 rounded-xl font-semibold bg-gradient-to-r from-indigo-500 to-emerald-500 text-black hover:opacity-90 active:scale-[0.98] transition leading-[3rem]"
          >
            get started — it&apos;s free
          </Link>
          <Link
            href="/pricing"
            className="h-12 px-7 rounded-xl border border-white/10 text-white/80 hover:bg-white/5 transition leading-[3rem]"
          >
            see pricing
          </Link>
        </div>

        {/* What's inside */}
        <div className="grid sm:grid-cols-3 gap-4 text-left">
          <FeatureCard
            emoji="🔑"
            title="magic-link auth"
            body="Passwordless email sign-in via the Supabase browser client. No passwords to leak or reset."
            href="/signup"
            cta="try sign in →"
          />
          <FeatureCard
            emoji="⚡"
            title="crypto checkout"
            body="Free / Pro / Lifetime plans wired to a hosted crypto invoice. Pay in USDC, SOL, ETH, or BTC."
            href="/pricing"
            cta="view plans →"
          />
          <FeatureCard
            emoji="📊"
            title="plan-gated app"
            body="A signed-in dashboard that reads the user's plan and gates Pro-only features server-side."
            href="/dashboard"
            cta="open dashboard →"
          />
        </div>
      </main>

      <footer className="w-full px-6 py-8 mt-12 border-t border-white/5 text-center text-xs text-white/40">
        {/* TODO: your app logic here — replace with your own footer/links. */}
        © {new Date().getFullYear()} Your App. Built on the Crypto SaaS Starter.
      </footer>
    </div>
  );
}

function FeatureCard({
  emoji,
  title,
  body,
  href,
  cta,
}: {
  emoji: string;
  title: string;
  body: string;
  href: string;
  cta: string;
}) {
  return (
    <Link
      href={href}
      className="block p-6 rounded-2xl bg-white/[0.03] border border-white/10 hover:border-white/20 hover:bg-white/[0.05] transition"
    >
      <div className="text-3xl mb-3">{emoji}</div>
      <div className="font-semibold mb-1">{title}</div>
      <p className="text-sm text-white/55 leading-relaxed mb-3">{body}</p>
      <span className="text-sm text-emerald-400">{cta}</span>
    </Link>
  );
}
