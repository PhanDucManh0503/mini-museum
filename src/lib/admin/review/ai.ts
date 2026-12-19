import type { SupabaseClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { z } from "zod";
import type { AiProvider, ArtworkCheck, ArtworkSuggestion, CheckInput } from "@/lib/ai";
import { MEDIUMS, type MediumId } from "@/lib/artworks/schema";
import { SectionIdSchema } from "@/lib/artworks/sections";

/**
 * AI help for the review queue (P4.3): a look at each waiting work saying whether an admin should check it closely,
 * and why; and at the new picture of each waiting edit of a work on show (P2.11). It only suggests: the admin still
 * decides, and nothing is approved or refused by it. Results are kept in artwork_checks (supabase/schema.sql), one per
 * work and picture, so each picture costs one call.
 */

/** What the queue shows from one look. */
export type AiNote =
  | { state: "flagged"; reason?: string; suggestion?: ArtworkSuggestion }
  | { state: "fine"; suggestion?: ArtworkSuggestion }
  /** The model's safety check would not look at it: as worth a close look as a flag. */
  | { state: "refused" }
  /** The answer could not be used. */
  | { state: "unusable" };

/** The same size the upload check and `npm run ai:eval` send: enough to judge, and cheap. */
export const REVIEW_IMAGE_SIDE = 1024;

/**
 * `key` names what is looked at, for the per-work limit: a waiting work, or a waiting edit of one (`edit:` + id). The
 * caller adds the sections to offer (all of them: an admin may file a work anywhere).
 */
export type ReviewChecker = (
  key: string,
  input: Omit<CheckInput, "sections">,
) => Promise<{ provider: AiProvider; result: ArtworkCheck } | null>;

export type ReviewCheckResult =
  | { ok: true; note: AiNote }
  /** stale: no longer waiting with that picture; no_picture: the original could not be read; unavailable: AI off,
   * over its limits, or the call failed (nothing saved, so the next visit tries again). */
  | { ok: false; reason: "stale" | "no_picture" | "unavailable" };

const SuggestionSchema = z.object({
  // A section deleted since keeps its id: the note shows the id.
  theme: SectionIdSchema,
  medium: z.enum(MEDIUMS.map((m) => m.id) as [MediumId, ...MediumId[]]).optional(),
  title: z.string(),
  fandom: z.string().optional(),
});

type CheckRow = {
  artwork_id: string;
  original_path: string;
  outcome: "ok" | "refused" | "unusable";
  needs_review: boolean | null;
  reason: string | null;
  suggestion: unknown;
};

/** A stored look, as the queue shows it. */
export function noteOf(row: Omit<CheckRow, "artwork_id" | "original_path">): AiNote {
  if (row.outcome !== "ok") return { state: row.outcome };
  const parsed = SuggestionSchema.safeParse(row.suggestion);
  const suggestion = parsed.success ? parsed.data : undefined;
  if (!row.needs_review) return { state: "fine", suggestion };
  return { state: "flagged", reason: row.reason ?? undefined, suggestion };
}

/** The stored looks at these works, for the pictures they are waiting with now. Read as the signed-in admin. */
export async function loadNotes(
  supabase: SupabaseClient,
  works: { id: string; originalPath: string }[],
): Promise<Map<string, AiNote>> {
  if (works.length === 0) return new Map();
  const { data, error } = await supabase
    .from("artwork_checks")
    .select("artwork_id, original_path, outcome, needs_review, reason, suggestion")
    .in(
      "artwork_id",
      works.map((w) => w.id),
    )
    .overrideTypes<CheckRow[], { merge: false }>();
  // Missing table (schema.sql not run again yet) or a failed read: the queue works without AI notes.
  if (error) {
    console.error("[ai-review] could not read checks", error.message);
    return new Map();
  }
  const pathOf = new Map(works.map((w) => [w.id, w.originalPath]));
  return new Map(
    (data ?? []).filter((r) => pathOf.get(r.artwork_id) === r.original_path).map((r) => [r.artwork_id, noteOf(r)]),
  );
}

type WorkRow = { status: string; title: string; description: string | null; original_path: string | null };
type EditRow = { title: string; description: string | null; original_path: string | null };

/** What an admin is to decide on for this work now: the work waiting for review, or the waiting edit's new picture. */
export async function reviewTarget(
  supabase: Pick<SupabaseClient, "from">,
  artworkId: string,
): Promise<{ key: string; title: string; description: string | null; originalPath: string } | null> {
  const { data: work, error } = await supabase
    .from("artworks")
    .select("status, title, description, original_path")
    .eq("id", artworkId)
    .maybeSingle<WorkRow>();
  if (error) console.error("[ai-review] could not read the work", error.message);
  if (work?.status === "pending" && work.original_path) {
    return { key: artworkId, title: work.title, description: work.description, originalPath: work.original_path };
  }
  if (work?.status !== "approved") return null;
  const { data: edit, error: editError } = await supabase
    .from("artwork_edits")
    .select("title, description, original_path")
    .eq("artwork_id", artworkId)
    .eq("status", "pending")
    .maybeSingle<EditRow>();
  if (editError) console.error("[ai-review] could not read the edit", editError.message);
  // An edit that keeps the picture has nothing new for the AI to look at.
  if (!edit?.original_path) return null;
  return { key: `edit:${artworkId}`, title: edit.title, description: edit.description, originalPath: edit.original_path };
}

/** Looks at one waiting work, or waiting edit, with the AI and keeps the result. `supabase` is the admin's session. */
export async function runReviewCheck(
  supabase: SupabaseClient,
  artworkId: string,
  check: ReviewChecker,
): Promise<ReviewCheckResult> {
  const work = await reviewTarget(supabase, artworkId);
  if (!work) return { ok: false, reason: "stale" };
  const { originalPath } = work;

  const { data: file, error: downloadError } = await supabase.storage.from("originals").download(originalPath);
  if (downloadError || !file) {
    console.error("[ai-review] could not read the original", downloadError?.message);
    return { ok: false, reason: "no_picture" };
  }
  let image: string;
  try {
    const small = await sharp(new Uint8Array(await file.arrayBuffer()))
      .rotate()
      .resize({ width: REVIEW_IMAGE_SIDE, height: REVIEW_IMAGE_SIDE, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
    image = small.toString("base64");
  } catch (e) {
    console.error("[ai-review] could not open the original", String(e));
    return { ok: false, reason: "no_picture" };
  }

  const looked = await check(work.key, {
    image: { data: image, mediaType: "image/webp" },
    title: work.title,
    description: work.description ?? undefined,
  });
  if (!looked) return { ok: false, reason: "unavailable" };
  const { provider, result } = looked;

  const row = result.ok
    ? {
        outcome: "ok" as const,
        needs_review: result.flag.needsReview,
        reason: result.flag.reason ?? null,
        suggestion: result.suggestion,
      }
    : { outcome: result.error, needs_review: null, reason: null, suggestion: null };
  const { error: saveError } = await supabase.rpc("admin_save_artwork_check", {
    artwork_id: artworkId,
    original_path: originalPath,
    ...row,
    provider,
    cost_usd: result.costUsd,
  });
  if (saveError?.code === "P0002") return { ok: false, reason: "stale" };
  // Not kept (e.g. schema.sql not run again yet): still show it; the next visit asks again, within the AI limits.
  if (saveError) console.error("[ai-review] could not save the check", saveError.message);
  return { ok: true, note: noteOf(row) };
}
