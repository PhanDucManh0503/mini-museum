import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { artworkPageExists, tourStepExists } from "@/lib/artworks/repository";
import { getPublicProfile } from "@/lib/profile/public";
import { supabaseConfig } from "@/lib/supabase/server";

/**
 * Runs before every page, for two things:
 *
 * 1. A wrong work code or tour step must answer a real 404, before the page starts streaming: with Cache Components
 *    the page's own notFound() comes after a 200 has been sent (node_modules/next/dist/docs/app/api-reference/
 *    file-conventions/loading.md, "Status codes"). A printed QR code that points nowhere then shows up as a 404 in
 *    logs and search tools. Unknown paths are rewritten to a path no route matches, which renders
 *    src/app/not-found.tsx with a 404.
 * 2. Keeps a signed-in person's session fresh: when the access token has expired, Supabase swaps it for a new one
 *    here and the new cookies go out with the response, before any page reads them. This only refreshes; it does
 *    not decide who may see what. Pages and actions check that through src/lib/auth/session.ts, and the database
 *    through row level security.
 */
export async function proxy(request: NextRequest) {
  if (!(await pageExists(request.nextUrl.pathname))) return NextResponse.rewrite(new URL(NOT_FOUND, request.url));
  return refreshSession(request);
}

export const config = {
  matcher: [
    // Pages only: skip Next's own files, API routes and static assets (artwork images, 3D models, sounds).
    "/((?!_next/static|_next/image|api/|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|glb|gltf|bin|mp3|ogg|wav|json)$).*)",
  ],
};

const NOT_FOUND = "/khong-tim-thay";
const ARTWORK_CODE = /^[a-z0-9]{6}$/;

/**
 * False only for a work page, tour step or public profile whose code does not exist (a profile that is not confirmed
 * or is locked has no page either), and for a work edit page whose code is not a code. Every other path is left to
 * the routes.
 */
async function pageExists(pathname: string): Promise<boolean> {
  // A student's edit page (P2.6): only the code's shape is checked here; whose work it is, the page checks.
  const edit = /^\/account\/artworks\/([^/]+)\/edit$/.exec(pathname);
  if (edit) return ARTWORK_CODE.test(edit[1]);
  // No "." in the id: the works' image files (public/artworks/<code>.webp) are not pages.
  const match = /^\/(artworks|tour|artists)\/([^/.]+)$/.exec(pathname);
  if (!match) return true;
  const [, kind, id] = match;
  if (kind === "artists") return (await getPublicProfile(id)) !== null;
  return kind === "artworks" ? artworkPageExists(id) : tourStepExists(id);
}

async function refreshSession(request: NextRequest) {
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
