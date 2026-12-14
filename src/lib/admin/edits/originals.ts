import { adminSupabase } from "@/lib/supabase/admin";
import { ORIGINALS_BUCKET, storeThumbnail } from "@/lib/artworks/posting";
import type { OriginalsChange } from "./apply";

/**
 * The originals bucket's side of an admin's decision on an edit (P2.11; ./apply.ts says what changes). Only the
 * server reads and writes there, with the secret key, so this runs in the Server Action after it has checked the
 * caller is an admin and the database has recorded the decision. Failures are logged, not shown: the decision stands,
 * and a file left behind is used by nothing.
 */
export async function applyOriginalsChange(change: OriginalsChange): Promise<void> {
  if (change.kind === "none") return;
  const admin = adminSupabase();
  if (!admin) {
    console.error("[edits] originals not tidied: SUPABASE_SECRET_KEY is not set");
    return;
  }
  const originals = admin.storage.from(ORIGINALS_BUCKET);
  if (change.kind === "dropped") {
    const { error } = await originals.remove([change.path]);
    if (error) console.error("[edits] refused picture left behind", error.message);
    return;
  }

  // Accepted: the student's small picture (P2.5) follows the new original, then the old original goes.
  const { data: file, error: downloadError } = await originals.download(change.newPath);
  if (downloadError || !file) console.error("[edits] small picture not remade", downloadError?.message ?? "");
  else await storeThumbnail(admin, change.newPath, new Uint8Array(await file.arrayBuffer()));
  const old = [...(change.oldPath === change.newPath ? [] : [change.oldPath]), ...change.oldProcess];
  if (old.length === 0) return;
  const { error } = await originals.remove(old);
  if (error) console.error("[edits] replaced original left behind", error.message);
}
