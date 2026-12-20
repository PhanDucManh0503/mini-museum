/**
 * How long an admin stays signed in (P3.15): 2 hours without using the admin area, and 8 hours from signing in at
 * most, so a laptop left open in a staff room does not keep the admin area open for anyone. Students are not timed
 * out: they post from their own phones, and signing in again in the middle of posting a drawing would lose it.
 *
 * Signing in comes from the access token's `amr` claim, which keeps the sign-in time when the token is refreshed. The
 * last use is a cookie (ADMIN_SEEN_COOKIE) that src/proxy.ts stamps on every admin request: the session's id and a
 * time, nothing about the person. The id makes a cookie left by an earlier session (an admin who signed out, then
 * someone signing in on the same browser) count for nothing.
 */
export const ADMIN_IDLE_MS = 2 * 60 * 60 * 1000;
export const ADMIN_MAX_MS = 8 * 60 * 60 * 1000;
export const ADMIN_SEEN_COOKIE = "mm-admin-seen";
/** Longer than any session, so a session left alone past 8 hours still finds its last use. */
export const ADMIN_SEEN_MAX_AGE_S = 30 * 24 * 60 * 60;

/** Why an admin's session is over, or null while it is not. */
export type AdminSessionEnd = "idle" | "too_long" | null;

/**
 * When the person signed in, in milliseconds, from the token's claims: the latest `amr` entry's time (seconds). Null
 * when the token does not say (an `amr` of plain method names): then only the idle limit applies.
 */
export function signedInAt(claims: { amr?: unknown } | null | undefined): number | null {
  const amr = claims?.amr;
  if (!Array.isArray(amr)) return null;
  const times = amr
    .map((entry) => (entry && typeof entry === "object" ? (entry as { timestamp?: unknown }).timestamp : undefined))
    .filter((t): t is number => typeof t === "number" && Number.isFinite(t) && t > 0);
  return times.length > 0 ? Math.max(...times) * 1000 : null;
}

/** The session's id in the token's claims ("" when there is none). */
export function sessionIdOf(claims: { session_id?: unknown } | null | undefined): string {
  const id = claims?.session_id;
  return typeof id === "string" && /^[\w-]{1,64}$/.test(id) ? id : "";
}

/** The cookie's value for a use of session `sessionId` at `now`. */
export function seenCookie(sessionId: string, now: number): string {
  return `${sessionId}.${now}`;
}

/** The last use of session `sessionId` the cookie holds (milliseconds); null for none, another session's or garbage. */
export function lastSeen(cookie: string | undefined, sessionId: string): number | null {
  const match = cookie ? /^([\w-]{0,64})\.(\d{1,15})$/.exec(cookie) : null;
  if (!match || match[1] !== sessionId) return null;
  return Number(match[2]);
}

/**
 * Whether an admin's session is over at `now`. No last use yet (the first admin page after signing in) counts as
 * now. A sign-in or last use in the future (a clock set wrong) is not held against them.
 */
export function adminSessionEnd({
  signedIn,
  seen,
  now,
}: {
  signedIn: number | null;
  seen: number | null;
  now: number;
}): AdminSessionEnd {
  if (signedIn !== null && now - signedIn > ADMIN_MAX_MS) return "too_long";
  if (seen !== null && now - seen > ADMIN_IDLE_MS) return "idle";
  return null;
}

/** Where an admin goes when their session is over: to sign in again, then back to `path`. */
export function expiredLogin(path: string): string {
  return `/login?next=${encodeURIComponent(path)}&error=expired`;
}

/** The admin page a request came from (its Referer), /admin when it is not one. */
export function adminPathOf(referer: string | null): string {
  try {
    const path = referer ? new URL(referer).pathname : "";
    return path === "/admin" || path.startsWith("/admin/") ? path : "/admin";
  } catch {
    return "/admin";
  }
}
