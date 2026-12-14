import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { UNAVAILABLE_PATH, unavailablePath } from "@/lib/artworks/page-status";
import { artworkPageStatus, tourStepExists } from "@/lib/artworks/repository";
import { getPublicProfile } from "@/lib/profile/public";
import { supabaseConfig } from "@/lib/supabase/server";

/**
 * Runs before every page, for two things:
 *
 * 1. A wrong work code or tour step must answer a real 404, before the page starts streaming: with Cache Components
 *    the page's own notFound() comes after a 200 has been sent (node_modules/next/dist/docs/app/api-reference/
 *    file-conventions/loading.md, "Status codes"). A printed QR code that points nowhere then shows up as a 404 in
 *    logs and search tools. Unknown paths are rewritten to a path no route matches, which renders
 *    src/app/not-found.tsx with a 404. A hidden or removed work's link is rewritten to its notice
 *    (src/app/khong-trung-bay), from the database on every request, so a cached page can never keep showing a work an
 *    admin has just hidden (src/lib/artworks/page-status.ts).
 * 2. Keeps a signed-in person's session fresh: when the access token has expired, Supabase swaps it for a new one
 *    here and the new cookies go out with the response, before any page reads them. This only refreshes; it does
 *    not decide who may see what. Pages and actions check that through src/lib/auth/session.ts, and the database
 *    through row level security.
 */
export async function proxy(request: NextRequest) {
  const page = await pageFor(request.nextUrl.pathname);
  if (page === "not_found") return NextResponse.rewrite(new URL(NOT_FOUND, request.url));
  if (page !== "ok") {
    // Same search (an RSC request's own parameter included): only the route changes, the visitor's URL stays.
    const url = request.nextUrl.clone();
    url.pathname = page.rewrite;
    return NextResponse.rewrite(url);
  }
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

type Page = "ok" | "not_found" | { rewrite: string };

/**
 * "not_found" only for a work page, tour step or public profile whose code does not exist (a profile that is not
 * confirmed or is locked has no page either), for a work edit page whose code is not a code, and for the notice pages
 * asked for directly; a hidden or removed work's page is rewritten to its notice. Every other path is left to the
 * routes.
 */
async function pageFor(pathname: string): Promise<Page> {
  if (pathname === UNAVAILABLE_PATH || pathname.startsWith(`${UNAVAILABLE_PATH}/`)) return "not_found";
  // A student's edit page (P2.6): only the code's shape is checked here; whose work it is, the page checks.
  const edit = /^\/account\/artworks\/([^/]+)\/edit$/.exec(pathname);
  if (edit) return ARTWORK_CODE.test(edit[1]) ? "ok" : "not_found";
  // No "." in the id: the works' image files (public/artworks/<code>.webp) are not pages.
  const match = /^\/(artworks|tour|artists)\/([^/.]+)$/.exec(pathname);
  if (!match) return "ok";
  const [, kind, id] = match;
  if (kind === "artists") return (await getPublicProfile(id)) !== null ? "ok" : "not_found";
  if (kind === "tour") return (await tourStepExists(id)) ? "ok" : "not_found";
  const status = await artworkPageStatus(id);
  if (status === null) return "not_found";
  return status === "approved" ? "ok" : { rewrite: unavailablePath(status) };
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
