import { describe, expect, test } from "vitest";
import { BODY_RADIUS, grow, inside, nextWaypoint, pushOut, stepToward, type Box, type Point } from "./obstacles";

const room: Box = { minX: -10, maxX: 10, minZ: -5, maxZ: 5 };
/** A bench across the middle of the room, long along x. */
const bench: Box = { minX: -0.9, maxX: 0.9, minZ: -0.45, maxZ: 0.45 };
const solid = grow(bench, BODY_RADIUS);

/** Walks in small steps as the camera does each frame; fails if the visitor ever stands inside the bench. */
function walk(from: Point, goal: Point, obstacles = [bench]): { at: Point; steps: number } {
  let at = from;
  let steps = 0;
  while (Math.hypot(goal.x - at.x, goal.z - at.z) > 1e-6 && steps < 2000) {
    at = stepToward(obstacles, room, at, goal, 0.05);
    for (const o of obstacles) expect(inside(grow(o, BODY_RADIUS), at), `step ${steps} at ${at.x},${at.z}`).toBe(false);
    steps++;
  }
  return { at, steps };
}

describe("pushOut", () => {
  test("leaves a visitor clear of the furniture where they are", () => {
    expect(pushOut([bench], room, { x: 3, z: 0 })).toEqual({ x: 3, z: 0 });
    expect(pushOut([bench], room, { x: 0, z: solid.maxZ })).toEqual({ x: 0, z: solid.maxZ });
  });

  test("moves a visitor who walked into a bench out by the nearest side", () => {
    expect(pushOut([bench], room, { x: 0.2, z: 0.7 })).toEqual({ x: 0.2, z: solid.maxZ });
    expect(pushOut([bench], room, { x: -1.1, z: 0.1 })).toEqual({ x: solid.minX, z: 0.1 });
  });

  test("slides along the bench when walking into it at an angle", () => {
    // Keys walk diagonally into the long side: z stays at the edge, x keeps going.
    let at: Point = { x: -0.5, z: 1 };
    for (let i = 0; i < 20; i++) at = pushOut([bench], room, { x: at.x + 0.05, z: at.z - 0.05 });
    expect(at.z).toBeCloseTo(solid.maxZ);
    expect(at.x).toBeCloseTo(0.5);
  });

  test("never pushes the visitor through a wall", () => {
    // A plant in the corner: its side toward the wall is beyond the walls, so the visitor goes the other way.
    const plant: Box = { minX: 9.0, maxX: 9.8, minZ: 4.0, maxZ: 4.8 };
    const at = pushOut([plant], room, { x: 9.9, z: 4.5 });
    expect(at.x).toBeLessThanOrEqual(room.maxX);
    expect(inside(grow(plant, BODY_RADIUS), at)).toBe(false);
  });
});

describe("walking to a spot", () => {
  test("goes straight when nothing is in the way", () => {
    expect(nextWaypoint([bench], room, { x: -5, z: 2 }, { x: 5, z: 2 })).toEqual({ x: 5, z: 2 });
  });

  test("goes round a bench straight in the way, and gets there", () => {
    // North painting to the south one across the room: the bench's long side faces the walk head-on.
    const from = { x: 0, z: -2.3 };
    const goal = { x: 0, z: 2.3 };
    const { at, steps } = walk(from, goal);
    expect(at).toEqual(goal);
    // Round one end of the bench: a little longer than the straight 4.6 m.
    expect(steps * 0.05).toBeGreaterThan(4.6);
    expect(steps * 0.05).toBeLessThan(7);
  });

  test("gets past two obstacles in a row", () => {
    const plinth: Box = { minX: -0.73, maxX: 0.73, minZ: -0.73, maxZ: 0.73 };
    const benches: Box[] = [
      plinth,
      { minX: -0.9, maxX: 0.9, minZ: 2.15, maxZ: 3.05 },
      { minX: -0.9, maxX: 0.9, minZ: -3.05, maxZ: -2.15 },
    ];
    for (const [from, goal] of [
      [{ x: 0, z: -4.5 }, { x: 0, z: 4.5 }],
      [{ x: -6, z: 0 }, { x: 6, z: 0.2 }],
      [{ x: -3, z: -4 }, { x: 3, z: 4 }],
    ]) {
      expect(walk(from, goal, benches).at).toEqual(goal);
    }
  });
});
