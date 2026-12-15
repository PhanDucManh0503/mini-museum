/**
 * What a work's link (and printed QR code) opens, decided on every request by src/proxy.ts from the database, never
 * from a cache: a work on display opens its page; a hidden or removed one opens the notice under UNAVAILABLE_PATH.
 *
 * Why not leave it to the cached page: Next stamps a cached page with the time its render finished. A render that
 * read the work while it was still on display, and finished just after an admin hid it, is then kept as fresh, and
 * the hidden work stayed on its link until the cache ran out (hours). The notice pages read no data, so nothing
 * stale can end up in them.
 */

export type PageStatus = "approved" | "hidden" | "removed";
export type UnavailableReason = Exclude<PageStatus, "approved">;

/**
 * The notice pages: src/app/(site)/khong-trung-bay/[reason]. Reached only through the proxy; asked for directly, a
 * 404.
 */
export const UNAVAILABLE_PATH = "/khong-trung-bay";
export const UNAVAILABLE_REASONS: readonly UnavailableReason[] = ["hidden", "removed"];

/** A work status as its page sees it: waiting, refused or unknown works have no page. */
export function toPageStatus(status: string | null | undefined): PageStatus | null {
  return status === "approved" || status === "hidden" || status === "removed" ? status : null;
}

export function isUnavailableReason(value: string): value is UnavailableReason {
  return (UNAVAILABLE_REASONS as readonly string[]).includes(value);
}

export function unavailablePath(reason: UnavailableReason): string {
  return `${UNAVAILABLE_PATH}/${reason}`;
}
