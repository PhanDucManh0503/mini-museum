import type { SupabaseClient } from "@supabase/supabase-js";
import { publicImageUrl } from "@/lib/artworks/published";
import { getArtworkByCode } from "@/lib/artworks/repository";
import { serverSupabase, supabaseConfig } from "@/lib/supabase/server";
import { groupReports, summarizeReports, type OpenReportRow, type OpenReports, type ReportedWork } from "./group";

/** Open reports for /admin/reports and "Việc cần làm" (P3.8), read as the signed-in admin. Call after requireAdmin(). */

/** Where the reported work lives, and what the admin can do to it here. */
export type ReportedWorkInfo = {
  title: string | null;
  artist: string | null;
  thumbUrl: string | null;
  status: "approved" | "hidden" | "removed" | "other" | "unknown";
  /** A work a student posted (a row in artworks): hidden from this page. Without one (row unreadable), there is nothing to hide. */
  artworkId: string | null;
};

export type ReportedWorkEntry = ReportedWork & { work: ReportedWorkInfo };

const OPEN_COLUMNS = "code, reason, count, first_at, last_at";

async function openRows(supabase: SupabaseClient): Promise<OpenReportRow[] | null> {
  const { data, error } = await supabase
    .from("reports")
    .select(OPEN_COLUMNS)
    .eq("status", "open")
    .order("last_at", { ascending: false })
    .limit(500)
    .overrideTypes<OpenReportRow[], { merge: false }>();
  // Before schema.sql is run again the table is missing: show nothing rather than break the page.
  if (error) {
    console.error("[reports] open reports unreadable", error.message);
    return null;
  }
  return data ?? [];
}

/** For "Việc cần làm" on /admin and /admin/stats. Null when the reports cannot be read. */
export async function readOpenReports(supabase: SupabaseClient | null): Promise<OpenReports | null> {
  if (!supabase) return null;
  const rows = await openRows(supabase);
  return rows && summarizeReports(rows);
}

type WorkRow = {
  id: string;
  code: string;
  title: string;
  status: string;
  texture_path: string | null;
  owner: { display_name: string } | null;
};

/** Every work with open reports, in the order to handle them, with what the page shows of each. */
export async function loadReportedWorks(): Promise<{ works: ReportedWorkEntry[]; readable: boolean }> {
  const supabase = await serverSupabase();
  const config = supabaseConfig();
  if (!supabase || !config) return { works: [], readable: false };
  const rows = await openRows(supabase);
  if (!rows) return { works: [], readable: false };
  const grouped = groupReports(rows);
  if (grouped.length === 0) return { works: [], readable: true };

  const { data, error } = await supabase
    .from("artworks")
    .select("id, code, title, status, texture_path, owner:profiles!owner_id(display_name)")
    .in(
      "code",
      grouped.map((w) => w.code),
    )
    .overrideTypes<WorkRow[], { merge: false }>();
  if (error) console.error("[reports] works unreadable", error.message);
  const posted = new Map((data ?? []).map((w) => [w.code, w]));

  const works = await Promise.all(
    grouped.map(async (report): Promise<ReportedWorkEntry> => {
      const row = posted.get(report.code);
      if (row) {
        const status = ["approved", "hidden", "removed"].includes(row.status)
          ? (row.status as ReportedWorkInfo["status"])
          : "other";
        return {
          ...report,
          work: {
            title: row.title,
            artist: row.owner?.display_name ?? null,
            thumbUrl: row.texture_path ? publicImageUrl(config.url, row.texture_path) : null,
            status,
            artworkId: row.id,
          },
        };
      }
      // A code the query did not return (its row unreadable, or no such work): what visitors see of it.
      const lookup = await getArtworkByCode(report.code);
      const work: ReportedWorkInfo =
        lookup.kind === "found"
          ? {
              title: lookup.artwork.title,
              artist: lookup.artwork.artistName,
              thumbUrl: lookup.artwork.textureUrl ?? lookup.artwork.imageUrl,
              status: "approved",
              artworkId: null,
            }
          : {
              title: null,
              artist: null,
              thumbUrl: null,
              status: lookup.kind === "unavailable" ? lookup.reason : "unknown",
              artworkId: null,
            };
      return { ...report, work };
    }),
  );
  return { works, readable: true };
}
