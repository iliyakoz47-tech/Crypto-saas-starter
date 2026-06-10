import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

/**
 * Server-side Supabase client bound to the request's cookies (anon key, RLS
 * enforced). Use in Server Components, Route Handlers, and Server Actions to
 * read the authenticated user. `cookies()` is async in Next 16.
 *
 * The cookie .set calls are wrapped in try/catch because Server Components can
 * READ cookies but cannot SET them (only Route Handlers / Server Actions can) —
 * the middleware is what actually persists refreshed sessions to the browser.
 */
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Called from a Server Component — safe to ignore; middleware
            // refreshes the session cookie on the response instead.
          }
        },
      },
    },
  );
}

/**
 * Returns the authenticated user (verified against the Supabase Auth server via
 * getUser — NOT getSession, which only decodes the cookie and is spoofable).
 * Null if not signed in.
 */
export async function getAuthUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}
