/**
 * The public storage buckets of supabase/schema.sql that pages in the browser also need to name. No server code here,
 * so client components may import it.
 */

/** Commentary audio files (P3.7): narrations/{code}/{random}.{ext}. */
export const NARRATION_BUCKET = "narrations";

/** Pictures uploaded for a section (DB.12): sections/{section id}/{random}.webp. */
export const SECTION_BUCKET = "sections";
