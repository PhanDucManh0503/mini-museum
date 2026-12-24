import type { SupabaseClient } from "@supabase/supabase-js";
import { publishPictures, type Pictures } from "@/lib/admin/pictures/publish";
import { dropUnrecorded, withholdIfLocked } from "@/lib/admin/pictures/remove";
import { processPaths } from "@/lib/artworks/process";
import type { Decision } from "./form";

/**
 * Carries out an admin's decision (P3.3) with a Supabase client acting as that admin: the database checks again that
 * they are one (is_admin() in supabase/schema.sql) before it lets them read the original, write the public pictures
 * or change the work.
 *
 * Approving makes the public pictures from the original first, then records the decision; if making them fails, the
 * work stays pending and the admin can press again (docs/IMAGE-STORAGE.md, "Luồng: admin duyệt tranh"). Pictures of
 * an approval that was not recorded are deleted.
 */
export type DecideResult =
  /** `ownerLocked`: approved, but the student's account is locked, so visitors do not see it yet. */
  | { ok: true; code: string; ownerLocked?: true }
  | { ok: false; reason: "not_waiting" }
  /** The student changed the work after the admin's page was made. */
  | { ok: false; reason: "changed" }
  | { ok: false; reason: "not_admin" }
  | { ok: false; reason: "failed"; step: string; error?: string };

type Admin = Pick<SupabaseClient, "from" | "storage" | "rpc">;

export async function decide(
  supabase: Admin,
  { artworkId, seen, decision, note }: { artworkId: string; seen: string; decision: Decision; note?: string },
): Promise<DecideResult> {
  let pictures: Pictures | null = null;
  let drop = async () => {};

  if (decision === "approve") {
    const { data: work, error } = await supabase
      .from("artworks")
      .select("code, status, edited_at, original_path, image_version, process_steps, audio_path")
      .eq("id", artworkId)
      .maybeSingle<{
        code: string;
        status: string;
        edited_at: string;
        original_path: string | null;
        image_version: number;
        process_steps: number;
        audio_path: string | null;
      }>();
    if (error) return failed("find work", error);
    if (!work || work.status !== "pending" || !work.original_path) return { ok: false, reason: "not_waiting" };
    // Changed since the admin's page was made: nothing is published. The database checks again when it records the
    // decision, for a change made while the pictures below are being made.
    if (Date.parse(work.edited_at) !== Date.parse(seen)) return { ok: false, reason: "changed" };

    const { code, image_version } = work;
    drop = () => dropUnrecorded(supabase, code, image_version + 1);
    const process = processPaths(work.original_path, work.process_steps);
    const published = await publishPictures(supabase, {
      ...work,
      original_path: work.original_path,
      process,
      voice: work.audio_path,
    });
    if (!published.ok) {
      await drop();
      return failed(published.step, published.error);
    }
    pictures = published.pictures;
  }

  const { data: code, error } = await supabase.rpc("review_artwork", {
    artwork_id: artworkId,
    decision,
    note: note ?? null,
    ...pictures,
    seen_edited_at: seen,
  });
  if (error || typeof code !== "string") await drop();
  if (error?.code === "P0002") return { ok: false, reason: "not_waiting" };
  if (error?.code === "P0004") return { ok: false, reason: "changed" };
  if (error?.code === "42501") return { ok: false, reason: "not_admin" };
  if (error || typeof code !== "string") return failed("record decision", error);
  if (pictures && (await withholdIfLocked(supabase, code))) return { ok: true, code, ownerLocked: true };
  return { ok: true, code };
}

function failed(step: string, error?: { message: string; code?: string } | null): DecideResult {
  return { ok: false, reason: "failed", step, error: error ? `${error.code ?? ""} ${error.message}`.trim() : undefined };
}
