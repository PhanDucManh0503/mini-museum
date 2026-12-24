import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { UNAVAILABLE_PATH, unavailablePath } from "@/lib/artworks/page-status";
import { artworkPageStatus, tourStepExists } from "@/lib/artworks/repository";
import { SectionIdSchema } from "@/lib/artworks/sections";
import {
  ADMIN_SEEN_COOKIE,
  ADMIN_SEEN_MAX_AGE_S,
  adminSessionEnd,
  expiredLogin,
  lastSeen,
  seenCookie,
  sessionIdOf,
  signedInAt,
} from "@/lib/auth/admin-session";
import { isAdmin } from "@/lib/auth/roles";
import { getPublicProfile } from "@/lib/profile/public";
import { supabaseConfig } from "@/lib/supabase/server";

/**
 * Runs before every page, for four things:
 *
 * 1. A wrong work code or tour step must answer a real 404, before the page starts streaming: with Cache Components
 *    the page's own notFound() comes after a 200 has been sent (node_modules/next/dist/docs/app/api-reference/
 *    file-conventions/loading.md, "Status codes"). A printed QR code that points nowhere then shows up as a 404 in
 *    logs and search tools. Unknown paths are rewritten to a path no route matches, which renders
 *    src/app/not-found.tsx with a 404. A hidden or removed work's link is rewritten to its notice
 *    (src/app/(site)/khong-trung-bay), from the database on every request, so a cached page can never keep showing a
 *    work an admin has just hidden (src/lib/artworks/page-status.ts).
 * 2. Keeps a signed-in person's session fresh: when the access token has expired, Supabase swaps it for a new one
 *    here and the new cookies go out with the response, before any page reads them.
 * 3. Keeps the admin area (/admin) to active admins: a signed-out visitor goes to sign in, anyone else gets the same
 *    real 404 as a wrong address, before the admin frame renders, so its menu never reaches them. Pages and actions
 *    check again (src/lib/admin/access.ts), and the database a third time through row level security. A section's
 *    page (/admin/themes/<id>) answers the same 404 for a section that does not exist. An admin's session ends after
 *    2 hours without use or 8 hours from signing in (src/lib/auth/admin-session.ts): signed out, back to sign in.
 * 4. The sample exhibition's own files (public/artworks) answer only on a copy without a database. The live site shows
 *    pictures from storage, and a work imported from the sample and since hidden or removed must not stay open here.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (SAMPLE_FILE.test(pathname)) {
    return supabaseConfig() ? new NextResponse(null, { status: 404 }) : NextResponse.next();
  }
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return adminOnly(request);
  const page = await pageFor(pathname).catch((error: unknown): Page => {
    // The database did not answer. Left to the page: a cached one still opens, and any other shows the site's error
    // page (src/app/(site)/error.tsx). Thrown here, a scanned QR code would get a bare "Internal Server Error".
    console.error(JSON.stringify({ proxy: "lookup_failed", error: error instanceof Error ? error.message : String(error) }));
    return "ok";
  });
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
    // Paths with an id at the end, whatever it ends in: "/artworks/abc123.png", "/admin/themes/x.png". The first also
    // covers the sample's pictures (4 above).
    "/(artworks|tour|artists|admin)/(.*\\..*)",
  ],
};

const NOT_FOUND = "/khong-tim-thay";
/** Pictures, by their type: "/artworks/abc123." with a stray full stop is a mistyped link, not a file. */
const SAMPLE_FILE = /^\/artworks\/.+\.(?:webp|jpg)$/;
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
  const match = /^\/(artworks|tour|artists)\/([^/]+)$/.exec(pathname);
  if (!match) return "ok";
  const [, kind, id] = match;
  if (kind === "artists") return (await getPublicProfile(id)) !== null ? "ok" : "not_found";
  if (kind === "tour") return (await tourStepExists(id)) ? "ok" : "not_found";
  const status = await artworkPageStatus(id);
  if (status === null) return "not_found";
  return status === "approved" ? "ok" : { rewrite: unavailablePath(status) };
}

/** Section 3: signed-out visitors to /login, signed-in people who are not active admins to the 404. */
async function adminOnly(request: NextRequest) {
  // No accounts on this copy (a fresh clone, CI's plain e2e): the pages send visitors to /login themselves.
  if (!supabaseConfig()) return NextResponse.next();
  const { pathname } = request.nextUrl;
  const toLogin = () => NextResponse.redirect(new URL(`/login?next=${encodeURIComponent(pathname)}`, request.url));
  if (!hasSessionCookie(request)) return toLogin();

  const session = sessionClient(request);
  if (!session) return NextResponse.next();
  const { data } = await session.supabase.auth.getClaims();
  const userId = data?.claims.sub;
  if (!userId) return toLogin();
  // The person's own row, which row level security lets them read.
  const { data: profile } = await session.supabase
    .from("profiles")
    .select("role, status")
    .eq("id", userId)
    .maybeSingle();
  if (isAdmin(profile) && (await adminPageExists(session.supabase, pathname))) {
    return adminSession(request, session, data!.claims);
  }
  const notFound = NextResponse.rewrite(new URL(NOT_FOUND, request.url));
  for (const cookie of session.response().cookies.getAll()) notFound.cookies.set(cookie);
  return notFound;
}

/**
 * Whether an admin page with an id in its path has something to show: /admin/themes/<id> only for a section that
 * exists (DB.12). Other admin paths are left to the routes.
 */
async function adminPageExists(supabase: SupabaseClient, pathname: string): Promise<boolean> {
  const section = /^\/admin\/themes\/([^/]+)\/?$/.exec(pathname)?.[1];
  if (section === undefined) return true;
  if (!SectionIdSchema.safeParse(section).success) return false;
  const { data, error } = await supabase.from("themes").select("id").eq("id", section).maybeSingle();
  // A failed read is left to the page, which says so.
  return Boolean(error) || data !== null;
}

/**
 * An admin's request: when their session is over, signs them out and sends them to sign in again; otherwise notes
 * this use. A Server Action's request is let through either way: currentAdmin() refuses it and signs out, and the
 * page follows its redirect (a redirect here would answer the action's fetch with the sign-in page).
 */
async function adminSession(
  request: NextRequest,
  session: NonNullable<ReturnType<typeof sessionClient>>,
  claims: { amr?: unknown; session_id?: unknown },
) {
  const now = Date.now();
  const id = sessionIdOf(claims);
  const end = adminSessionEnd({
    signedIn: signedInAt(claims),
    seen: lastSeen(request.cookies.get(ADMIN_SEEN_COOKIE)?.value, id),
    now,
  });
  const action = request.headers.has("next-action");
  if (end && action) return session.response();
  if (end) {
    // Ends this session at Supabase too, and clears its cookies (setAll writes them on session.response()).
    await session.supabase.auth.signOut({ scope: "local" });
    const login = NextResponse.redirect(new URL(expiredLogin(request.nextUrl.pathname), request.url));
    for (const cookie of session.response().cookies.getAll()) login.cookies.set(cookie);
    login.cookies.delete(ADMIN_SEEN_COOKIE);
    return login;
  }
  const response = session.response();
  response.cookies.set(ADMIN_SEEN_COOKIE, seenCookie(id, now), {
    httpOnly: true,
    sameSite: "lax",
    secure: request.nextUrl.protocol === "https:",
    path: "/",
    maxAge: ADMIN_SEEN_MAX_AGE_S,
  });
  return response;
}

/** Visitors who never signed in carry no Supabase cookie. */
function hasSessionCookie(request: NextRequest): boolean {
  return request.cookies.getAll().some((c) => c.name.startsWith("sb-"));
}

/**
 * A Supabase client on this request's cookies. Reading the session refreshes it when needed; the fresh cookies go on
 * the request (for the page) and on response() (for the browser).
 */
function sessionClient(request: NextRequest) {
  const config = supabaseConfig();
  if (!config) return null;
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
  return { supabase, response: () => response };
}

async function refreshSession(request: NextRequest) {
  // Visitors who never signed in carry no Supabase cookie: let them through without calling Supabase.
  if (!hasSessionCookie(request)) return NextResponse.next();
  const session = sessionClient(request);
  if (!session) return NextResponse.next();
  // Loads the session from the cookies and refreshes it if needed; setAll above writes the result.
  await session.supabase.auth.getClaims();
  return session.response();
}
