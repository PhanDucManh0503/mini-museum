import type { Box, Point } from "./obstacles";

/**
 * The view from behind (3D.19): the camera stands behind the visitor's character and a little to its right, so the
 * visitor sees themself walk and what is ahead over their shoulder. The camera turns with the visitor (same yaw), so
 * dragging to look around works as in the view through the eyes.
 */

export const FOLLOW = {
  /** Metres behind the character. */
  back: 3.2,
  /** Metres to its right: the character stands left of centre, out of the way of a painting straight ahead. */
  side: 0.6,
  /** Camera height, above the eyes (1.6 m), looking a little down at the character. */
  height: 2.6,
  /** Extra downward tilt, in radians. */
  pitch: -0.24,
};

/** How far past the walkable area the camera may go: the walls are this much further out (layout.ts MARGIN 0.8). */
const WALL_ROOM_M = 0.5;

/**
 * Where the camera stands for a visitor at `at` facing `yaw` (the camera rig's convention: yaw 0 looks toward -z).
 * Pulled in toward the visitor where the room ends, so it never goes through a wall: in a small room or a corner it
 * comes closer instead.
 */
export function followSpot(at: Point, yaw: number, walkable: Box, back = FOLLOW.back, side = FOLLOW.side): Point {
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  // Behind is the opposite of forward (-sin, -cos); right is (cos, -sin).
  const dx = sin * back + cos * side;
  const dz = cos * back - sin * side;
  const room = {
    minX: walkable.minX - WALL_ROOM_M,
    maxX: walkable.maxX + WALL_ROOM_M,
    minZ: walkable.minZ - WALL_ROOM_M,
    maxZ: walkable.maxZ + WALL_ROOM_M,
  };
  let s = 1;
  if (dx > 0) s = Math.min(s, (room.maxX - at.x) / dx);
  if (dx < 0) s = Math.min(s, (room.minX - at.x) / dx);
  if (dz > 0) s = Math.min(s, (room.maxZ - at.z) / dz);
  if (dz < 0) s = Math.min(s, (room.minZ - at.z) / dz);
  s = Math.max(0, s);
  return { x: at.x + dx * s, z: at.z + dz * s };
}
