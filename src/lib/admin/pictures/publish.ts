import type { SupabaseClient } from "@supabase/supabase-js";
import { PUBLIC_BUCKET } from "@/lib/artworks/published";
import { publicProcessPath } from "@/lib/artworks/process";
import { makeProcessImage, makePublicImages, publicImagePaths } from "./images";

/**
 * The public pictures of a work, made from its original and saved as the next version (docs/IMAGE-STORAGE.md): when
 * an admin approves it (P3.3) or shows it again after hiding it (P3.4). Runs as the admin; the storage policies in
 * supabase/schema.sql let only admins read originals and write the public bucket. The work's process photos (QV.4),
 * if it has some, are published with them, at the picture's size.
 */
export type Pictures = { version: number; display_path: string; texture_path: string; share_path: string };

type Admin = Pick<SupabaseClient, "storage">;

export async function publishPictures(
  supabase: Admin,
  work: { code: string; original_path: string; image_version: number; process_paths?: string[] | null },
): Promise<{ ok: true; pictures: Pictures } | { ok: false; step: string; error?: { message: string; code?: string } }> {
  const { data: file, error: downloadError } = await supabase.storage.from("originals").download(work.original_path);
  if (downloadError || !file) return { ok: false, step: "download original", error: downloadError ?? undefined };
  let images;
  try {
    images = await makePublicImages(new Uint8Array(await file.arrayBuffer()));
  } catch (e) {
    return { ok: false, step: "make pictures", error: { message: e instanceof Error ? e.message : String(e) } };
  }

  const version = work.image_version + 1;
  const paths = publicImagePaths(work.code, version);
  const files = [
    { path: paths.display, body: images.display, contentType: "image/webp" },
    { path: paths.texture, body: images.texture, contentType: "image/webp" },
    { path: paths.share, body: images.share, contentType: "image/jpeg" },
  ];
  for (const [i, framePath] of (work.process_paths ?? []).entries()) {
    const { data: frame, error } = await supabase.storage.from("originals").download(framePath);
    if (error || !frame) return { ok: false, step: "download process photo", error: error ?? undefined };
    try {
      const body = await makeProcessImage(new Uint8Array(await frame.arrayBuffer()), images.width, images.height);
      files.push({ path: publicProcessPath(paths.display, i + 1), body, contentType: "image/webp" });
    } catch (e) {
      return { ok: false, step: "make process photo", error: { message: e instanceof Error ? e.message : String(e) } };
    }
  }
  for (const f of files) {
    // A version's files never change, so browsers and CDNs may keep them for a year. upsert: a retry after a failure
    // half-way writes the same version again.
    const { error } = await supabase.storage
      .from(PUBLIC_BUCKET)
      .upload(f.path, f.body, { contentType: f.contentType, cacheControl: "31536000", upsert: true });
    if (error) return { ok: false, step: "upload public picture", error };
  }
  const pictures = { version, display_path: paths.display, texture_path: paths.texture, share_path: paths.share };
  return { ok: true, pictures };
}
