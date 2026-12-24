import type { PublicArtwork } from "./schema";

/**
 * Works outside the tour, in the order they came: the oldest first, so a work approved today takes the last number and
 * every label already printed keeps its own. Works imported together can share a time; their codes, which never
 * change, then settle it.
 */
export function oldestFirst(a: PublicArtwork, b: PublicArtwork): number {
  return a.createdAt.localeCompare(b.createdAt) || (a.code < b.code ? -1 : a.code > b.code ? 1 : 0);
}
