import { describe, expect, test } from "vitest";
import catalog from "@/lib/artworks/catalog.json";
import { MAX_ARCHES, ROOM_MAX } from "@/lib/artworks/collections";
import type { PublicArtwork } from "@/lib/artworks/schema";
import { demoEntries } from "./demo";
import { arrivalPoint, layoutGallery, type GalleryLayout } from "./layout";

type Entry = { artwork: PublicArtwork; note?: string };

const real: Entry[] = (catalog.artworks as (PublicArtwork & { status: string })[])
  .filter((a) => a.status === "approved")
  .map((artwork) => ({ artwork }));
// A tour stop with a note, in the middle of the list: as the tour's last stop with a note, it must end the 3D tour.
const closing = real[5];
closing.note = "closing";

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
});

test("ends the 3D tour on the tour's closing work, wherever it is in the list", () => {
  expect(layoutGallery(real).items.at(-1)!.artwork.code).toBe(closing.artwork.code);
});
