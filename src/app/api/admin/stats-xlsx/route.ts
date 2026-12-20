import { currentAdmin } from "@/lib/admin/access";
import { readDbStats } from "@/lib/admin/stats/read";
import { statsSheets } from "@/lib/admin/stats/sheets";
import { makeXlsx } from "@/lib/admin/stats/xlsx";
import { listArtworks } from "@/lib/artworks/repository";
import { serverSupabase } from "@/lib/supabase/server";

/** GET /api/admin/stats-xlsx: the statistics page as an Excel file (P3.9), for admins only. */
export async function GET() {
  if (!(await currentAdmin({ onExpired: "refuse" }))) return Response.json({ error: "not_found" }, { status: 404 });
  const [stats, works] = await Promise.all([serverSupabase().then(readDbStats), listArtworks()]);
  const file = makeXlsx(statsSheets(stats, works));
  const day = stats?.today ?? new Date().toISOString().slice(0, 10);
  return new Response(new Uint8Array(file), {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": `attachment; filename="thong-ke-${day}.xlsx"`,
      "cache-control": "no-store",
    },
  });
}
