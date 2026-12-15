/**
 * Statuses an artworks row can have, as in supabase/schema.sql (owner-status.test.ts keeps them in step). Wider than
 * ArtworkStatusSchema in schema.ts, which describes a work on show (and sample.json): it adds changes_requested (docs/DATABASE.md).
 */
export const ARTWORK_ROW_STATUSES = ["pending", "changes_requested", "approved", "rejected", "hidden", "removed"] as const;
export type ArtworkRowStatus = (typeof ARTWORK_ROW_STATUSES)[number];

/**
 * How each status reads to the student who drew the work (P2.5). The teacher's note (review_note) is shown under it
 * when there is one. `tone` picks the badge colour.
 */
export const OWNER_STATUS: Record<
  ArtworkRowStatus,
  { label: string; detail: string; tone: "wait" | "ok" | "act" | "off" }
> = {
  pending: { label: "Chờ duyệt", detail: "Giáo viên sẽ xem tranh của em sớm.", tone: "wait" },
  changes_requested: {
    label: "Cần sửa",
    detail: "Giáo viên nhờ em sửa một chút trước khi trưng bày.",
    tone: "act",
  },
  approved: { label: "Đã duyệt", detail: "Tranh đang được trưng bày.", tone: "ok" },
  rejected: { label: "Bị từ chối", detail: "Tranh này không được trưng bày.", tone: "off" },
  hidden: { label: "Đang ẩn", detail: "Tranh tạm thời không hiện trong triển lãm.", tone: "off" },
  removed: { label: "Đã gỡ", detail: "Tranh đã được gỡ khỏi triển lãm.", tone: "off" },
};

export function isArtworkRowStatus(value: unknown): value is ArtworkRowStatus {
  return (ARTWORK_ROW_STATUSES as readonly unknown[]).includes(value);
}
