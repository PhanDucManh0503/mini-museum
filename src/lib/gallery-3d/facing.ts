import type { PlacedArtwork, ViewPoint } from "./layout";

/** How far past a painting's viewing spot the visitor can stand and still be "at" it (a phone steps back 1.3 m). */
const EXTRA_DISTANCE = 2;
/** How far off to the side the painting can be, from the way the visitor faces. */
const MAX_ANGLE = (35 * Math.PI) / 180;

/**
 * The painting the visitor is standing at and looking toward, or null: in the room they are in, in front of its wall,
 * no further than its viewing spot plus a couple of steps, and within a cone ahead. The closest to straight ahead
 * wins. `pose.yaw` is the camera's: at 0 it looks toward -z.
 */
export function paintingInFront(items: readonly PlacedArtwork[], pose: ViewPoint): PlacedArtwork | null {
  const ahead = { x: -Math.sin(pose.yaw), z: -Math.cos(pose.yaw) };
  let best: PlacedArtwork | null = null;
  let bestAngle = MAX_ANGLE;
  for (const item of items) {
    const [px, , pz] = item.position;
    const dx = px - pose.x;
    const dz = pz - pose.z;
    const distance = Math.hypot(dx, dz);
    const viewDistance = Math.hypot(item.view.x - px, item.view.z - pz);
    if (distance < 0.3 || distance > viewDistance + EXTRA_DISTANCE) continue;
    // On the painted side of the wall: the same side as its viewing spot.
    if (-dx * (item.view.x - px) - dz * (item.view.z - pz) <= 0) continue;
    const angle = Math.acos(Math.min(1, (dx * ahead.x + dz * ahead.z) / distance));
    if (angle < bestAngle) {
      best = item;
      bestAngle = angle;
    }
  }
  return best;
}
