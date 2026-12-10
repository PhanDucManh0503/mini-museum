/**
 * Lays out the 3D gallery. Pure data, no three.js, so rooms grow on their own as works are approved.
 *
 * The plan follows two common museum layouts (see docs/PLAN.md, 3D.10):
 * - A central hall (the lobby): a tall, top-lit nave with a sculpture under the skylight, and one doorway per
 *   section along its two long walls, like galleries opening off a main hall. From each doorway the visitor
 *   already sees the main work of the room behind it.
 * - Each section room is a short gallery split into bays by piers and a ceiling beam, so it never reads as a
 *   tunnel. Its main work hangs alone on the end wall, closing the view down the room; the other works hang
 *   on the side walls. The door to the next section is in the side wall near the entrance.
 *
 * Only one room is shown at a time, so each has its own coordinates, centred on the origin.
 *
 * Coordinates: metres, y up. A room runs along the x axis: west wall (entrance) at x = -length/2, east wall at
 * x = +length/2, north wall at z = -width/2 (faces +z), south wall at z = +width/2 (faces -z).
 * Camera yaw: 0 looks toward -z (north), PI toward +z (south), -PI/2 toward +x (east), PI/2 toward -x (west).
 */
import type { PublicArtwork, ThemeId } from "@/lib/artworks/schema";

export const EYE_HEIGHT = 1.6;

const ROOM_WIDTH = 10;
const ROOM_HEIGHT = 5.2;
/** Between two paintings on the same wall. */
const SLOT_SPACING = 3.6;
/** At most this many paintings per wall in one bay, then a pier: bays stay roughly square. */
const SLOTS_PER_BAY = 3;
/** Extra wall between two bays, where the piers stand. */
const PIER_GAP = 2;
/** From the entrance wall to the first painting: room for the door to the next section. */
const ENTRY_SPACE = 4.8;
/** From the last side painting to the end wall: room to step back from the main work. */
const END_SPACE = 4.6;
/** Longest side of a painting on a side wall, and of the main work on the end wall, in metres. */
const PAINTING_MAX_SIDE = 1.7;
const FEATURE_MAX_SIDE = 2.3;
const PAINTING_CENTER_Y = 1.65;
const FEATURE_CENTER_Y = 1.8;
/** How far in front of a painting the visitor stands to look at it. */
const VIEW_DISTANCE = 2.7;
/** Far enough back to see the section's name above the main work as well. */
const FEATURE_VIEW_DISTANCE = 4.6;
/** Paintings sit slightly off the wall so the frame does not clip into it. */
const WALL_OFFSET = 0.06;
/** The visitor keeps this far from the walls. */
const MARGIN = 0.8;

const DOOR_WIDTH = 1.8;
const DOOR_HEIGHT = 2.6;

const HALL_WIDTH = 13;
const HALL_HEIGHT = 7;
const HALL_DOOR_WIDTH = 2.4;
const HALL_DOOR_HEIGHT = 3.4;
/** Between two doorways on the same long wall of the hall. */
const HALL_DOOR_SPACING = 6;
/** Where a visitor coming back to the hall appears: this far in front of the doorway they came through. */
const RETURN_DISTANCE = 2;

export type RoomId = "lobby" | ThemeId;

export type WallId = "west" | "east" | "north" | "south";

export type ViewPoint = { x: number; z: number; yaw: number };

export type PlacedArtwork = {
  /** Position in the whole gallery (tour order), across rooms. */
  index: number;
  room: ThemeId;
  artwork: PublicArtwork;
  note?: string;
  wall: WallId;
  /** The main work of its room, alone on the end wall. */
  feature: boolean;
  /** Centre of the painting surface. */
  position: [number, number, number];
  rotationY: number;
  width: number;
  height: number;
  /** Where to stand, and which way to face, to look at this painting. */
  view: ViewPoint;
};

/** A doorway; walking into it (or clicking it) goes to room `to`. */
export type Door = {
  to: RoomId;
  wall: WallId;
  /** Position along the wall: z on the west and east walls, x on the north and south walls. */
  along: number;
  width: number;
  height: number;
  /** Image seen through the doorway: the main work of the room behind it. */
  peek?: string;
};

/** Piers and a ceiling beam across the room, between two bays. */
export type Divider = { x: number };

export type RoomLayout = {
  id: RoomId;
  length: number;
  width: number;
  height: number;
  /** Centre and length of each bay, for the skylights and benches. */
  bays: { x: number; length: number }[];
  dividers: Divider[];
  items: PlacedArtwork[];
  doors: Door[];
  /** Where the visitor appears when coming in through the entrance (west wall), looking down the room. */
  start: ViewPoint;
  /** Area the visitor may walk in (kept away from the walls). */
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
};

export type GalleryLayout = {
  lobby: RoomLayout;
  /** Section rooms, in visiting order. */
  rooms: RoomLayout[];
  /** Every painting, in tour order: rooms one after another. */
  items: PlacedArtwork[];
};

type Entry = { artwork: PublicArtwork; note?: string };

export function paintingSize(
  imageWidth: number,
  imageHeight: number,
  maxSide = PAINTING_MAX_SIDE,
): { width: number; height: number } {
  const aspect = imageWidth / imageHeight;
  return aspect >= 1 ? { width: maxSide, height: maxSide / aspect } : { width: maxSide * aspect, height: maxSide };
}

function boundsOf(length: number, width: number): RoomLayout["bounds"] {
  return { minX: -length / 2 + MARGIN, maxX: length / 2 - MARGIN, minZ: -width / 2 + MARGIN, maxZ: width / 2 - MARGIN };
}

/** Splits `n` slots into bays of at most SLOTS_PER_BAY, as even as possible (5 → 3 + 2, 4 → 2 + 2). */
function baySizes(n: number): number[] {
  const count = Math.max(1, Math.ceil(n / SLOTS_PER_BAY));
  return Array.from({ length: count }, (_, i) => Math.floor(n / count) + (i < n % count ? 1 : 0));
}

function sectionRoom(id: ThemeId, entries: Entry[], firstIndex: number, next: RoomId, peekOf: (id: RoomId) => string | undefined): RoomLayout {
  const [featured, ...rest] = entries;
  const perWall = Math.max(1, Math.ceil(rest.length / 2));
  const sizes = baySizes(perWall);

  // Slot positions from the entrance toward the end wall, with a pier gap between bays.
  const slotXs: number[] = [];
  const dividerOffsets: number[] = [];
  let x = ENTRY_SPACE;
  sizes.forEach((size, b) => {
    if (b > 0) {
      dividerOffsets.push(x - SLOT_SPACING + (SLOT_SPACING + PIER_GAP) / 2);
      x += PIER_GAP;
    }
    for (let s = 0; s < size; s++) {
      slotXs.push(x);
      x += SLOT_SPACING;
    }
  });
  const length = x - SLOT_SPACING + END_SPACE;
  const half = length / 2;
  const toRoom = (offset: number) => -half + offset;

  const items: PlacedArtwork[] = [];
  if (featured) {
    const { width, height } = paintingSize(featured.artwork.imageWidth, featured.artwork.imageHeight, FEATURE_MAX_SIDE);
    items.push({
      index: firstIndex,
      room: id,
      ...featured,
      wall: "east",
      feature: true,
      position: [half - WALL_OFFSET, FEATURE_CENTER_Y, 0],
      rotationY: -Math.PI / 2,
      width,
      height,
      view: { x: half - FEATURE_VIEW_DISTANCE, z: 0, yaw: -Math.PI / 2 },
    });
  }
  // The tour starts at the main work, then comes back toward the entrance (and the door to the next section)
  // along the side walls: the first side paintings hang nearest the end wall.
  rest.forEach((entry, i) => {
    const wall: WallId = i % 2 === 0 ? "north" : "south";
    const px = toRoom(slotXs[slotXs.length - 1 - Math.floor(i / 2)]);
    const { width, height } = paintingSize(entry.artwork.imageWidth, entry.artwork.imageHeight);
    const north = wall === "north";
    items.push({
      index: firstIndex + 1 + i,
      room: id,
      ...entry,
      wall,
      feature: false,
      position: [px, PAINTING_CENTER_Y, north ? -ROOM_WIDTH / 2 + WALL_OFFSET : ROOM_WIDTH / 2 - WALL_OFFSET],
      rotationY: north ? 0 : Math.PI,
      width,
      height,
      view: { x: px, z: north ? -ROOM_WIDTH / 2 + VIEW_DISTANCE : ROOM_WIDTH / 2 - VIEW_DISTANCE, yaw: north ? 0 : Math.PI },
    });
  });

  const edges = [0, ...dividerOffsets, length];
  const bays = edges.slice(1).map((end, i) => ({ x: toRoom((edges[i] + end) / 2), length: end - edges[i] }));

  return {
    id,
    length,
    width: ROOM_WIDTH,
    height: ROOM_HEIGHT,
    bays,
    dividers: dividerOffsets.map((o) => ({ x: toRoom(o) })),
    items,
    doors: [
      { to: "lobby", wall: "west", along: 0, width: DOOR_WIDTH, height: DOOR_HEIGHT },
      { to: next, wall: "south", along: -half + 1.7, width: DOOR_WIDTH, height: DOOR_HEIGHT, peek: peekOf(next) },
    ],
    start: { x: -half + 1.6, z: 0, yaw: -Math.PI / 2 },
    bounds: boundsOf(length, ROOM_WIDTH),
  };
}

/** The central hall: doorways alternate between the north and south walls, front to back. */
function hall(order: ThemeId[], peekOf: (id: RoomId) => string | undefined): RoomLayout {
  const perWall = Math.max(1, Math.ceil(order.length / 2));
  const length = Math.max(16, perWall * HALL_DOOR_SPACING + 4);
  const doors: Door[] = order.map((to, i) => ({
    to,
    wall: i % 2 === 0 ? "north" : "south",
    along: (Math.floor(i / 2) - (perWall - 1) / 2) * HALL_DOOR_SPACING,
    width: HALL_DOOR_WIDTH,
    height: HALL_DOOR_HEIGHT,
    peek: peekOf(to),
  }));
  return {
    id: "lobby",
    length,
    width: HALL_WIDTH,
    height: HALL_HEIGHT,
    bays: [{ x: 0, length }],
    dividers: [],
    items: [],
    doors,
    start: { x: -length / 2 + 1.8, z: 0, yaw: -Math.PI / 2 },
    bounds: boundsOf(length, HALL_WIDTH),
  };
}

export function layoutGallery(entries: Entry[]): GalleryLayout {
  const byRoom = new Map<ThemeId, Entry[]>();
  for (const entry of entries) {
    const list = byRoom.get(entry.artwork.theme) ?? [];
    list.push(entry);
    byRoom.set(entry.artwork.theme, list);
  }
  const order = [...byRoom.keys()];
  // The tour's closing work (its last stop with a note) still ends the 3D tour: last in its room, and its
  // room visited last.
  const closing = entries.findLast((e) => e.note);
  if (closing) {
    const id = closing.artwork.theme;
    const list = byRoom.get(id)!;
    if (list[0] !== closing) list.push(...list.splice(list.indexOf(closing), 1));
    order.push(...order.splice(order.indexOf(id), 1));
  }
  const peekOf = (id: RoomId) => {
    const main = id === "lobby" ? undefined : byRoom.get(id)?.[0]?.artwork;
    return main ? (main.textureUrl ?? main.imageUrl) : undefined;
  };

  const rooms: RoomLayout[] = [];
  let firstIndex = 0;
  order.forEach((id, i) => {
    const list = byRoom.get(id)!;
    rooms.push(sectionRoom(id, list, firstIndex, order[i + 1] ?? "lobby", peekOf));
    firstIndex += list.length;
  });

  return { lobby: hall(order, peekOf), rooms, items: rooms.flatMap((r) => r.items) };
}

export function roomById(layout: GalleryLayout, id: RoomId): RoomLayout {
  return id === "lobby" ? layout.lobby : (layout.rooms.find((r) => r.id === id) ?? layout.lobby);
}

/** Where a doorway is: its centre on the floor, and the direction (yaw) that faces out of it, into the room. */
export function doorPlacement(room: RoomLayout, door: Door): { x: number; z: number; inwardYaw: number } {
  const hx = room.length / 2;
  const hz = room.width / 2;
  switch (door.wall) {
    case "west":
      return { x: -hx, z: door.along, inwardYaw: -Math.PI / 2 };
    case "east":
      return { x: hx, z: door.along, inwardYaw: Math.PI / 2 };
    case "north":
      return { x: door.along, z: -hz, inwardYaw: Math.PI };
    case "south":
      return { x: door.along, z: hz, inwardYaw: 0 };
  }
}

/** Where the visitor appears in room `to`: at its entrance, or, back in the hall, in front of the doorway of `from`. */
export function arrivalPoint(layout: GalleryLayout, to: RoomId, from?: RoomId): ViewPoint {
  const room = roomById(layout, to);
  if (to !== "lobby" || !from) return room.start;
  const back = room.doors.find((d) => d.to === from);
  if (!back) return room.start;
  const { x, z, inwardYaw } = doorPlacement(room, back);
  // Step into the room: the inward direction of yaw θ is (-sin θ, -cos θ).
  return { x: x - Math.sin(inwardYaw) * RETURN_DISTANCE, z: z - Math.cos(inwardYaw) * RETURN_DISTANCE, yaw: inwardYaw };
}

/** A spot `distance` metres behind a view point (further from what it looks at), same direction. */
export function stepBack(view: ViewPoint, distance: number): ViewPoint {
  return { ...view, x: view.x + Math.sin(view.yaw) * distance, z: view.z + Math.cos(view.yaw) * distance };
}
