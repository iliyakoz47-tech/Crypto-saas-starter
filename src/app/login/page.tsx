"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function LoginInner() {
  const params = useSearchParams();
  const next = params.get("next") ?? "/";

  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function sendLink(e: React.FormEvent) {
    e.preventDefault();
    const clean = email.trim().toLowerCase();
    if (!EMAIL_RE.test(clean)) {
      setError("that doesn't look like an email");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const supabase = createClient();
      // Build an absolute callback URL that carries `next` through the email.
      const emailRedirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(
        next,
      )}`;
      const { error } = await supabase.auth.signInWithOtp({
        email: clean,
        options: { emailRedirectTo },
      });
      if (error) throw error;
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "could not send link");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col flex-1 w-full items-center justify-center text-white px-6">
      <div className="w-full max-w-sm">
        <Link href="/" className="flex items-center gap-2 justify-center mb-8 hover:opacity-80">
          <span className="text-2xl">🚀</span>
          <span className="font-bold text-lg tracking-tight">Your App</span>
        </Link>

        {sent ? (
          <div className="text-center">
            <div className="text-4xl mb-3">📬</div>
            <h1 className="text-2xl font-bold mb-2">check your email</h1>
            <p className="text-white/60 text-sm">
              we sent a magic link to <span className="text-emerald-400">{email.trim().toLowerCase()}</span>.
              click it and you&apos;re in — no password needed.
            </p>
            <button
              onClick={() => {
                setSent(false);
                setEmail("");
              }}
              className="text-xs text-white/40 hover:text-white/70 mt-6 underline"
            >
              use a different email
            </button>
          </div>
        ) : (
          <>
            <h1 className="text-2xl font-bold mb-1 text-center">sign in</h1>
            <p className="text-white/50 text-sm text-center mb-6">
              we&apos;ll email you a magic link. no passwords, ever.
            </p>
            <form onSubmit={sendLink} className="flex flex-col gap-3">
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@email.com"
                autoComplete="email"
                spellCheck={false}
                className="h-12 px-4 rounded-xl bg-white/5 border border-white/10 text-white placeholder:text-white/40 focus:outline-none focus:border-indigo-500/60 transition"
              />
              <button
                type="submit"
                disabled={loading}
                className="h-12 rounded-xl font-semibold bg-gradient-to-r from-indigo-500 to-emerald-500 text-black hover:opacity-90 transition disabled:opacity-50"
              >
                {loading ? "sending…" : "send magic link"}
              </button>
              {error && <p className="text-red-400 text-sm text-center">{error}</p>}
            </form>
            <p className="text-center text-xs text-white/40 mt-6">
              new here? same link signs you up.
            </p>
          </>
        )}
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginInner />
    </Suspense>
  );
}
