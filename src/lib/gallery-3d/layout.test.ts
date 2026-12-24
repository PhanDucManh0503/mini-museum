import { describe, expect, test } from "vitest";
import { DEFAULT_MEDIUMS } from "@/lib/artworks/mediums";
import { SAMPLE_SECTIONS, samplePublished } from "@/lib/artworks/sample";
import { MAX_ARCHES, ROOM_MAX } from "@/lib/artworks/collections";
import type { PublicArtwork } from "@/lib/artworks/schema";
import { toCollection } from "@/lib/artworks/sources";
import { demoEntries } from "./demo";
import { arrivalPoint, layoutGallery, PHONE_STEP_BACK, stepBack, type GalleryLayout, type RoomLayout } from "./layout";
import { BODY_RADIUS, grow, inside, stepToward, type Point } from "./obstacles";

type Entry = { artwork: PublicArtwork; note?: string; closing?: boolean };

const real: Entry[] = toCollection(samplePublished(), SAMPLE_SECTIONS, DEFAULT_MEDIUMS).works.map((artwork) => ({
  artwork,
}));
// The tour's last stop, in the middle of the list, without a note: it must end the 3D tour all the same.
const closing = real[5];
closing.closing = true;
real[2].note = "a stop on the way";

/** Today's 37 works, and made-up exhibitions as big as the sub-room design is meant for. */
const sizes: [string, Entry[]][] = [
  ["real works", real],
  ["300 works", demoEntries(real, 300)],
  ["1000 works", demoEntries(real, 1000)],
];

describe.each(sizes)("layoutGallery with %s", (_, entries) => {
  const layout: GalleryLayout = layoutGallery(entries);
  const ids = new Set(["lobby", ...layout.rooms.map((r) => r.id)]);

  test("hangs every work exactly once, numbered in visiting order", () => {
    expect(layout.items).toHaveLength(entries.length);
    expect(layout.items.map((i) => i.index)).toEqual(entries.map((_, i) => i));
    expect(new Set(layout.items.map((i) => i.artwork.code)).size).toBe(entries.length);
  });

  test("keeps rooms small enough to walk", () => {
    for (const room of layout.rooms) expect(room.items.length, room.id).toBeLessThanOrEqual(ROOM_MAX);
    for (const room of layout.rooms.filter((r) => r.kind === "section")) {
      expect(room.doors.filter((d) => d.kind === "arch").length, room.id).toBeLessThanOrEqual(MAX_ARCHES);
    }
  });

  test("gives sub-rooms unique codes and every doorway a room behind it", () => {
    const codes = layout.rooms.flatMap((r) => (r.code ? [r.code] : []));
    expect(new Set(codes).size).toBe(codes.length);
    for (const room of [layout.lobby, ...layout.rooms]) {
      for (const door of room.doors) expect(ids.has(door.to), `${room.id} → ${door.to}`).toBe(true);
      // Every room can be left: back to the hall, or through the archway it was entered by.
      if (room.id !== "lobby") expect(room.doors.length, room.id).toBeGreaterThan(0);
    }
  });

  test("never hangs a painting across a doorway, nor puts two doorways on top of each other", () => {
    for (const room of layout.rooms) {
      const sideDoors = room.doors.filter((d) => d.wall === "north" || d.wall === "south");
      for (const door of sideDoors) {
        for (const item of room.items.filter((i) => i.wall === door.wall)) {
          const gap = Math.abs(item.position[0] - door.along) - (door.width + item.width) / 2;
          expect(gap, `${room.id}: ${item.artwork.code} and the doorway to ${door.to}`).toBeGreaterThanOrEqual(0.2);
        }
      }
      for (const a of room.doors) {
        for (const b of room.doors.filter((d) => d !== a && d.wall === a.wall)) {
          const gap = Math.abs(a.along - b.along) - (a.width + b.width) / 2;
          expect(gap, `${room.id}: doorways to ${a.to} and ${b.to}`).toBeGreaterThanOrEqual(0.3);
        }
      }
    }
  });

  test("brings a visitor in inside the walkable area of every room", () => {
    for (const room of layout.rooms) {
      const p = arrivalPoint(layout, room.id);
      expect(p.x, room.id).toBeGreaterThanOrEqual(room.bounds.minX);
      expect(p.x, room.id).toBeLessThanOrEqual(room.bounds.maxX);
      expect(p.z, room.id).toBeGreaterThanOrEqual(room.bounds.minZ);
      expect(p.z, room.id).toBeLessThanOrEqual(room.bounds.maxZ);
    }
  });

  const allRooms = [layout.lobby, ...layout.rooms];
  const blocked = (room: RoomLayout, p: Point) => room.obstacles.some((o) => inside(grow(o, BODY_RADIUS), p));

  test("keeps the furniture off every place the visitor stands, and out of every doorway", () => {
    for (const room of allRooms) {
      const b = room.bounds;
      const spots: [string, Point][] = [
        ["start", room.start],
        ...room.items.flatMap((item): [string, Point][] => [
          [`view of ${item.artwork.code}`, item.view],
          [`phone view of ${item.artwork.code}`, stepBack(item.view, PHONE_STEP_BACK)],
        ]),
        ...room.doors.flatMap((door): [string, Point][] => {
          const edge = { west: { x: b.minX, z: door.along }, east: { x: b.maxX, z: door.along }, north: { x: door.along, z: b.minZ }, south: { x: door.along, z: b.maxZ } }[door.wall];
          return [
            [`arrival from ${door.to}`, arrivalPoint(layout, room.id, door.to)],
            [`doorway to ${door.to}`, edge],
          ];
        }),
      ];
      for (const [name, spot] of spots) expect(blocked(room, spot), `${room.id}: ${name}`).toBe(false);
    }
  });

  test("the tour walks round the furniture to every work in a room", () => {
    for (const room of layout.rooms) {
      let at: Point = arrivalPoint(layout, room.id, "lobby");
      for (const item of room.items) {
        let steps = 0;
        while (Math.hypot(item.view.x - at.x, item.view.z - at.z) > 1e-6 && steps < 2000) {
          at = stepToward(room.obstacles, room.bounds, at, item.view, 0.1);
          if (blocked(room, at)) expect.fail(`${room.id}: walked into furniture on the way to ${item.artwork.code}`);
          steps++;
        }
        expect(steps, `${room.id}: reaches ${item.artwork.code}`).toBeLessThan(2000);
      }
    }
  });
});

test("ends the 3D tour on the tour's closing work, wherever it is in the list", () => {
  expect(layoutGallery(real).items.at(-1)!.artwork.code).toBe(closing.artwork.code);
  // Also when it is the first of its section.
  for (const theme of new Set(real.slice(1).map((e) => e.artwork.theme))) {
    const first = real.find((e) => e.artwork.theme === theme)!;
    const entries = real.map((e) => ({ ...e, closing: e === first }));
    expect(layoutGallery(entries).items.at(-1)!.artwork.code, theme).toBe(first.artwork.code);
  }
});

/** `count` works of one section, by collection, on top of the others. */
function gameWorks(collections: [string | undefined, number][]): Entry[] {
  const base = real.find((e) => e.artwork.theme === "game")!.artwork;
  let n = 0;
  return collections.flatMap(([fandom, count]) =>
    Array.from({ length: count }, () => ({ artwork: { ...base, code: `w${n++}`, fandom } })),
  );
}

test("the sign over a collection's archway covers all its parts", () => {
  const { rooms } = layoutGallery(gameWorks([[undefined, 1], ["Genshin Impact", 30]]));
  const arches = rooms.find((r) => r.id === "game")!.doors.filter((d) => d.kind === "arch");
  expect(arches).toHaveLength(1);
  expect(arches[0]).toMatchObject({ title: { vi: "G.1–G.2 · Genshin Impact" }, count: 30 });
});

test("gives every room its own id, whatever the collections are called", () => {
  const layout = layoutGallery(
    gameWorks([[undefined, 1], ["Khác", 12], ["Genshin Impact", 30], ["Genshin Impact 2", 12], [undefined, 30]]),
  );
  const ids = layout.rooms.map((r) => r.id);
  expect(new Set(ids).size).toBe(ids.length);
});

test("names rooms in both languages and colours and numbers them from their section", () => {
  const layout = layoutGallery(real);
  expect(layout.lobby).toMatchObject({ title: { vi: "Sảnh chính", en: "Main hall" }, palette: "lobby" });
  expect(layout.rooms.find((r) => r.id === "game")).toMatchObject({
    title: { vi: "Khu Game", en: "Games section" },
    sectionName: { vi: "Game", en: "Games" },
    palette: "game-toi",
  });
  expect(layout.lobby.doors.find((d) => d.to === "game")).toMatchObject({ palette: "game-toi" });

  // A section admins added (DB.11): its own name, letter and colours, with nothing about it in the code.
  const added = { name: { vi: "Danh nhân", en: "Famous people" }, letter: "D", palette: "co-dien" };
  const big = demoEntries(real, 300).map((e) => ({
    ...e,
    artwork: { ...e.artwork, theme: "danh-nhan", section: added },
  }));
  const rooms = layoutGallery(big).rooms;
  expect(rooms[0]).toMatchObject({ id: "danh-nhan", title: { vi: "Khu Danh nhân", en: "Famous people section" } });
  const subs = rooms.filter((r) => r.kind === "sub");
  expect(subs.length).toBeGreaterThan(0);
  expect(subs.every((r) => r.code?.startsWith("D.") && r.palette === "co-dien")).toBe(true);
});
