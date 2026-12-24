import type { SupabaseClient } from "@supabase/supabase-js";
import { forgetResizedPictures } from "@/lib/artworks/image-cache";
import { PUBLIC_BUCKET } from "@/lib/artworks/published";
import { listFiles } from "@/lib/supabase/storage";

/**
 * Taking public pictures away (docs/IMAGE-STORAGE.md): they exist only while a work is on show. Runs as the admin; the
 * storage policies in supabase/schema.sql let admins delete in the public bucket.
 */
type Storage = Pick<SupabaseClient, "storage">;
type Reader = Pick<SupabaseClient, "storage" | "from">;
type Removal = { error: { message: string } | null };

/** Every version of a work's public pictures (with its process photos and recording), or one folder of them. */
export async function deletePublicPictures(supabase: Storage, folder: string): Promise<Removal> {
  const listed = await listFiles(supabase, PUBLIC_BUCKET, folder);
  if ("error" in listed) return { error: listed.error };
  if (listed.files.length === 0) return { error: null };
  const { error } = await supabase.storage.from(PUBLIC_BUCKET).remove(listed.files);
  if (error) return { error };
  await forgetResizedPictures(listed.files);
  return { error: null };
}

/**
 * Pictures made for a decision that was then not recorded (the work changed, the database did not answer): nobody
 * decided to show them, so they go. Kept when the work is on show with this version or a later one: another admin
 * recorded the same decision first, with files at the same paths. When that cannot be read, nothing is deleted.
 */
export async function dropUnrecorded(supabase: Reader, code: string, version: number): Promise<void> {
  const { data, error } = await supabase
    .from("artworks")
    .select("status, image_version")
    .eq("code", code)
    .maybeSingle<{ status: string; image_version: number }>();
  if (error || !data) return console.error("[pictures] unrecorded pictures not checked", error?.message ?? "no work");
  if (data.status === "approved" && data.image_version >= version) return;
  const removed = await deletePublicPictures(supabase, `${code}/v${version}`);
  if (removed.error) console.error("[pictures] unrecorded pictures left behind", removed.error.message);
}

/**
 * A work put on show while its owner's account is locked: visitors do not see it, so its pictures wait too. Unlocking
 * makes them again (src/lib/admin/accounts/pictures.ts). Answers whether the account is locked, for what the admin is
 * told; an owner that cannot be read counts as not locked.
 */
export async function withholdIfLocked(supabase: Reader, code: string): Promise<boolean> {
  const { data, error } = await supabase
    .from("artworks")
    .select("owner:profiles!owner_id(status)")
    .eq("code", code)
    .maybeSingle<{ owner: { status: string } | null }>();
  if (error) console.error("[pictures] owner not checked", error.message);
  if (data?.owner?.status !== "locked") return false;
  const removed = await deletePublicPictures(supabase, code);
  if (removed.error) console.error("[pictures] a locked account's pictures left behind", removed.error.message);
  return true;
}
