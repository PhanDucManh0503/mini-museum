import { getArtworkByCode } from "@/lib/artworks/repository";
import { adminSupabase } from "@/lib/supabase/admin";

const CODE = /^[a-z0-9]{6}$/;

/**
 * POST /api/views with a work's code as the body: adds one to that work's views for today (P3.9). Nothing about the
 * visitor is read or kept. Counts only on the live site (VERCEL_ENV=production), so local runs, tests and previews
 * leave the numbers alone, and only works on show. Answers 204 either way: the page does not wait for it.
 */
export async function POST(request: Request) {
  const code = (await request.text()).trim();
  if (process.env.VERCEL_ENV !== "production" || !CODE.test(code)) return new Response(null, { status: 204 });
  const [found, secret] = [await getArtworkByCode(code), adminSupabase()];
  if (found.kind !== "found" || !secret) return new Response(null, { status: 204 });
  // The secret key only for this one function, which can do nothing but add a view (supabase/schema.sql).
  const { error } = await secret.rpc("count_artwork_view", { code });
  if (error) console.error(JSON.stringify({ views: "not_counted", error: error.message }));
  return new Response(null, { status: 204 });
}
