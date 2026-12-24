import { dangerouslyDeleteBySrcImage } from "@vercel/functions";
import { publicImageUrl } from "./published";

/** Paths per call: a small batch, so one long list never fails whole. */
const BATCH = 16;

/**
 * Forgets the resized copies Vercel keeps of public pictures (next/image, up to a month: next.config.ts) once the
 * pictures themselves are deleted; otherwise a work taken down could still be seen at an old /_next/image link.
 * `paths` are in the public bucket. Outside Vercel there is nothing to forget and the call does nothing. A failure is
 * logged only: the work is off the site either way, and the copy goes when its month is over.
 */
export async function forgetResizedPictures(paths: string[]): Promise<void> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!supabaseUrl) return;
  const pictures = paths.filter((p) => /\.(webp|jpg)$/.test(p)).map((p) => publicImageUrl(supabaseUrl, p));
  for (let i = 0; i < pictures.length; i += BATCH) {
    try {
      await dangerouslyDeleteBySrcImage(pictures.slice(i, i + BATCH));
    } catch (e) {
      console.error("[pictures] resized copies left in the cache", e instanceof Error ? e.message : String(e));
    }
  }
}
