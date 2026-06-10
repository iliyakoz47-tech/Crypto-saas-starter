import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Session refresh + route protection, run from the root middleware on every
 * matched request.
 *
 * Two jobs:
 *  1. Refresh the Supabase auth session and write refreshed cookies onto the
 *     response (so the browser stays logged in). This MUST run or sessions
 *     silently expire.
 *  2. Gate protected routes: unauthenticated users hitting a protected path are
 *     redirected to /login?next=<path>.
 *
 * Auth is verified with getUser() (hits the Auth server), never getSession()
 * alone (only decodes the cookie, spoofable).
 */

// Routes that require a signed-in user. Tier/plan gating can happen deeper (in
// the page / API), but you must at least be logged in to reach these.
// TODO: your app logic here — list the route prefixes that require auth.
const PROTECTED_PREFIXES = ["/account"];

// Always public — never gate these even if prefixes overlap.
const PUBLIC_PREFIXES = [
  "/",
  "/pricing",
  "/login",
  "/signup",
  "/auth",
  "/checkout",
];

function isProtected(pathname: string): boolean {
  // Lower-case + strip trailing slash so /Account, /account/, /ACCOUNT all match.
  const p = pathname.toLowerCase().replace(/\/+$/, "") || "/";
  return PROTECTED_PREFIXES.some((pre) => p === pre || p.startsWith(pre + "/"));
}

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // IMPORTANT: getUser() revalidates the token with the Auth server. Do not
  // replace with getSession(). Keep this call right after client creation and
  // do not run other logic between creating the client and calling getUser.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;

  if (!user && isProtected(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  // Mark PUBLIC_PREFIXES as intentionally referenced (kept for documentation /
  // future allow-listing). Protection is deny-by-listing PROTECTED_PREFIXES.
  void PUBLIC_PREFIXES;

  return response;
}
