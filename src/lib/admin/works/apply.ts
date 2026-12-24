import type { SupabaseClient } from "@supabase/supabase-js";
import { publishPictures } from "@/lib/admin/pictures/publish";
import { deletePublicPictures, dropUnrecorded, withholdIfLocked } from "@/lib/admin/pictures/remove";
import { processPaths } from "@/lib/artworks/process";
import type { WorkOp } from "./form";

/**
 * Carries out an admin's change to a posted work (P3.4), as that admin (docs/IMAGE-STORAGE.md, "Vòng đời"):
 * - hide or remove: the database takes the work off the exhibition first, then its public pictures are deleted, so
 *   their old links stop working. A picture that fails to go is logged: nothing links to it any more. What a removed
 *   work has in the private bucket only the server may delete: ./actions.ts, with the secret key.
 * - show again: new public pictures from the original (the next version), then the database records them; if making
 *   them fails, the work stays hidden and the admin can press again.
 * - edit: the details only, never the code, owner or pictures.
 */
export type WorkResult =
  /** `ownerLocked`: shown again, but the student's account is locked, so visitors do not see it yet. */
  | { ok: true; code: string; ownerLocked?: true }
  | { ok: false; reason: "stale" }
  | { ok: false; reason: "not_allowed" }
  | { ok: false; reason: "failed"; step: string; error?: string };

type Admin = Pick<SupabaseClient, "from" | "storage" | "rpc">;

export async function manageWork(supabase: Admin, op: WorkOp): Promise<WorkResult> {
  switch (op.op) {
    case "hide":
    case "remove": {
      const status = op.op === "hide" ? "hidden" : "removed";
      const { data: code, error } = await supabase.rpc("admin_set_artwork_status", {
        artwork_id: op.artworkId,
        new_status: status,
        note: op.note ?? null,
      });
      if (error || typeof code !== "string") return refusal("set status", error);
      const { error: leftError } = await deletePublicPictures(supabase, code);
      if (leftError) console.error("[works] public pictures left behind", leftError.message);
      return { ok: true, code };
    }
    case "show": {
      const { data: work, error } = await supabase
        .from("artworks")
        .select("code, status, original_path, image_version, process_steps, audio_path")
        .eq("id", op.artworkId)
        .maybeSingle<{
          code: string;
          status: string;
          original_path: string | null;
          image_version: number;
          process_steps: number;
          audio_path: string | null;
        }>();
      if (error) return failed("find work", error);
      if (!work || work.status !== "hidden" || !work.original_path) return { ok: false, reason: "stale" };
      const process = processPaths(work.original_path, work.process_steps);
      const published = await publishPictures(supabase, {
        ...work,
        original_path: work.original_path,
        process,
        voice: work.audio_path,
      });
      if (!published.ok) {
        await dropUnrecorded(supabase, work.code, work.image_version + 1);
        return failed(published.step, published.error);
      }
      const { data: code, error: showError } = await supabase.rpc("admin_set_artwork_status", {
        artwork_id: op.artworkId,
        new_status: "approved",
        ...published.pictures,
      });
      if (showError || typeof code !== "string") {
        await dropUnrecorded(supabase, work.code, published.pictures.version);
        return refusal("show", showError);
      }
      return (await withholdIfLocked(supabase, code)) ? { ok: true, code, ownerLocked: true } : { ok: true, code };
    }
    case "edit": {
      const { data: code, error } = await supabase.rpc("admin_edit_artwork", {
        artwork_id: op.artworkId,
        title: op.title,
        theme: op.theme,
        medium: op.medium ?? null,
        fandom: op.fandom ?? null,
        description: op.description ?? null,
      });
      if (error || typeof code !== "string") return refusal("edit", error);
      return { ok: true, code };
    }
  }
}

function refusal(step: string, error: { code?: string; message: string } | null): WorkResult {
  if (error?.code === "42501") return { ok: false, reason: "not_allowed" };
  if (error?.code === "P0002") return { ok: false, reason: "stale" };
  return failed(step, error);
}

function failed(step: string, error?: { message: string; code?: string } | null): WorkResult {
  return { ok: false, reason: "failed", step, error: error ? `${error.code ?? ""} ${error.message}`.trim() : undefined };
}
