/**
 * Lays out the 3D gallery: a hall along the x axis, with paintings hung alternately on the left and right
 * walls in tour order. Pure data, no three.js, so the room grows on its own as works are approved.
 *
 * Coordinates: metres, y up. Left wall at z = -width/2 (faces +z), right wall at z = +width/2 (faces -z).
 * Camera yaw: 0 looks toward -z, PI toward +z, -PI/2 toward +x (down the hall).
 */
import type { PublicArtwork } from "@/lib/artworks/schema";

export const EYE_HEIGHT = 1.6;

const HALL_WIDTH = 9;
const HALL_HEIGHT = 4.2;
const SLOT_SPACING = 4.6;
const ENTRY_SPACE = 5;
const END_SPACE = 5;
/** Longest side of a hung painting, in metres. */
const PAINTING_MAX_SIDE = 1.7;
const PAINTING_CENTER_Y = 1.65;
/** How far in front of a painting the visitor stands to look at it. */
const VIEW_DISTANCE = 2.7;
/** Paintings sit slightly off the wall so the frame does not clip into it. */
const WALL_OFFSET = 0.06;

export type ViewPoint = { x: number; z: number; yaw: number };

export type PlacedArtwork = {
  index: number;
  artwork: PublicArtwork;
  note?: string;
  side: "left" | "right";
  /** Centre of the painting surface. */
  position: [number, number, number];
  rotationY: number;
  width: number;
  height: number;
  /** Where to stand, and which way to face, to look at this painting. */
  view: ViewPoint;
};

export type HallLayout = {
  length: number;
  width: number;
  height: number;
  /** x of the slots that hold paintings, used to place benches and lights between them. */
  slotXs: number[];
  items: PlacedArtwork[];
  start: ViewPoint;
  /** Area the visitor may walk in (kept away from the walls). */
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
};

export function paintingSize(imageWidth: number, imageHeight: number): { width: number; height: number } {
  const aspect = imageWidth / imageHeight;
  return aspect >= 1
    ? { width: PAINTING_MAX_SIDE, height: PAINTING_MAX_SIDE / aspect }
    : { width: PAINTING_MAX_SIDE * aspect, height: PAINTING_MAX_SIDE };
}

export function layoutHall(entries: { artwork: PublicArtwork; note?: string }[]): HallLayout {
  const slots = Math.max(1, Math.ceil(entries.length / 2));
  const length = ENTRY_SPACE + (slots - 1) * SLOT_SPACING + END_SPACE;
  const half = length / 2;
  const slotXs = Array.from({ length: slots }, (_, s) => -half + ENTRY_SPACE + s * SLOT_SPACING);

  const items = entries.map(({ artwork, note }, index): PlacedArtwork => {
    const side = index % 2 === 0 ? "left" : "right";
    const x = slotXs[Math.floor(index / 2)];
    const { width, height } = paintingSize(artwork.imageWidth, artwork.imageHeight);
    const wallZ = side === "left" ? -HALL_WIDTH / 2 + WALL_OFFSET : HALL_WIDTH / 2 - WALL_OFFSET;
    return {
      index,
      artwork,
      note,
      side,
      position: [x, PAINTING_CENTER_Y, wallZ],
      rotationY: side === "left" ? 0 : Math.PI,
      width,
      height,
      view: {
        x,
        z: side === "left" ? -HALL_WIDTH / 2 + VIEW_DISTANCE : HALL_WIDTH / 2 - VIEW_DISTANCE,
        yaw: side === "left" ? 0 : Math.PI,
      },
    };
  });

  const margin = 0.8;
  return {
    length,
    width: HALL_WIDTH,
    height: HALL_HEIGHT,
    slotXs,
    items,
    start: { x: -half + 1.6, z: 0, yaw: -Math.PI / 2 },
    bounds: { minX: -half + margin, maxX: half - margin, minZ: -HALL_WIDTH / 2 + margin, maxZ: HALL_WIDTH / 2 - margin },
  };
}
