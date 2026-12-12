import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseConfig } from "@/lib/supabase/server";

/**
 * Keeps a signed-in person's session fresh: when the access token has expired, Supabase swaps it for a new one
 * here and the new cookies go out with the response, before any page reads them.
 *
 * This only refreshes; it does not decide who may see what. Pages and actions check that through
 * src/lib/auth/session.ts, and the database through row level security.
 */
export async function proxy(request: NextRequest) {
  const config = supabaseConfig();
  // Visitors who never signed in carry no Supabase cookie: let them through without calling Supabase.
  if (!config || !request.cookies.getAll().some((c) => c.name.startsWith("sb-"))) return NextResponse.next();

  let response = NextResponse.next({ request });
  const supabase = createServerClient(config.url, config.key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(toSet, headers) {
        for (const { name, value } of toSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of toSet) response.cookies.set(name, value, options);
        for (const [key, value] of Object.entries(headers ?? {})) response.headers.set(key, value);
      },
    },
  });
  // Loads the session from the cookies and refreshes it if needed; setAll above writes the result.
  await supabase.auth.getClaims();
  return response;
}

export const config = {
  matcher: [
    // Pages only: skip Next's own files, API routes and static assets (artwork images, 3D models, sounds).
    "/((?!_next/static|_next/image|api/|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|glb|gltf|bin|mp3|ogg|wav|json)$).*)",
  ],
};
