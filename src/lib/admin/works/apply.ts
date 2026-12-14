import type { SupabaseClient } from "@supabase/supabase-js";
import { PUBLIC_BUCKET } from "@/lib/artworks/published";
import { listFiles } from "@/lib/supabase/storage";
import { publishPictures } from "@/lib/admin/pictures/publish";
import { processPaths } from "@/lib/artworks/process";
import type { WorkOp } from "./form";

/**
 * Carries out an admin's change to a posted work (P3.4), as that admin (docs/IMAGE-STORAGE.md, "Vòng đời"):
 * - hide or remove: the database takes the work off the exhibition first, then its public pictures are deleted, so
 *   their old links stop working. A picture that fails to go is logged: nothing links to it any more.
 * - show again: new public pictures from the original (the next version), then the database records them; if making
 *   them fails, the work stays hidden and the admin can press again.
 * - edit: the details only, never the code, owner or pictures.
 */
export type WorkResult =
  | { ok: true; code: string }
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
      await deletePictures(supabase, code);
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
      if (!published.ok) return failed(published.step, published.error);
      const { data: code, error: showError } = await supabase.rpc("admin_set_artwork_status", {
        artwork_id: op.artworkId,
        new_status: "approved",
        ...published.pictures,
      });
      if (showError || typeof code !== "string") return refusal("show", showError);
      return { ok: true, code };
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

/** Every version of a work's public pictures. */
async function deletePictures(supabase: Pick<SupabaseClient, "storage">, code: string) {
  const listed = await listFiles(supabase, PUBLIC_BUCKET, code);
  const error = "error" in listed ? listed.error : (await removeAll(supabase, listed.files)).error;
  if (error) console.error("[works] public pictures left behind", error.message);
}

async function removeAll(supabase: Pick<SupabaseClient, "storage">, files: string[]) {
  if (files.length === 0) return { error: null };
  return supabase.storage.from(PUBLIC_BUCKET).remove(files);
}

function refusal(step: string, error: { code?: string; message: string } | null): WorkResult {
  if (error?.code === "42501") return { ok: false, reason: "not_allowed" };
  if (error?.code === "P0002") return { ok: false, reason: "stale" };
  return failed(step, error);
}

function failed(step: string, error?: { message: string; code?: string } | null): WorkResult {
  return { ok: false, reason: "failed", step, error: error ? `${error.code ?? ""} ${error.message}`.trim() : undefined };
}
