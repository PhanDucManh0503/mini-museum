import { describe, expect, test } from "vitest";
import { DEFAULT_MEDIUMS } from "@/lib/artworks/mediums";
import { SAMPLE_SECTIONS, samplePublished } from "@/lib/artworks/sample";
import { toCollection } from "@/lib/artworks/sources";
import { paintingInFront } from "./facing";
import { layoutGallery, PHONE_STEP_BACK, stepBack, type ViewPoint } from "./layout";

const entries = toCollection(samplePublished(), SAMPLE_SECTIONS, DEFAULT_MEDIUMS).works.map((artwork) => ({
  artwork,
}));
const layout = layoutGallery(entries);

describe("paintingInFront", () => {
  test("finds every painting from its viewing spot, also stepped back as on a phone", () => {
    for (const room of layout.rooms) {
      for (const item of room.items) {
        expect(paintingInFront(room.items, item.view)?.index, item.artwork.code).toBe(item.index);
        expect(paintingInFront(room.items, stepBack(item.view, PHONE_STEP_BACK))?.index, item.artwork.code).toBe(
          item.index,
        );
      }
    }
  });

  const room = layout.rooms.find((r) => r.items.length > 2)!;
  const item = room.items[1];
  const turned = (view: ViewPoint, by: number): ViewPoint => ({ ...view, yaw: view.yaw + by });

  test("finds nothing when the visitor looks away or stands far back", () => {
    expect(paintingInFront(room.items, turned(item.view, Math.PI))).toBeNull();
    expect(paintingInFront(room.items, stepBack(item.view, 6))).toBeNull();
  });

  test("finds nothing from behind the wall", () => {
    const [x, , z] = item.position;
    const behind = { x: 2 * x - item.view.x, z: 2 * z - item.view.z, yaw: item.view.yaw + Math.PI };
    expect(paintingInFront([item], behind)).toBeNull();
  });
});
