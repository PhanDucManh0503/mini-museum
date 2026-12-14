import type { SupabaseClient } from "@supabase/supabase-js";
import { publicProcessPath } from "@/lib/artworks/process";
import { PUBLIC_BUCKET } from "@/lib/artworks/published";
import { publicVoicePath, voiceContentType } from "@/lib/artworks/voice";
import { makeProcessImage, makePublicImages, publicImagePaths } from "./images";

/**
 * The public pictures of a work, made from its original and saved as the next version (docs/IMAGE-STORAGE.md): when
 * an admin approves it (P3.3) or shows it again after hiding it (P3.4). Runs as the admin; the storage policies in
 * supabase/schema.sql let only admins read originals and write the public bucket. The drawing-process photos in
 * `process` (QV.4, originals bucket paths, in order) go in the same version folder, at paths the public pages work out
 * from the display picture's (src/lib/artworks/process.ts), so nothing else needs storing. So does the student's own
 * recording in `voice` (3D.7, an originals bucket path), copied as it is: the server checked it when it was sent.
 */
export type Pictures = { version: number; display_path: string; texture_path: string; share_path: string };

type Admin = Pick<SupabaseClient, "storage">;

export async function publishPictures(
  supabase: Admin,
  work: { code: string; original_path: string; image_version: number; process?: string[]; voice?: string | null },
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
  for (const f of files) {
    // A version's files never change, so browsers and CDNs may keep them for a year. upsert: a retry after a failure
    // half-way writes the same version again.
    const { error } = await supabase.storage
      .from(PUBLIC_BUCKET)
      .upload(f.path, f.body, { contentType: f.contentType, cacheControl: "31536000", upsert: true });
    if (error) return { ok: false, step: "upload public picture", error };
  }
  const process = work.process ?? [];
  for (let i = 0; i < process.length; i++) {
    const { data: photo, error: photoError } = await supabase.storage.from("originals").download(process[i]);
    if (photoError || !photo) return { ok: false, step: "download process photo", error: photoError ?? undefined };
    let body;
    try {
      body = await makeProcessImage(new Uint8Array(await photo.arrayBuffer()));
    } catch (e) {
      return { ok: false, step: "make process photo", error: { message: e instanceof Error ? e.message : String(e) } };
    }
    const { error } = await supabase.storage
      .from(PUBLIC_BUCKET)
      .upload(publicProcessPath(work.code, version, i + 1), body, {
        contentType: "image/webp",
        cacheControl: "31536000",
        upsert: true,
      });
    if (error) return { ok: false, step: "upload process photo", error };
  }
  if (work.voice) {
    const contentType = voiceContentType(work.voice);
    if (!contentType) return { ok: false, step: "recording type", error: { message: work.voice } };
    const { data: recording, error: recordingError } = await supabase.storage.from("originals").download(work.voice);
    if (recordingError || !recording) return { ok: false, step: "download recording", error: recordingError ?? undefined };
    const { error } = await supabase.storage
      .from(PUBLIC_BUCKET)
      .upload(publicVoicePath(work.code, version, work.voice), recording, {
        contentType,
        cacheControl: "31536000",
        upsert: true,
      });
    if (error) return { ok: false, step: "upload recording", error };
  }
  const pictures = { version, display_path: paths.display, texture_path: paths.texture, share_path: paths.share };
  return { ok: true, pictures };
}
