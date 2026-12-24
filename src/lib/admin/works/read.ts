import { readPageOf, type PageSize } from "@/lib/admin/paging";
import { publicImageUrl } from "@/lib/artworks/published";
import type { MediumId } from "@/lib/artworks/mediums";
import type { ThemeId } from "@/lib/artworks/schema";
import { serverSupabase, supabaseConfig } from "@/lib/supabase/server";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Posted works for /admin/artworks (P3.4), read as the signed-in admin. Call after requireAdmin(). */

export const WORK_STATUSES = [
  { id: "approved", label: "Đang triển lãm" },
  { id: "hidden", label: "Đang ẩn" },
  { id: "pending", label: "Chờ duyệt" },
  { id: "changes_requested", label: "Chờ học sinh sửa" },
  { id: "rejected", label: "Bị từ chối" },
  { id: "removed", label: "Đã gỡ" },
] as const;
export type WorkStatus = (typeof WORK_STATUSES)[number]["id"];

/**
 * Works whose student asked to take them down (P2.7) and that are still on show or hidden: the admin removes them with
 * "Gỡ hẳn". Works never shown the student deletes alone, so they never wait here.
 */
export const REMOVAL_VIEW = { id: "xin_go", label: "Học sinh xin gỡ" } as const;
const REMOVABLE: readonly WorkStatus[] = ["approved", "hidden"];

/** The list the page shows: the removal requests first, then one per status. */
export const WORK_VIEWS = [REMOVAL_VIEW, ...WORK_STATUSES] as const;
export type WorkView = (typeof WORK_VIEWS)[number]["id"];

export function parseWorkView(value: unknown): WorkView {
  return WORK_VIEWS.find((s) => s.id === value)?.id ?? "approved";
}

/**
 * A search typed by the admin: titles, and first the work with that code when it looks like one (6 letters or digits).
 * "Furina" does too, so a code nobody has is searched as a title (loadWorks).
 */
export type WorkSearch = { title: string; code?: string };

export function parseWorkSearch(value: unknown): WorkSearch | null {
  if (typeof value !== "string") return null;
  const q = value.normalize("NFC").replace(/\s+/g, " ").trim().slice(0, 120);
  if (!q) return null;
  return /^[a-z0-9]{6}$/i.test(q) ? { title: q, code: q.toLowerCase() } : { title: q };
}

/** `%`, `_` and `\` mean something in a LIKE pattern: typed by the admin they mean themselves. */
export function likePattern(text: string): string {
  return `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

export type AdminWork = {
  id: string;
  code: string;
  title: string;
  theme: ThemeId;
  medium: MediumId | null;
  fandom: string | null;
  description: string | null;
  status: WorkStatus;
  reviewNote: string | null;
  submittedAt: string | null;
  /** When the student asked to take it down; only while it is on show or hidden. */
  removalRequestedAt: string | null;
  artist: { displayName: string; publicCode: string } | null;
  /** For a work with no account (imported from Drive, DB.6): the name it is shown under, e.g. "Ẩn danh". */
  artistName: string | null;
  /** A small picture: the public texture while shown, otherwise a 10-minute link to the original. */
  thumbUrl: string | null;
};

type Row = {
  id: string;
  code: string;
  title: string;
  theme: ThemeId;
  medium: MediumId | null;
  fandom: string | null;
  description: string | null;
  status: WorkStatus;
  review_note: string | null;
  submitted_at: string | null;
  removal_requested_at: string | null;
  original_path: string;
  texture_path: string | null;
  artist_name: string | null;
  owner: { display_name: string; public_code: string; status: string } | null;
};

/** Works per page of the admin list, until the admin picks another size. */
export const WORKS_PAGE_SIZE: PageSize = 20;

/** The removal requests still waiting for an admin, for "Việc cần làm". Null when they cannot be read. */
export async function readRemovalRequests(
  supabase: SupabaseClient | null,
): Promise<{ count: number; oldest: string | null } | null> {
  if (!supabase) return null;
  const { data, count, error } = await supabase
    .from("artworks")
    .select("removal_requested_at", { count: "exact" })
    .not("removal_requested_at", "is", null)
    .in("status", [...REMOVABLE])
    .order("removal_requested_at", { ascending: true })
    .limit(1);
  // Before schema.sql is run again the column is missing: show nothing rather than break the page.
  if (error) {
    console.error("[works] removal requests unreadable", error.message);
    return null;
  }
  return { count: count ?? 0, oldest: data?.[0]?.removal_requested_at ?? null };
}

/**
 * Works of one view, or the one work whose code was searched, in any status (`byCode`); and how many each view has.
 * Statuses newest first; removal requests oldest request first, so the student who waited longest is answered first.
 * `page` is the page the list holds, the last one when a later one was asked for.
 */
export async function loadWorks(
  view: WorkView,
  search: WorkSearch | null,
  page = 1,
  size: PageSize = WORKS_PAGE_SIZE,
): Promise<{ works: AdminWork[]; counts: Record<WorkView, number>; total: number; page: number; byCode: boolean }> {
  const supabase = await serverSupabase();
  const config = supabaseConfig();
  const counts = Object.fromEntries(WORK_VIEWS.map((s) => [s.id, 0])) as Record<WorkView, number>;
  if (!supabase || !config) return { works: [], counts, total: 0, page: 1, byCode: false };

  // Abandoned drafts (no picture yet) are not works; DB.9 cleans them up.
  const posted = () =>
    supabase
      .from("artworks")
      .select(
        "id, code, title, theme, medium, fandom, description, status, review_note, submitted_at, removal_requested_at, " +
          "original_path, texture_path, artist_name, owner:profiles!owner_id(display_name, public_code, status)",
        { count: "exact" },
      )
      .not("original_path", "is", null);
  const withCode = (code: string) =>
    readPageOf<Row>(1, size, (from, to) =>
      posted().eq("code", code).range(from, to).overrideTypes<Row[], { merge: false }>(),
    );
  const ofView = () =>
    readPageOf<Row>(page, size, (from, to) => {
      const removals = view === REMOVAL_VIEW.id;
      let query = posted();
      if (removals) {
        query = query.filter("removal_requested_at", "not.is", null);
        query = query.filter("status", "in", `(${REMOVABLE.join(",")})`);
      } else query = query.eq("status", view);
      if (search) query = query.ilike("title", likePattern(search.title));
      const ordered = removals
        ? query.order("removal_requested_at", { ascending: true })
        : query.order("submitted_at", { ascending: false });
      return ordered.range(from, to).overrideTypes<Row[], { merge: false }>();
    });
  const find = async () => {
    if (search?.code) {
      const coded = await withCode(search.code);
      if (coded.error || coded.data?.length) return { ...coded, byCode: true };
    }
    return { ...(await ofView()), byCode: false };
  };

  const [{ data, error, count, page: shown, byCode }, removalCount, ...countResults] = await Promise.all([
    find(),
    readRemovalRequests(supabase),
    ...WORK_STATUSES.map((s) =>
      supabase
        .from("artworks")
        .select("*", { count: "exact", head: true })
        .eq("status", s.id)
        .not("original_path", "is", null),
    ),
  ]);
  if (error) throw new Error(`Could not read works: ${error.message}`);
  WORK_STATUSES.forEach((s, i) => (counts[s.id] = countResults[i].count ?? 0));
  counts[REMOVAL_VIEW.id] = removalCount?.count ?? 0;
  const rows = data ?? [];

  // Originals of the works not on show, for their thumbnails. A locked account's have no public pictures either.
  const publicTexture = (r: Row) => (r.owner?.status === "locked" ? null : r.texture_path);
  const privatePaths = rows.filter((r) => !publicTexture(r)).map((r) => r.original_path);
  const links = new Map<string, string>();
  if (privatePaths.length > 0) {
    const { data: signed, error: linkError } = await supabase.storage
      .from("originals")
      .createSignedUrls(privatePaths, 600);
    if (linkError) console.error("[works] picture links failed", linkError.message);
    for (const l of signed ?? []) if (!l.error && l.path && l.signedUrl) links.set(l.path, l.signedUrl);
  }

  const thumbOf = (r: Row) => {
    const texture = publicTexture(r);
    return texture ? publicImageUrl(config.url, texture) : (links.get(r.original_path) ?? null);
  };
  const works = rows.map((r) => ({
    id: r.id,
    code: r.code,
    title: r.title,
    theme: r.theme,
    medium: r.medium,
    fandom: r.fandom,
    description: r.description,
    status: r.status,
    reviewNote: r.review_note,
    submittedAt: r.submitted_at,
    removalRequestedAt: REMOVABLE.includes(r.status) ? r.removal_requested_at : null,
    artist: r.owner ? { displayName: r.owner.display_name, publicCode: r.owner.public_code } : null,
    artistName: r.artist_name,
    thumbUrl: thumbOf(r),
  }));
  return { works, counts, total: count ?? works.length, page: shown, byCode };
}
