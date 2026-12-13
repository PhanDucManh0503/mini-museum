import type { ArtworkRowStatus } from "./owner-status";

/**
 * How a student takes a work of theirs down (P2.7).
 *
 * - delete: never shown to visitors (pending, changes_requested, rejected), so no link or QR code points to it: the
 *   student deletes it at once, row and files.
 * - request: on show or hidden (approved, hidden): its page and QR code exist, so a teacher takes it down ("Gỡ hẳn",
 *   P3.4), and the old link then shows a notice instead of the drawing.
 * - none: already removed.
 */
export type RemovalKind = "delete" | "request" | "none";

export function removalKind(status: ArtworkRowStatus): RemovalKind {
  switch (status) {
    case "pending":
    case "changes_requested":
    case "rejected":
      return "delete";
    case "approved":
    case "hidden":
      return "request";
    case "removed":
      return "none";
  }
}

/** Statuses the server may delete on the student's word alone. Must match removalKind. */
export const SELF_DELETABLE: readonly ArtworkRowStatus[] = ["pending", "changes_requested", "rejected"];
