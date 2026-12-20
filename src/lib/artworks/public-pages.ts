import { revalidateTag, updateTag } from "next/cache";
import { after } from "next/server";
import { refreshSimilarWorks } from "@/lib/ai";
import { ARTWORKS_CACHE_TAG } from "./repository";

/** Long enough for any render that was under way during the action to have finished (they take well under a second). */
export const SECOND_EXPIRY_MS = 5_000;

/**
 * For a Server Action that changed what visitors see (approving, hiding, editing a work, the tour, a narration, an
 * account's name): refreshes every public page now, and once more a few seconds later.
 *
 * Why twice: Next stamps a cached page with the time its render finished. A render that read the works just before
 * the change and finished just after updateTag() is kept as fresh, so /gallery, the tour or the 3D room could keep
 * showing a work an admin had just hidden for as long as the cache lasts (hours). The second expiry, after those
 * renders are done, removes such a copy. A work's own link does not wait for it: src/proxy.ts sends a hidden work to
 * its notice from the database (./page-status.ts).
 *
 * After the response, works whose picture or words changed get a new embedding for "Tranh tương tự" (P4.8); when any
 * did, the pages are expired once more so they show the new neighbours.
 */
export function publicPagesChanged(): void {
  updateTag(ARTWORKS_CACHE_TAG);
  after(async () => {
    await new Promise((resolve) => setTimeout(resolve, SECOND_EXPIRY_MS));
    // Expired at once, like updateTag, which only a Server Action's own request may call.
    revalidateTag(ARTWORKS_CACHE_TAG, { expire: 0 });
  });
  after(async () => {
    if ((await refreshSimilarWorks()) > 0) revalidateTag(ARTWORKS_CACHE_TAG, { expire: 0 });
  });
}
