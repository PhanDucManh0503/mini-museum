import { NextResponse, type NextRequest } from "next/server";
import { landingFor } from "@/lib/auth/roles";
import { safeNext } from "@/lib/auth/session";
import { serverSupabase } from "@/lib/supabase/server";

/**
 * Google → Supabase → here, with a one-time `code`. Swapping it for a session sets the session cookies;
 * people without a profile yet go through the welcome step first. Without a page to return to, admins land on the admin
 * home and students on their own page (src/lib/auth/roles.ts).
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const asked = safeNext(searchParams.get("next"), "");

  const supabase = await serverSupabase();
  // No code: the person cancelled on Google's page, or the link was opened twice.
  if (!supabase || !code) return NextResponse.redirect(new URL("/login?error=cancelled", origin));

  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return NextResponse.redirect(new URL("/login?error=callback", origin));

  // Same client: it already holds the new session, which this request's cookies do not carry yet.
  const { data: profile } = await supabase
    .from("profiles")
    .select("role, status")
    .eq("id", data.user.id)
    .maybeSingle();
  const target = profile ? landingFor(profile, asked) : `/welcome?next=${encodeURIComponent(asked || "/account")}`;
  return NextResponse.redirect(new URL(target, origin));
}
