import type { SupabaseClient } from "@supabase/supabase-js";
import { PUBLIC_BUCKET } from "@/lib/artworks/published";
import { makePublicImages, publicImagePaths } from "./images";
import type { Decision } from "./review";

/**
 * Carries out an admin's decision (P3.3) with a Supabase client acting as that admin: the database checks again that
 * they are one (is_admin() in supabase/schema.sql) before it lets them read the original, write the public pictures
 * or change the work.
 *
 * Approving makes the public pictures from the original first, then records the decision; if making them fails, the
 * work stays pending and the admin can press again (docs/IMAGE-STORAGE.md, "Luồng: admin duyệt tranh").
 */
export type DecideResult =
  | { ok: true; code: string }
  | { ok: false; reason: "not_waiting" }
  | { ok: false; reason: "not_admin" }
  | { ok: false; reason: "failed"; step: string; error?: string };

type Admin = Pick<SupabaseClient, "from" | "storage" | "rpc">;

export async function decide(
  supabase: Admin,
  { artworkId, decision, note }: { artworkId: string; decision: Decision; note?: string },
): Promise<DecideResult> {
  let pictures: { version: number; display_path: string; texture_path: string; share_path: string } | null = null;

  if (decision === "approve") {
    const { data: work, error } = await supabase
      .from("artworks")
      .select("code, status, original_path, image_version")
      .eq("id", artworkId)
      .maybeSingle<{ code: string; status: string; original_path: string | null; image_version: number }>();
    if (error) return failed("find work", error);
    if (!work || work.status !== "pending" || !work.original_path) return { ok: false, reason: "not_waiting" };

    const { data: file, error: downloadError } = await supabase.storage.from("originals").download(work.original_path);
    if (downloadError || !file) return failed("download original", downloadError);
    let images;
    try {
      images = await makePublicImages(new Uint8Array(await file.arrayBuffer()));
    } catch (e) {
      return failed("make pictures", { message: e instanceof Error ? e.message : String(e) });
    }

    const version = work.image_version + 1;
    const paths = publicImagePaths(work.code, version);
    const files = [
      { path: paths.display, body: images.display, contentType: "image/webp" },
      { path: paths.texture, body: images.texture, contentType: "image/webp" },
      { path: paths.share, body: images.share, contentType: "image/jpeg" },
    ];
    for (const f of files) {
      // A version's files never change, so browsers and CDNs may keep them for a year. upsert: a retry after a
      // failure half-way writes the same version again.
      const { error: uploadError } = await supabase.storage
        .from(PUBLIC_BUCKET)
        .upload(f.path, f.body, { contentType: f.contentType, cacheControl: "31536000", upsert: true });
      if (uploadError) return failed("upload public picture", uploadError);
    }
    pictures = { version, display_path: paths.display, texture_path: paths.texture, share_path: paths.share };
  }

  const { data: code, error } = await supabase.rpc("review_artwork", {
    artwork_id: artworkId,
    decision,
    note: note ?? null,
    ...pictures,
  });
  if (error?.code === "P0002") return { ok: false, reason: "not_waiting" };
  if (error?.code === "42501") return { ok: false, reason: "not_admin" };
  if (error || typeof code !== "string") return failed("record decision", error);
  return { ok: true, code };
}

function failed(step: string, error?: { message: string; code?: string } | null): DecideResult {
  return { ok: false, reason: "failed", step, error: error ? `${error.code ?? ""} ${error.message}`.trim() : undefined };
}
