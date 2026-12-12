import { describe, expect, test } from "vitest";
import { COLLECTION_MIN, MAX_ARCHES, ROOM_MAX, SECTION_ROOM_MAX, SPLIT_ABOVE, planSection } from "./collections";

type Entry = { id: number; artwork: { fandom?: string } };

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
    const plan = planSection("game", entries);
    expect(plan.subRooms).toEqual([]);
    expect(plan.entries).toEqual(entries);
  });

  test("gives a big enough collection its own room and keeps the main work in the section's room", () => {
    const entries = section([[undefined, 1], ["Genshin Impact", COLLECTION_MIN], ["Blue Archive", COLLECTION_MIN - 1], [undefined, 20]]);
    const plan = planSection("game", entries);
    everyEntryOnce(entries, plan);
    expect(plan.entries[0]).toBe(entries[0]);
    expect(plan.subRooms.map((s) => s.name)).toContain("Genshin Impact");
    expect(plan.subRooms.map((s) => s.name)).not.toContain("Blue Archive");
    expect(plan.entries.length).toBeLessThanOrEqual(SECTION_ROOM_MAX);
  });

  test("splits a collection too big for one room into parts of near-equal size, in order", () => {
    const entries = section([[undefined, 1], ["Jujutsu Kaisen", ROOM_MAX * 2 + 1]]);
    const parts = planSection("anime", entries).subRooms.filter((s) => s.name === "Jujutsu Kaisen");
    expect(parts.map((p) => p.part)).toEqual([0, 1, 2]);
    expect(parts.every((p) => p.parts === 3 && p.entries.length <= ROOM_MAX)).toBe(true);
    const sizes = parts.map((p) => p.entries.length);
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
    expect(parts.flatMap((p) => p.entries.map((e) => e.id))).toEqual(entries.slice(1).map((e) => e.id));
  });

  test(`opens at most ${MAX_ARCHES} archways, and continues a section without collections as part II, III`, () => {
    const many = section([[undefined, 1], ...Array.from({ length: 12 }, (_, i): [string, number] => [`Game ${i}`, COLLECTION_MIN])]);
    const plan = planSection("game", many);
    everyEntryOnce(many, plan);
    expect(plan.subRooms.filter((s) => s.part === 0).length).toBeLessThanOrEqual(MAX_ARCHES);

    const portraits = section([[undefined, 60]]);
    const p = planSection("chan-dung", portraits);
    everyEntryOnce(portraits, p);
    expect(p.subRooms.map((s) => s.title)).toEqual(["Chân dung II", "Chân dung III"]);
    expect(new Set(p.subRooms.map((s) => s.code)).size).toBe(p.subRooms.length);
  });
});
