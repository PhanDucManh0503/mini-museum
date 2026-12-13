import { describe, expect, it } from "vitest";
import { FOLLOW, followSpot } from "./follow-camera";

const room = { minX: -10, maxX: 10, minZ: -4.2, maxZ: 4.2 };

describe("the view from behind", () => {
  it("stands behind the visitor and a little to the right, in the middle of a room", () => {
    // Facing -z (yaw 0): behind is +z, right is +x.
    const spot = followSpot({ x: 0, z: 0 }, 0, room);
    expect(spot.x).toBeCloseTo(FOLLOW.side);
    expect(spot.z).toBeCloseTo(FOLLOW.back);
  });

  it("turns with the visitor", () => {
    // Facing -x (yaw π/2): behind is +x, right is -z.
    const spot = followSpot({ x: 0, z: 0 }, Math.PI / 2, room);
    expect(spot.x).toBeCloseTo(FOLLOW.back);
    expect(spot.z).toBeCloseTo(-FOLLOW.side);
  });

  it("comes closer rather than go through the wall behind", () => {
    // Facing a painting on the north wall (-z), standing near the south edge: the wall is 0.5 m past maxZ.
    const spot = followSpot({ x: 0, z: 3.5 }, 0, room);
    expect(spot.z).toBeCloseTo(4.7);
    expect(spot.z).toBeGreaterThan(3.5);
    // Still on the same line from the visitor, only shorter.
    expect(spot.x / (spot.z - 3.5)).toBeCloseTo(FOLLOW.side / FOLLOW.back);
  });

  it("stays inside in a corner, whichever way the visitor faces", () => {
    for (let yaw = -Math.PI; yaw <= Math.PI; yaw += Math.PI / 8) {
      const spot = followSpot({ x: 9.9, z: -4.1 }, yaw, room);
      expect(spot.x).toBeLessThanOrEqual(10.5 + 1e-9);
      expect(spot.x).toBeGreaterThanOrEqual(-10.5 - 1e-9);
      expect(spot.z).toBeLessThanOrEqual(4.7 + 1e-9);
      expect(spot.z).toBeGreaterThanOrEqual(-4.7 - 1e-9);
    }
  });
});
