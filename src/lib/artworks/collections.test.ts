import { describe, expect, test } from "vitest";
import { COLLECTION_MIN, MAX_ARCHES, ROOM_MAX, SECTION_ROOM_MAX, SPLIT_ABOVE, planSection } from "./collections";

type Entry = { id: number; artwork: { fandom?: string } };

const GAME = { id: "game", name: { vi: "Game", en: "Games" }, letter: "G" };
const ANIME = { id: "anime", name: { vi: "Anime", en: "Anime" }, letter: "A" };
const PORTRAITS = { id: "chan-dung", name: { vi: "Chân dung", en: "Portraits" }, letter: "C" };

/** `groups` as [fandom, count]; undefined fandom = a work without a collection. Ids follow visiting order. */
function section(groups: [string | undefined, number][]): Entry[] {
  const out: Entry[] = [];
  for (const [fandom, count] of groups) for (let i = 0; i < count; i++) out.push({ id: out.length, artwork: { fandom } });
  return out;
}

function everyEntryOnce(entries: Entry[], plan: ReturnType<typeof planSection<Entry>>) {
  const placed = [...plan.entries, ...plan.subRooms.flatMap((s) => s.entries)].map((e) => e.id);
  expect(placed.toSorted((a, b) => a - b)).toEqual(entries.map((e) => e.id));
  expect(plan.total).toBe(entries.length);
}

describe("planSection", () => {
  test(`keeps a section of up to ${SPLIT_ABOVE} works in one room`, () => {
    const entries = section([["Genshin Impact", SPLIT_ABOVE - 4], [undefined, 4]]);
    const plan = planSection(GAME, entries);
    expect(plan.subRooms).toEqual([]);
    expect(plan.entries).toEqual(entries);
  });

  test("gives a big enough collection its own room and keeps the main work in the section's room", () => {
    const entries = section([[undefined, 1], ["Genshin Impact", COLLECTION_MIN], ["Blue Archive", COLLECTION_MIN - 1], [undefined, 20]]);
    const plan = planSection(GAME, entries);
    everyEntryOnce(entries, plan);
    expect(plan.entries[0]).toBe(entries[0]);
    expect(plan.subRooms.map((s) => s.name.vi)).toContain("Genshin Impact");
    expect(plan.subRooms.map((s) => s.name.vi)).not.toContain("Blue Archive");
    // Rooms are numbered from the section's letter; a collection's name is the same in both languages.
    expect(plan.subRooms[0]).toMatchObject({ code: "G.1", name: { vi: "Genshin Impact", en: "Genshin Impact" } });
    expect(plan.entries.length).toBeLessThanOrEqual(SECTION_ROOM_MAX);
  });

  test("splits a collection too big for one room into parts of near-equal size, in order", () => {
    const entries = section([[undefined, 1], ["Jujutsu Kaisen", ROOM_MAX * 2 + 1]]);
    const parts = planSection(ANIME, entries).subRooms.filter((s) => s.name.vi === "Jujutsu Kaisen");
    expect(parts.map((p) => p.part)).toEqual([0, 1, 2]);
    expect(parts.every((p) => p.parts === 3 && p.entries.length <= ROOM_MAX)).toBe(true);
    const sizes = parts.map((p) => p.entries.length);
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
    expect(parts.flatMap((p) => p.entries.map((e) => e.id))).toEqual(entries.slice(1).map((e) => e.id));
  });

  test(`opens at most ${MAX_ARCHES} archways, and continues a section without collections as part II, III`, () => {
    const many = section([[undefined, 1], ...Array.from({ length: 12 }, (_, i): [string, number] => [`Game ${i}`, COLLECTION_MIN])]);
    const plan = planSection(GAME, many);
    everyEntryOnce(many, plan);
    expect(plan.subRooms.filter((s) => s.part === 0).length).toBeLessThanOrEqual(MAX_ARCHES);

    const portraits = section([[undefined, 60]]);
    const p = planSection(PORTRAITS, portraits);
    everyEntryOnce(portraits, p);
    expect(p.subRooms.map((s) => s.title)).toEqual([
      { vi: "Chân dung II", en: "Portraits II" },
      { vi: "Chân dung III", en: "Portraits III" },
    ]);
    expect(p.subRooms.map((s) => s.code)).toEqual(["C.1", "C.2"]);
    expect(new Set(p.subRooms.map((s) => s.code)).size).toBe(p.subRooms.length);
  });
});
