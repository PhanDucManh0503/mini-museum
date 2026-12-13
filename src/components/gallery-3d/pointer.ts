import type { ThreeEvent } from "@react-three/fiber";

/** Telling a tap or click on something in the 3D room from a drag or a pinch that only moved the view. */

/** A pointer that moved more than this many pixels between press and release was a drag, not a click. */
const CLICK_TOLERANCE_PX = 6;

/**
 * Until when a pinch counts as going on (performance.now()). While two fingers are down, and briefly after, a finger
 * that barely moved must not count as a tap on a painting, a doorway or the floor.
 */
export const pinch = { until: 0 };
export const PINCH_SETTLE_MS = 350;

/** A real tap or click: the pointer stayed put, and it was not one finger of a pinch. */
export function isTap(e: ThreeEvent<MouseEvent>): boolean {
  return e.delta <= CLICK_TOLERANCE_PX && performance.now() > pinch.until;
}
