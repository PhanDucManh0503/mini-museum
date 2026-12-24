import type { SupabaseClient } from "@supabase/supabase-js";
import { publicImagePaths } from "@/lib/admin/pictures/images";
import { publishPictures } from "@/lib/admin/pictures/publish";
import { deletePublicPictures } from "@/lib/admin/pictures/remove";
import { processPaths } from "@/lib/artworks/process";

/**
 * The public pictures of an account's works on show, when the account is locked or unlocked (P3.5). Locking takes the
 * works off the site, so their pictures are deleted too and old picture links stop working. Unlocking makes the same
 * pictures again from the originals, at the same paths, so the works' rows never change.
 */
type Admin = Pick<SupabaseClient, "from" | "storage">;
type Result = { ok: true } | { ok: false; step: string; error?: { message: string; code?: string } };

type Row = {
  code: string;
  original_path: string | null;
  image_version: number;
  display_path: string | null;
  process_steps: number;
  audio_path: string | null;
};

/** Works remade at the same time: sharp is heavy, and a student may have dozens. */
const AT_ONCE = 3;

async function worksOnShow(supabase: Admin, accountId: string): Promise<{ works: Row[] } | { error: Result }> {
  const { data, error } = await supabase
    .from("artworks")
    .select("code, original_path, image_version, display_path, process_steps, audio_path")
    .eq("owner_id", accountId)
    .eq("status", "approved")
    .overrideTypes<Row[], { merge: false }>();
  if (error) return { error: { ok: false, step: "find the account's works", error } };
  return { works: data ?? [] };
}

export async function withdrawPictures(supabase: Admin, accountId: string): Promise<Result> {
  const found = await worksOnShow(supabase, accountId);
  if ("error" in found) return found.error;
  let failure: Result = { ok: true };
  // One failure does not keep the other works' pictures up.
  for (const work of found.works) {
    const { error } = await deletePublicPictures(supabase, work.code);
    if (error) failure = { ok: false, step: "delete public pictures", error };
  }
  return failure;
}

export async function restorePictures(supabase: Admin, accountId: string): Promise<Result> {
  const found = await worksOnShow(supabase, accountId);
  if ("error" in found) return found.error;
  for (let i = 0; i < found.works.length; i += AT_ONCE) {
    const results = await Promise.all(found.works.slice(i, i + AT_ONCE).map((work) => remake(supabase, work)));
    const failed = results.find((r) => !r.ok);
    if (failed) return failed;
  }
  return { ok: true };
}

async function remake(supabase: Admin, work: Row): Promise<Result> {
  if (!work.original_path || !work.display_path) return { ok: true };
  if (publicImagePaths(work.code, work.image_version).display !== work.display_path) {
    return { ok: false, step: "same picture paths", error: { message: "the work's pictures are at other paths" } };
  }
  return publishPictures(supabase, {
    code: work.code,
    original_path: work.original_path,
    // publishPictures() makes the next version; this is the current one again.
    image_version: work.image_version - 1,
    process: processPaths(work.original_path, work.process_steps),
    voice: work.audio_path,
  });
}
