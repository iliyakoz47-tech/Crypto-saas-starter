import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

// POST to sign out (clears the session cookies via the server client), then
// redirect home. POST-only so a stray <img>/prefetch GET can't log users out.
export async function POST(request: Request) {
  const supabase = await createClient();
  await supabase.auth.signOut();
  return NextResponse.redirect(new URL("/", request.url), { status: 303 });
}
