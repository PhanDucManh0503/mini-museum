/**
 * Keeps the visitor out of the furniture: benches, the hall's plinth, plants, the characters standing in the hall
 * (layout.ts places them). Pure 2D on the floor (x, z), no three.js: the camera calls it every frame, and unit tests
 * walk the real rooms with it.
 *
 * Each obstacle is a box on the floor. The visitor is a circle of BODY_RADIUS, so every box is grown by that much
 * and the visitor is treated as a point.
 * - Walking with the keys goes straight; pushing against an obstacle slides along it (pushOut).
 * - A walk to a spot (clicking the floor or a painting, the tour) goes round an obstacle in the way, by the
 *   shortest path over its corners (stepToward), so it always gets there.
 */

export type Box = { minX: number; maxX: number; minZ: number; maxZ: number };
export type Point = { x: number; z: number };

export const BODY_RADIUS = 0.3;
/** Corners to walk round lie this much further out than the body touches, so the path never grazes the box. */
const ROUND_MARGIN = 0.1;
const EPSILON = 1e-6;

export function grow(box: Box, by: number): Box {
  return { minX: box.minX - by, maxX: box.maxX + by, minZ: box.minZ - by, maxZ: box.maxZ + by };
}

/** Strictly inside: a point on the edge is outside, so a visitor pushed out stays out. */
export function inside(box: Box, p: Point): boolean {
  return p.x > box.minX + EPSILON && p.x < box.maxX - EPSILON && p.z > box.minZ + EPSILON && p.z < box.maxZ - EPSILON;
}

function within(bounds: Box, p: Point): boolean {
  return p.x >= bounds.minX - EPSILON && p.x <= bounds.maxX + EPSILON && p.z >= bounds.minZ - EPSILON && p.z <= bounds.maxZ + EPSILON;
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);

/** Where the segment a → b first enters the inside of the box, as a fraction of the way (0..1), or null. */
function entry(box: Box, a: Point, b: Point): number | null {
  let t0 = 0;
  let t1 = 1;
  for (const [from, d, min, max] of [
    [a.x, b.x - a.x, box.minX, box.maxX],
    [a.z, b.z - a.z, box.minZ, box.maxZ],
  ]) {
    if (Math.abs(d) < EPSILON) {
      if (from <= min + EPSILON || from >= max - EPSILON) return null;
      continue;
    }
    const near = (min - from) / d;
    const far = (max - from) / d;
    t0 = Math.max(t0, Math.min(near, far));
    t1 = Math.min(t1, Math.max(near, far));
  }
  return t1 - t0 > EPSILON ? t0 : null;
}

/** The point nearest to `p` that is outside every obstacle and inside the bounds (the walls). */
export function pushOut(obstacles: Box[], bounds: Box, p: Point): Point {
  let q = p;
  // Two obstacles side by side can push back and forth; a few rounds settle it.
  for (let round = 0; round < 4; round++) {
    const hit = obstacles.map((o) => grow(o, BODY_RADIUS)).find((box) => inside(box, q));
    if (!hit) return q;
    const exits = [
      { x: hit.minX, z: q.z },
      { x: hit.maxX, z: q.z },
      { x: q.x, z: hit.minZ },
      { x: q.x, z: hit.maxZ },
    ].filter((e) => within(bounds, e));
    if (!exits.length) return q;
    q = exits.reduce((best, e) => (distance(e, q) < distance(best, q) ? e : best));
  }
  return q;
}

/**
 * Where to head next on the way from `from` to `goal`: the goal itself when nothing is in the way, otherwise the
 * first corner of the shortest way round the first obstacle in the way.
 */
export function nextWaypoint(obstacles: Box[], bounds: Box, from: Point, goal: Point): Point {
  const boxes = obstacles.map((o) => grow(o, BODY_RADIUS));
  let first: Box | null = null;
  let firstAt = Infinity;
  for (const box of boxes) {
    const t = entry(box, from, goal);
    if (t !== null && t < firstAt) [first, firstAt] = [box, t];
  }
  if (!first) return goal;

  const box = first;
  const round = grow(box, ROUND_MARGIN);
  const corners = [
    { x: round.minX, z: round.minZ },
    { x: round.maxX, z: round.minZ },
    { x: round.maxX, z: round.maxZ },
    { x: round.minX, z: round.maxZ },
  ].filter((c) => within(bounds, c) && !boxes.some((b) => inside(b, c)));
  // Shortest path from `from` to `goal` over the corners, never through this box (Dijkstra over at most six points).
  const nodes = [from, ...corners, goal];
  const goalNode = nodes.length - 1;
  const cost = nodes.map((_, i) => (i === 0 ? 0 : Infinity));
  const via = nodes.map(() => -1);
  const done = new Set<number>();
  while (done.size < nodes.length) {
    let i = -1;
    for (let k = 0; k < nodes.length; k++) if (!done.has(k) && (i < 0 || cost[k] < cost[i])) i = k;
    if (cost[i] === Infinity) break;
    done.add(i);
    for (let k = 0; k < nodes.length; k++) {
      if (done.has(k) || entry(box, nodes[i], nodes[k]) !== null) continue;
      const c = cost[i] + distance(nodes[i], nodes[k]);
      if (c < cost[k]) [cost[k], via[k]] = [c, i];
    }
  }
  if (cost[goalNode] === Infinity) return goal;
  let step = goalNode;
  while (via[step] > 0) step = via[step];
  return nodes[step];
}

/** One step, at most `length` metres, of a walk from `from` to `goal` that goes round the obstacles. */
export function stepToward(obstacles: Box[], bounds: Box, from: Point, goal: Point, length: number): Point {
  const to = nextWaypoint(obstacles, bounds, from, goal);
  const d = distance(from, to);
  if (d <= length) return to;
  return { x: from.x + ((to.x - from.x) / d) * length, z: from.z + ((to.z - from.z) / d) * length };
}
