import { z } from "zod";
import { pageRange, type PageSize } from "@/lib/admin/paging";
import { serverSupabase } from "@/lib/supabase/server";
import { ACTION_GROUPS, actionLabel, groupActions, noteText, type GroupId } from "./labels";

/** Lines per page of /admin/history. */
export const HISTORY_PAGE_SIZE: PageSize = 50;

/** The filters in the address: `nhom` (a group of actions), `nguoi` (who), `tu` and `den` (days, Vietnam time). */
export type HistoryQuery = { group: GroupId | null; actor: string | null; from: string | null; to: string | null };

const one = (raw: unknown) => (Array.isArray(raw) ? raw[0] : raw);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A day as the date field sends it (2026-12-19), if it is one. */
function isDay(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
}

/** The filters asked for; anything unknown or broken is no filter. Days in the wrong order are swapped. */
export function parseHistoryQuery(params: Record<string, unknown>): HistoryQuery {
  const group = one(params.nhom);
  const actor = one(params.nguoi);
  let from = one(params.tu);
  let to = one(params.den);
  from = isDay(from) ? from : null;
  to = isDay(to) ? to : null;
  if (from && to && from > to) [from, to] = [to, from];
  return {
    group: ACTION_GROUPS.some((g) => g.id === group) ? (group as GroupId) : null,
    actor: typeof actor === "string" && UUID.test(actor) ? actor.toLowerCase() : null,
    from,
    to,
  };
}

/** Where a day starts in Vietnam (UTC+7, no summer time), and where the next one does. */
export function dayBounds(day: string): { start: string; end: string } {
  const start = new Date(`${day}T00:00:00+07:00`);
  return { start: start.toISOString(), end: new Date(start.getTime() + 86_400_000).toISOString() };
}

const Person = z.object({ display_name: z.string(), public_code: z.string().nullable() }).nullable();
const RowSchema = z.object({
  id: z.number(),
  at: z.string(),
  action: z.string(),
  note: z.string().nullable(),
  actor_id: z.string().nullable(),
  actor: Person,
  account: Person,
  artwork: z.object({ code: z.string(), title: z.string() }).nullable(),
});

/** One line of the history, as the page shows it. */
export type HistoryEntry = {
  id: number;
  at: string;
  action: string;
  label: string;
  /** Who did it; null when the account was deleted since, or a script did it (the import from Drive). */
  actor: { id: string; name: string } | null;
  /** The work or the account it was done to, while it still exists. */
  work: { code: string; title: string } | null;
  account: { name: string; code: string | null } | null;
  note: string | null;
};

/** A row of audit_log as read with its people and work, or null when it does not fit. */
export function toEntry(row: unknown): HistoryEntry | null {
  const r = RowSchema.safeParse(row);
  if (!r.success) return null;
  const { id, at, action, note, actor_id, actor, account, artwork } = r.data;
  return {
    id,
    at,
    action,
    label: actionLabel(action),
    actor: actor && actor_id ? { id: actor_id, name: actor.display_name } : null,
    work: artwork,
    account: account ? { name: account.display_name, code: account.public_code } : null,
    note: noteText(action, note),
  };
}

/** Someone the history can be filtered by: the admins, locked ones included. */
export type HistoryActor = { id: string; name: string };

export type History = { entries: HistoryEntry[]; total: number; actors: HistoryActor[] };

function failed(message: string): null {
  console.error("[history] read failed", message);
  return null;
}

/**
 * One page of audit_log, newest first, with the filters applied, read as the signed-in admin (only admins may read
 * it). Null without Supabase or when a read fails. Call after requireAdmin().
 */
export async function loadHistory(
  query: HistoryQuery,
  page: number,
  size: PageSize = HISTORY_PAGE_SIZE,
): Promise<History | null> {
  const supabase = await serverSupabase();
  if (!supabase) return null;

  const filtered = (columns: string, head = false) => {
    let lines = supabase.from("audit_log").select(columns, { count: "exact", head });
    if (query.group) lines = lines.in("action", groupActions(query.group));
    if (query.actor) lines = lines.eq("actor_id", query.actor);
    if (query.from) lines = lines.gte("at", dayBounds(query.from).start);
    if (query.to) lines = lines.lt("at", dayBounds(query.to).end);
    return lines;
  };
  const [from, to] = pageRange(page, size);

  const [read, admins] = await Promise.all([
    filtered(
      "id, at, action, note, actor_id, actor:profiles!actor_id(display_name, public_code), " +
        "account:profiles!account_id(display_name, public_code), artwork:artworks!artwork_id(code, title)",
    )
      .order("at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, to),
    supabase.from("profiles").select("id, display_name").in("role", ["admin", "super_admin"]).order("display_name"),
  ]);
  let rows: unknown[] = read.data ?? [];
  let count = read.count;
  // A page past the end (an old link, or fewer lines after a filter): no lines, and how many there are.
  if (read.error?.code === "PGRST103") {
    const counted = await filtered("id", true);
    rows = [];
    count = counted.count;
    if (counted.error) return failed(counted.error.message);
  } else if (read.error) return failed(read.error.message);
  if (admins.error) return failed(admins.error.message);

  const entries = rows.map(toEntry).filter((e): e is HistoryEntry => e !== null);
  return {
    entries,
    total: count ?? entries.length,
    actors: (admins.data ?? []).map((p) => ({ id: p.id, name: p.display_name })),
  };
}
