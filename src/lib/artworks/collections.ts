/**
 * How a section of the exhibition splits into collections (sub-rooms) as it grows. Pure data, shared by the 3D
 * gallery (one sub-room per collection, reached through an archway) and the list view (collection links on a
 * section's page), so both always show the same groups under the same names. See docs/PLAN.md, 3D.16.
 *
 * Rules, from museum and navigation research (NN/g, Baymard, Melton/Bitgood; sources in the plan):
 * - Two levels only: section → collection. Never a third level.
 * - A collection is the series or game the character comes from (`fandom`). Medium is a filter, never a room.
 * - A section splits only when it is too big for one room (more than SPLIT_ABOVE works).
 * - A collection gets its own room from COLLECTION_MIN works; smaller groups stay in the section's room, and what
 *   does not fit there goes to "Tranh khác" rooms.
 * - No room holds more than ROOM_MAX works; bigger collections are split into parts (I, II…) that follow one
 *   another, so a collection is still one archway from the section's room however big it grows.
 * - A section room has at most MAX_ARCHES archways; the smallest collections beyond that join "Tranh khác".
 * The numbers above 10 are estimates to be checked with real visitors.
 */
import type { Text } from "../i18n/lang";
import { normalizeForSearch } from "./search";
import type { PublicArtwork } from "./schema";

export const SPLIT_ABOVE = 24;
export const COLLECTION_MIN = 10;
/** Works kept in a split section's own room (its main work and the loose ones). */
export const SECTION_ROOM_MAX = 18;
export const ROOM_MAX = 24;
export const MAX_ARCHES = 8;

/** A stable, URL-safe key for a collection name ("Honkai: Star Rail" → "honkai-star-rail"). */
export function collectionSlug(name: string): string {
  return normalizeForSearch(name)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export type SubRoomPlan<T> = {
  /** "game.genshin-impact", "game.genshin-impact_2", "anime._khac". A slug never has "_", so no two are the same. */
  id: string;
  /** "G.1": rooms are numbered by wing, like a museum's, from the section's letter. */
  code: string;
  /** "Genshin Impact", "Genshin Impact II", "Tranh khác". */
  title: Text;
  /** The collection's slug, or null for "Tranh khác" rooms. */
  collection: string | null;
  /** The collection's name without the part number. */
  name: Text;
  /** 0 for the first part, reached from the section's room; part k is reached from part k - 1. */
  part: number;
  parts: number;
  entries: T[];
};

/** The section being planned: its id, name and room letter. */
export type PlannedSection = { id: string; name: Text; letter: string };

const OTHER_WORKS: Text = { vi: "Tranh khác", en: "Other works" };

export type SectionPlan<T> = {
  section: string;
  /** Works shown in the section's own room: its main work first. */
  entries: T[];
  subRooms: SubRoomPlan<T>[];
  total: number;
};

/** A name that is the same in both languages: a game or anime's title. */
const same = (name: string): Text => ({ vi: name, en: name });

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];

/** Splits a list into `parts` runs whose sizes differ by at most one, keeping the order. */
function chunkEvenly<T>(list: T[], parts: number): T[][] {
  const out: T[][] = [];
  let start = 0;
  for (let i = 0; i < parts; i++) {
    const size = Math.floor(list.length / parts) + (i < list.length % parts ? 1 : 0);
    out.push(list.slice(start, start + size));
    start += size;
  }
  return out;
}

/**
 * Plans one section. `entries` are in visiting order (the tour first); the first one stays the section's main
 * work. Order is kept inside every room, and collections are visited in the order their first work appears.
 */
export function planSection<T extends { artwork: Pick<PublicArtwork, "fandom"> }>(
  planned: PlannedSection,
  entries: T[],
): SectionPlan<T> {
  const section = planned.id;
  const total = entries.length;
  if (total <= SPLIT_ABOVE) return { section, entries, subRooms: [], total };

  const [main, ...others] = entries;
  const groups = new Map<string, { name: string; entries: T[] }>();
  for (const entry of others) {
    const name = entry.artwork.fandom?.trim();
    const slug = name ? collectionSlug(name) : "";
    if (!slug) continue;
    const group = groups.get(slug) ?? { name: name!, entries: [] };
    group.entries.push(entry);
    groups.set(slug, group);
  }

  // Big enough groups become rooms; when there are too many, the biggest win and the rest stay loose.
  let rooms = [...groups.entries()].filter(([, g]) => g.entries.length >= COLLECTION_MIN);
  const keep = new Set(
    [...rooms]
      .sort((a, b) => b[1].entries.length - a[1].entries.length)
      .slice(0, MAX_ARCHES - 1)
      .map(([slug]) => slug),
  );
  rooms = rooms.filter(([slug]) => keep.has(slug));
  const inRoom = new Set(rooms.flatMap(([, g]) => g.entries));
  // Small groups and works without a collection, in visiting order.
  const rest = others.filter((e) => !inRoom.has(e));

  const own = [main, ...rest.slice(0, SECTION_ROOM_MAX - 1)];
  const overflow = rest.slice(SECTION_ROOM_MAX - 1);

  const subRooms: SubRoomPlan<T>[] = [];
  for (const [slug, group] of rooms) {
    const parts = chunkEvenly(group.entries, Math.ceil(group.entries.length / ROOM_MAX));
    parts.forEach((part, i) => {
      subRooms.push({
        id: `${section}.${slug}${i ? `_${i + 1}` : ""}`,
        code: "",
        title: parts.length > 1 ? same(`${group.name} ${ROMAN[i] ?? i + 1}`) : same(group.name),
        collection: slug,
        name: same(group.name),
        part: i,
        parts: parts.length,
        entries: part,
      });
    });
  }
  if (overflow.length) {
    const parts = chunkEvenly(overflow, Math.ceil(overflow.length / ROOM_MAX));
    // Without any collection the extra rooms are simply more of the section ("Chân dung II").
    const base = rooms.length ? OTHER_WORKS : planned.name;
    parts.forEach((part, i) => {
      const numbered = rooms.length ? parts.length > 1 : true;
      const number = ` ${ROMAN[rooms.length ? i : i + 1] ?? i + 2}`;
      subRooms.push({
        id: `${section}._khac${i ? `_${i + 1}` : ""}`,
        code: "",
        title: numbered ? { vi: base.vi + number, en: base.en + number } : base,
        collection: null,
        name: base,
        part: i,
        parts: parts.length,
        entries: part,
      });
    });
  }
  subRooms.forEach((room, i) => (room.code = `${planned.letter}.${i + 1}`));

  return { section, entries: own, subRooms, total };
}
