import { isReportReason, REPORT_REASONS, type ReportReason } from "@/lib/reports/reasons";

/**
 * Open reports (P2.8) as the admin handles them (P3.8): one entry per work, its reasons with how many times each was
 * sent. Works with a serious reason come first, then the most reported, then the most recent.
 */

/** A row of `reports` while it is open (supabase/schema.sql). */
export type OpenReportRow = { code: string; reason: string; count: number; first_at: string; last_at: string };

/** Reasons a teacher should look at the same day: a child's details, harm to someone, or content unfit for students. */
const SERIOUS: readonly ReportReason[] = ["personal_info", "bullying", "inappropriate"];

export type ReportedWork = {
  code: string;
  reasons: { reason: ReportReason; label: string; count: number }[];
  total: number;
  serious: boolean;
  firstAt: string;
  lastAt: string;
};

export function reasonLabel(reason: ReportReason): string {
  return REPORT_REASONS.find((r) => r.id === reason)?.vi ?? reason;
}

export function groupReports(rows: OpenReportRow[]): ReportedWork[] {
  const byCode = new Map<string, ReportedWork>();
  for (const row of rows) {
    if (!isReportReason(row.reason)) continue;
    const work = byCode.get(row.code) ?? {
      code: row.code,
      reasons: [],
      total: 0,
      serious: false,
      firstAt: row.first_at,
      lastAt: row.last_at,
    };
    work.reasons.push({ reason: row.reason, label: reasonLabel(row.reason), count: row.count });
    work.total += row.count;
    work.serious ||= SERIOUS.includes(row.reason);
    if (row.first_at < work.firstAt) work.firstAt = row.first_at;
    if (row.last_at > work.lastAt) work.lastAt = row.last_at;
    byCode.set(row.code, work);
  }
  const order = (r: ReportReason) => REPORT_REASONS.findIndex((x) => x.id === r);
  for (const work of byCode.values()) work.reasons.sort((a, b) => b.count - a.count || order(a.reason) - order(b.reason));
  return [...byCode.values()].sort(
    (a, b) => Number(b.serious) - Number(a.serious) || b.total - a.total || b.lastAt.localeCompare(a.lastAt),
  );
}

/** What "Việc cần làm" needs: how many works wait, how many for a serious reason, and since when. */
export type OpenReports = { works: number; serious: number; oldest: string | null };

export function summarizeReports(rows: OpenReportRow[]): OpenReports {
  const works = groupReports(rows);
  const oldest = works.reduce<string | null>((min, w) => (min === null || w.firstAt < min ? w.firstAt : min), null);
  return { works: works.length, serious: works.filter((w) => w.serious).length, oldest };
}
