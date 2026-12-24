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
 * - A big section splits into sub-rooms, one per collection (src/lib/artworks/collections.ts). Its own room then
 *   becomes the section's introduction: open archways, no doors, line its side walls near the entrance like the
 *   teeth of a comb, each framing the main work of the sub-room behind it, with the room's code and name above.
 *   A sub-room is a short gallery like the others and a dead end: its only way out is the archway back. A
 *   collection too big for one room continues through an archway at the far end of each part (I → II → III).
 *
 * Only one room is shown at a time, so each has its own coordinates, centred on the origin.
 *
 * Coordinates: metres, y up. A room runs along the x axis: west wall (entrance) at x = -length/2, east wall at
 * x = +length/2, north wall at z = -width/2 (faces +z), south wall at z = +width/2 (faces -z).
 * Camera yaw: 0 looks toward -z (north), PI toward +z (south), -PI/2 toward +x (east), PI/2 toward -x (west).
 */
import { planSection, type SubRoomPlan } from "@/lib/artworks/collections";
import type { PublicArtwork } from "@/lib/artworks/schema";
import type { Lang, Text } from "@/lib/i18n/lang";
import type { Box } from "./obstacles";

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
/** Portrait phones stand this much further back (gallery-3d.tsx), to see the whole painting above the panel. */
export const PHONE_STEP_BACK = 1.3;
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
/** Archways into sub-rooms: rounded at the top, wider apart than paintings. */
const ARCH_WIDTH = 2.4;
const ARCH_HEIGHT = 3.4;
const ARCH_SPACING = 4.4;
/** At most this many archways per wall in one bay, then a pier. */
const ARCHES_PER_BAY = 2;
/** The archway to a collection's next part: this far past the last painting slot, and the room this much longer. */
const ONWARD_OFFSET = 3.4;
const ONWARD_EXTRA = 3;
/** Where a visitor coming back to the hall appears: this far in front of the doorway they came through. */
const RETURN_DISTANCE = 2;

/** "lobby", a section ("game"), or a sub-room ("game.genshin-impact"). */
export type RoomId = string;

export type RoomKind = "lobby" | "section" | "sub";

export type WallId = "west" | "east" | "north" | "south";

export type ViewPoint = { x: number; z: number; yaw: number };

export type PlacedArtwork = {
  /** Position in the whole gallery (tour order), across rooms. */
  index: number;
  room: RoomId;
  artwork: PublicArtwork;
  note?: string;
  noteEn?: string;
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

/** A doorway or an open archway; walking into it (or clicking it) goes to room `to`. */
export type Door = {
  to: RoomId;
  kind: "door" | "arch";
  /** Colours of the room behind it: its section's palette, or "lobby" for the hall. */
  palette: string;
  /** On the sign above it. */
  title: Text;
  count?: number;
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

/**
 * Furniture, and the characters that stand in the hall: drawn by the scene, solid to walk into (obstacles.ts).
 * Characters face +z; `rotationY` turns them.
 */
export type Furniture = { kind: FurnitureKind; x: number; z: number; rotationY?: number };
export type FurnitureKind = "bench" | "plant" | "plinth" | "elder" | "kid";

/**
 * Footprint on the floor (along x, along z), measured from the models at the height the scene draws them (bench
 * 0.85 m, plant 1.6 m, plinth 0.9 m, characters about 1.5 m and 1.25 m). Benches stand along the x axis.
 */
const FOOTPRINT: Record<FurnitureKind, [number, number]> = {
  bench: [1.8, 0.9],
  plant: [0.8, 0.8],
  plinth: [1.46, 1.46],
  elder: [0.5, 0.5],
  kid: [0.45, 0.45],
};

/** Room left between a bench and where a visitor stands, or the end of its bay. */
const BENCH_CLEARANCE = 0.6;

function footprint(f: Furniture): Box {
  const [w, d] = FOOTPRINT[f.kind];
  return { minX: f.x - w / 2, maxX: f.x + w / 2, minZ: f.z - d / 2, maxZ: f.z + d / 2 };
}

export type RoomLayout = {
  id: RoomId;
  kind: RoomKind;
  /** The section's id; null for the hall. */
  section: string | null;
  /** The section's name, for the sign of its rooms; null for the hall. */
  sectionName: Text | null;
  /** Its palette's id (roomColours(), ./room-colours.ts): the section's, or "lobby" for the hall. */
  palette: string;
  /** "Khu Game", "Genshin Impact". */
  title: Text;
  /** Sub-rooms only: "G.1". */
  code?: string;
  /** Works in this room, or in the whole section for a section room. */
  total: number;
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
  bounds: Box;
  furniture: Furniture[];
  /** The furniture's footprints: the visitor walks round them. */
  obstacles: Box[];
};

export type GalleryLayout = {
  lobby: RoomLayout;
  /** Section rooms and their sub-rooms, in visiting order: each section, then its sub-rooms. */
  rooms: RoomLayout[];
  /** Every painting, in tour order: rooms one after another. */
  items: PlacedArtwork[];
};

type Entry = {
  artwork: PublicArtwork;
  note?: string;
  noteEn?: string;
  /** The last stop of the tour (repository.getExhibitionOrder): the 3D tour ends on it. */
  closing?: boolean;
};

/** A section as the layout needs it: from its works' section tag. */
type Section = { id: string; name: Text; letter: string; palette: string };

const MAIN_HALL: Text = { vi: "Sảnh chính", en: "Main hall" };

/** The sign of a section's own room, and of the doors to it. */
function sectionTitle(name: Text): Text {
  return { vi: `Khu ${name.vi}`, en: `${name.en} section` };
}

export function paintingSize(
  imageWidth: number,
  imageHeight: number,
  maxSide = PAINTING_MAX_SIDE,
): { width: number; height: number } {
  const aspect = imageWidth / imageHeight;
  return aspect >= 1 ? { width: maxSide, height: maxSide / aspect } : { width: maxSide * aspect, height: maxSide };
}

function boundsOf(length: number, width: number): Box {
  return { minX: -length / 2 + MARGIN, maxX: length / 2 - MARGIN, minZ: -width / 2 + MARGIN, maxZ: width / 2 - MARGIN };
}

/** Splits `n` slots into bays of at most `perBay`, as even as possible (5 → 3 + 2, 4 → 2 + 2). */
function baySizes(n: number, perBay = SLOTS_PER_BAY): number[] {
  if (n <= 0) return [];
  const count = Math.ceil(n / perBay);
  return Array.from({ length: count }, (_, i) => Math.floor(n / count) + (i < n % count ? 1 : 0));
}

/** The way into a room behind a doorway: what its sign says and what is seen through it. */
type Link = Omit<Door, "wall" | "along" | "width" | "height">;

type RoomSpec = {
  id: RoomId;
  kind: "section" | "sub";
  section: Section;
  title: Text;
  code?: string;
  total: number;
  entries: Entry[];
  /** Archways to sub-rooms, alternating north and south walls from the entrance. */
  arches: Link[];
  /** In the entrance (west) wall: the hall's door, or the archway back to the section. */
  entrance: Link;
  /** In the south wall near the entrance: the next section's door. */
  next?: Link;
  /** In the south wall near the end: the archway to the next part of the same collection. */
  onward?: Link;
};

/** A gallery room: archways (if any) nearest the entrance, then bays of paintings, the main work on the end wall. */
function galleryRoom(spec: RoomSpec, firstIndex: number): RoomLayout {
  const [featured, ...rest] = spec.entries;
  const archesPerWall = Math.ceil(spec.arches.length / 2);
  // A room always has at least one painting slot per wall, so even a short room has some depth.
  const paintingsPerWall = Math.max(spec.arches.length ? 0 : 1, Math.ceil(rest.length / 2));
  const bays = [
    ...baySizes(archesPerWall, ARCHES_PER_BAY).map((n) => ({ n, spacing: ARCH_SPACING, arch: true })),
    ...baySizes(paintingsPerWall).map((n) => ({ n, spacing: SLOT_SPACING, arch: false })),
  ];

  // Slot positions from the entrance toward the end wall, with a pier gap between bays.
  const archXs: number[] = [];
  const slotXs: number[] = [];
  const dividerOffsets: number[] = [];
  let x = ENTRY_SPACE;
  let lastSpacing = SLOT_SPACING;
  bays.forEach((bay, b) => {
    if (b > 0) {
      dividerOffsets.push(x + (PIER_GAP - lastSpacing) / 2);
      x += PIER_GAP;
    }
    for (let i = 0; i < bay.n; i++) {
      (bay.arch ? archXs : slotXs).push(x);
      x += bay.spacing;
    }
    lastSpacing = bay.spacing;
  });
  const lastSlot = x - lastSpacing;
  // Room for the archway to the next part between the last painting and the end wall.
  const length = lastSlot + END_SPACE + (spec.onward ? ONWARD_EXTRA : 0);
  const half = length / 2;
  const toRoom = (offset: number) => -half + offset;

  const items: PlacedArtwork[] = [];
  if (featured) {
    const { width, height } = paintingSize(featured.artwork.imageWidth, featured.artwork.imageHeight, FEATURE_MAX_SIDE);
    items.push({
      index: firstIndex,
      room: spec.id,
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
      room: spec.id,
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
  const bayAreas = edges.slice(1).map((end, i) => ({ x: toRoom((edges[i] + end) / 2), length: end - edges[i] }));
  const corner = (sx: number, sz: number): Furniture => ({ kind: "plant", x: sx * (half - 0.7), z: sz * (ROOM_WIDTH / 2 - 0.7) });
  // In the last bay the visitor stands on the centre line to look at the main work: its bench goes behind that
  // spot (a phone's, further back), or is left out when the bay is too short for it.
  const benchHalf = FOOTPRINT.bench[0] / 2;
  const behindFeatureView = half - FEATURE_VIEW_DISTANCE - PHONE_STEP_BACK - BENCH_CLEARANCE - benchHalf;
  const benches = bayAreas.slice(1).flatMap((bay, i, rest): Furniture[] => {
    const x = i === rest.length - 1 ? Math.min(bay.x, behindFeatureView) : bay.x;
    return x - benchHalf >= bay.x - bay.length / 2 + BENCH_CLEARANCE ? [{ kind: "bench", x, z: 0 }] : [];
  });
  const furniture: Furniture[] = [
    // A bench down the middle of each bay but the first, along the room: the view from the entrance to the main
    // work stays clear.
    ...benches,
    // Plants flank the main work; the entrance's south corner is left clear for the door.
    corner(1, -1),
    corner(1, 1),
    corner(-1, -1),
  ];
  const doors: Door[] = [
    { ...spec.entrance, wall: "west", along: 0, ...doorSize(spec.entrance.kind) },
    ...spec.arches.map((arch, i) => ({
      ...arch,
      wall: (i % 2 === 0 ? "north" : "south") as WallId,
      along: toRoom(archXs[Math.floor(i / 2)]),
      ...doorSize("arch"),
    })),
  ];
  if (spec.next) doors.push({ ...spec.next, wall: "south", along: -half + 1.7, ...doorSize("door") });
  if (spec.onward) doors.push({ ...spec.onward, wall: "south", along: toRoom(lastSlot + ONWARD_OFFSET), ...doorSize("arch") });

  return {
    id: spec.id,
    kind: spec.kind,
    section: spec.section.id,
    sectionName: spec.section.name,
    palette: spec.section.palette,
    title: spec.title,
    code: spec.code,
    total: spec.total,
    length,
    width: ROOM_WIDTH,
    height: ROOM_HEIGHT,
    bays: bayAreas,
    dividers: dividerOffsets.map((o) => ({ x: toRoom(o) })),
    items,
    doors,
    start: { x: -half + 1.6, z: 0, yaw: -Math.PI / 2 },
    bounds: boundsOf(length, ROOM_WIDTH),
    furniture,
    obstacles: furniture.map(footprint),
  };
}

function doorSize(kind: Door["kind"]): { width: number; height: number } {
  return kind === "arch" ? { width: ARCH_WIDTH, height: ARCH_HEIGHT } : { width: DOOR_WIDTH, height: DOOR_HEIGHT };
}

/** The central hall: doorways alternate between the north and south walls, front to back. */
function hall(links: Link[]): RoomLayout {
  const perWall = Math.max(1, Math.ceil(links.length / 2));
  const length = Math.max(16, perWall * HALL_DOOR_SPACING + 4);
  const doors: Door[] = links.map((link, i) => ({
    ...link,
    wall: i % 2 === 0 ? "north" : "south",
    along: (Math.floor(i / 2) - (perWall - 1) / 2) * HALL_DOOR_SPACING,
    width: HALL_DOOR_WIDTH,
    height: HALL_DOOR_HEIGHT,
  }));
  const north = doors.find((d) => d.wall === "north");
  const hx = length / 2 - 0.7;
  const hz = HALL_WIDTH / 2 - 0.7;
  const furniture: Furniture[] = [
    { kind: "plant", x: -hx, z: -hz },
    { kind: "plant", x: -hx, z: hz },
    { kind: "plant", x: hx, z: -hz },
    { kind: "plant", x: hx, z: hz },
    // The sculpture stands alone under the skylight, the landmark of the hall; benches either side of it.
    { kind: "plinth", x: 0, z: 0 },
    { kind: "bench", x: 0, z: -2.6 },
    { kind: "bench", x: 0, z: 2.6 },
    // A visitor looking out of the first doorway on the north wall, and a child looking up at the sculpture.
    ...(north ? [{ kind: "elder", x: north.along + 0.8, z: -HALL_WIDTH / 2 + 2.2, rotationY: Math.PI } as const] : []),
    { kind: "kid", x: -1.6, z: 1.4, rotationY: Math.atan2(1.6, -1.4) },
  ];
  return {
    id: "lobby",
    kind: "lobby",
    section: null,
    sectionName: null,
    palette: "lobby",
    title: MAIN_HALL,
    total: 0,
    length,
    width: HALL_WIDTH,
    height: HALL_HEIGHT,
    bays: [{ x: 0, length }],
    dividers: [],
    items: [],
    doors,
    start: { x: -length / 2 + 1.8, z: 0, yaw: -Math.PI / 2 },
    bounds: boundsOf(length, HALL_WIDTH),
    furniture,
    obstacles: furniture.map(footprint),
  };
}

const imageOf = (entry: Entry | undefined) => entry && (entry.artwork.textureUrl ?? entry.artwork.imageUrl);

export function layoutGallery(entries: Entry[]): GalleryLayout {
  const bySection = new Map<string, Entry[]>();
  for (const entry of entries) {
    const list = bySection.get(entry.artwork.theme) ?? [];
    list.push(entry);
    bySection.set(entry.artwork.theme, list);
  }
  const order = [...bySection.keys()];
  // The tour's closing work still ends the 3D tour: last in its section's own room, that section visited last, and its
  // sub-rooms (if any) before its own room.
  const closing = entries.findLast((e) => e.closing);
  if (closing) {
    const id = closing.artwork.theme;
    const list = bySection.get(id)!;
    list.push(...list.splice(list.indexOf(closing), 1));
    order.push(...order.splice(order.indexOf(id), 1));
  }
  // Each work carries its section's name, letter and colours (src/lib/artworks/sections.ts).
  const sections = new Map(
    order.map((id) => {
      const { name, letter, palette } = bySection.get(id)![0].artwork.section;
      return [id, { id, name, letter, palette }];
    }),
  );
  const plans = order.map((id) => planSection(sections.get(id)!, bySection.get(id)!));
  if (closing) {
    // Keep the closing work out of every collection: it stays in the section's own room, last.
    const plan = plans[plans.length - 1];
    for (const sub of plan.subRooms) sub.entries = sub.entries.filter((e) => e !== closing);
    plan.subRooms = plan.subRooms.filter((sub) => sub.entries.length);
    if (!plan.entries.includes(closing)) plan.entries.push(closing);
  }

  const sectionLink = (i: number): Link => {
    const plan = plans[i];
    const section = sections.get(plan.section)!;
    return {
      to: plan.section,
      kind: "door",
      palette: section.palette,
      title: sectionTitle(section.name),
      count: plan.total,
      peek: imageOf(plan.entries[0]),
    };
  };
  const lobbyLink: Link = { to: "lobby", kind: "door", palette: "lobby", title: MAIN_HALL };

  const rooms: RoomLayout[] = [];
  let firstIndex = 0;
  const add = (room: RoomLayout) => {
    rooms.push(room);
    firstIndex += room.items.length;
  };
  plans.forEach((plan, i) => {
    const section = sections.get(plan.section)!;
    const title = sectionTitle(section.name);
    const subLink = (sub: SubRoomPlan<Entry>): Link => ({
      to: sub.id,
      kind: "arch",
      palette: section.palette,
      title: roomName(sub),
      count: sub.entries.length,
      peek: imageOf(sub.entries[0]),
    });
    const subs = plan.subRooms.map((sub, k) => {
      const previous = sub.part > 0 ? plan.subRooms[k - 1] : null;
      const following = sub.part + 1 < sub.parts ? plan.subRooms[k + 1] : null;
      return galleryRoom(
        {
          id: sub.id,
          kind: "sub",
          section,
          title: sub.title,
          code: sub.code,
          total: sub.entries.length,
          entries: sub.entries,
          arches: [],
          entrance: previous
            ? subLink(previous)
            : { to: plan.section, kind: "arch", palette: section.palette, title, peek: imageOf(plan.entries[0]) },
          onward: following ? subLink(following) : undefined,
        },
        0,
      );
    });
    // One archway per collection, to its first part; the sign covers all its parts ("G.1–G.3 · Genshin Impact").
    const collectionArches: Link[] = plan.subRooms
      .filter((sub) => sub.part === 0)
      .map((sub) => {
        const parts = plan.subRooms.filter((other) => other.collection === sub.collection);
        const codes = parts.length > 1 ? `${parts[0].code}–${parts[parts.length - 1].code}` : sub.code;
        return {
          ...subLink(sub),
          title: { vi: `${codes} · ${sub.name.vi}`, en: `${codes} · ${sub.name.en}` },
          count: parts.reduce((sum, other) => sum + other.entries.length, 0),
        };
      });
    const own = (first: number) =>
      galleryRoom(
        {
          id: plan.section,
          kind: "section",
          section,
          title,
          total: plan.total,
          entries: plan.entries,
          arches: collectionArches,
          entrance: lobbyLink,
          next: i + 1 < plans.length ? sectionLink(i + 1) : lobbyLink,
        },
        first,
      );
    // Sub-rooms were laid out from index 0: shift their works to their place in the tour.
    const placeSubs = () =>
      subs.forEach((room) => {
        room.items.forEach((item) => (item.index += firstIndex));
        add(room);
      });
    const closingHere = closing && i === plans.length - 1;
    if (closingHere) placeSubs();
    add(own(firstIndex));
    if (!closingHere) placeSubs();
  });

  return { lobby: hall(plans.map((_, i) => sectionLink(i))), rooms, items: rooms.flatMap((r) => r.items) };
}

/** Name of a room for signs and menus: "Sảnh chính", "Khu Game", "G.1 · Genshin Impact". */
export function roomName(room: { title: Text; code?: string }): Text {
  if (!room.code) return room.title;
  return { vi: `${room.code} · ${room.title.vi}`, en: `${room.code} · ${room.title.en}` };
}

export function roomLabel(room: { title: Text; code?: string }, lang: Lang): string {
  return roomName(room)[lang];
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

/**
 * Where the visitor appears in room `to`: in front of the doorway that leads back to where they came from (the
 * hall's door of a section, a section's archway to a sub-room), or at the room's entrance.
 */
export function arrivalPoint(layout: GalleryLayout, to: RoomId, from?: RoomId): ViewPoint {
  const room = roomById(layout, to);
  const back = from && room.doors.find((d) => d.to === from);
  if (!back) return room.start;
  const { x, z, inwardYaw } = doorPlacement(room, back);
  // Step into the room: the inward direction of yaw θ is (-sin θ, -cos θ).
  return { x: x - Math.sin(inwardYaw) * RETURN_DISTANCE, z: z - Math.cos(inwardYaw) * RETURN_DISTANCE, yaw: inwardYaw };
}

/** A spot `distance` metres behind a view point (further from what it looks at), same direction. */
export function stepBack(view: ViewPoint, distance: number): ViewPoint {
  return { ...view, x: view.x + Math.sin(view.yaw) * distance, z: view.z + Math.cos(view.yaw) * distance };
}
