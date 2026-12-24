import type { ThemeId } from "@/lib/artworks/schema";
import { parsePeriod, type Period } from "./read";

/** The parts of the admin home, one at a time, so the page stays short (`?xem=`). */
export const DASHBOARD_VIEWS = [
  { id: "tong-quan", label: "Tổng quan" },
  { id: "luot-xem", label: "Lượt xem" },
  { id: "duyet", label: "Duyệt tranh" },
  { id: "trien-lam", label: "Triển lãm & tài khoản" },
] as const;
export type DashboardView = (typeof DASHBOARD_VIEWS)[number]["id"];

/** What the admin home shows: which part, which period, and (on "Lượt xem") which section. */
export type DashboardQuery = { view: DashboardView; period: Period; theme: ThemeId | null };

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * Reads `?xem=&ky=&khu=`; anything unknown falls back to the overview, 30 days, every section. `sectionIds`: the
 * sections there are (DB.11).
 */
export function parseDashboardQuery(
  params: {
    xem?: string | string[];
    ky?: string | string[];
    khu?: string | string[];
  },
  sectionIds: readonly string[],
): DashboardQuery {
  const xem = first(params.xem);
  const khu = first(params.khu);
  const view = DASHBOARD_VIEWS.find((v) => v.id === xem)?.id ?? "tong-quan";
  const theme = view === "luot-xem" && khu && sectionIds.includes(khu) ? khu : null;
  return { view, period: parsePeriod(first(params.ky)), theme };
}

/** The Excel file of the same period. */
export function statsFileHref(period: number): string {
  return `/api/admin/stats-xlsx?ky=${period}`;
}

/** The link to a view of the admin home; defaults are left out, so the plain /admin stays the overview. */
export function dashboardHref(q: { view: DashboardView; period: number; theme: string | null }): string {
  const params = new URLSearchParams();
  if (q.view !== "tong-quan") params.set("xem", q.view);
  if (q.period !== 30) params.set("ky", String(q.period));
  if (q.theme && q.view === "luot-xem") params.set("khu", q.theme);
  const qs = params.toString();
  return qs ? `/admin?${qs}` : "/admin";
}
