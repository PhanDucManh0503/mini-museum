"use client";

import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Html, useAnimations, useGLTF, useTexture } from "@react-three/drei";
import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { mediumText, themeText, type ThemeId } from "@/lib/artworks/schema";
import { useLang } from "@/components/i18n/use-lang";
import type { Lang } from "@/lib/i18n/lang";
import { localName } from "@/lib/i18n/names";
import {
  EYE_HEIGHT,
  doorPlacement,
  type Door,
  type PlacedArtwork,
  type RoomLayout,
  type WallId,
} from "@/lib/gallery-3d/layout";
import { frameAt, totalMs } from "@/lib/process/timeline";
import { visitorLook, type Pose, type RemotePose, type ShownEmote } from "@/components/gallery-3d/live-visitors";
import { AVATAR_ANIMATIONS, AVATAR_CLIPS, AVATAR_HEIGHT, avatarModel, type AvatarId } from "@/lib/gallery-3d/avatars";
import { ZOOMED_ABOVE, fovForZoom, pinchZoom, wheelZoom } from "@/lib/gallery-3d/zoom";
import { pushOut, stepToward } from "@/lib/gallery-3d/obstacles";

/** A pointer that moved more than this many pixels between press and release was a drag, not a click. */
const CLICK_TOLERANCE_PX = 6;

/**
 * Until when a pinch counts as going on (performance.now()). While two fingers are down, and briefly after, a finger
 * that barely moved must not count as a tap on a painting, a doorway or the floor.
 */
const pinch = { until: 0 };
const PINCH_SETTLE_MS = 350;

/** A real tap or click: the pointer stayed put, and it was not one finger of a pinch. */
function isTap(e: ThreeEvent<MouseEvent>): boolean {
  return e.delta <= CLICK_TOLERANCE_PX && performance.now() > pinch.until;
}

/** Picture frames and wall labels look the same in every room. */
const COLORS = {
  frame: "#c49a5a",
  plaque: "#fffdf8",
};

/** Each room has its own look, so stepping through a door feels like entering another space. */
export type RoomPalette = {
  wall: string;
  /** End wall and door frames. */
  accent: string;
  floor: string;
  floorLine: string;
  ceiling: string;
  skirting: string;
  /** Colour of the ceiling lamps. */
  light: string;
  /** Skylight panels in the ceiling. */
  laylight: string;
  /** Background and fog, seen only far away. */
  background: string;
  bannerText: string;
  bannerSub: string;
};

export const PALETTES: Record<"lobby" | ThemeId, RoomPalette> = {
  lobby: {
    wall: "#f1ebdf",
    accent: "#9a3b2e",
    floor: "#cbbda6",
    floorLine: "#b4a58c",
    ceiling: "#faf8f3",
    skirting: "#d9cfbd",
    light: "#ffd9a8",
    laylight: "#fff6e4",
    background: "#2e2620",
    bannerText: "#fdf6e9",
    bannerSub: "#f3dcd5",
  },
  // Portraits: a classic museum room, deep burgundy and dark wood.
  "chan-dung": {
    wall: "#ece3d3",
    accent: "#6e2b2b",
    floor: "#7a5236",
    floorLine: "#5f3f29",
    ceiling: "#f6f1e8",
    skirting: "#cbbfa9",
    light: "#ffd7a0",
    laylight: "#fff1d8",
    background: "#2a201a",
    bannerText: "#fbefe0",
    bannerSub: "#e8c9c0",
  },
  // Anime: soft pastel pink, light wood.
  anime: {
    wall: "#f6e9f0",
    accent: "#c4507c",
    floor: "#c79a72",
    floorLine: "#ad8058",
    ceiling: "#fdf7fa",
    skirting: "#e6d2dc",
    light: "#ffe0ec",
    laylight: "#fff2f7",
    background: "#2d2229",
    bannerText: "#fff4f8",
    bannerSub: "#ffd3e3",
  },
  // Game: a dark room with violet light, so the spotlit paintings glow like screens.
  game: {
    wall: "#262b45",
    accent: "#6a4cff",
    floor: "#2f2b3a",
    floorLine: "#45405a",
    ceiling: "#1f2338",
    skirting: "#3a4064",
    light: "#b9a8ff",
    laylight: "#5b4fb0",
    background: "#14162a",
    bannerText: "#f1edff",
    bannerSub: "#c9bfff",
  },
  // Manga: black and white, like the page of a comic.
  manga: {
    wall: "#efefec",
    accent: "#1c1c1c",
    floor: "#9a9792",
    floorLine: "#7f7c77",
    ceiling: "#fafaf8",
    skirting: "#d3d3cf",
    light: "#fff6e6",
    laylight: "#ffffff",
    background: "#202020",
    bannerText: "#ffffff",
    bannerSub: "#cfcfcf",
  },
};

/** A room's colours: its section's (sub-rooms share them, so a wing reads as one place), or the hall's. */
export function paletteOf(section: ThemeId | null): RoomPalette {
  return PALETTES[section ?? "lobby"];
}

const MODELS = {
  bench: "/models/bench.glb",
  plant: "/models/plant.glb",
  plinth: "/models/plinth.glb",
  sculpture: "/models/hand-sculpture.glb",
};
/** Characters standing or strolling in the rooms (not other visitors): loaded with the room. */
const EXTRAS = { elder: "lorekeeper", kid: "protagonist-b", teen: "protagonist-a", stroller: "hiker" } as const satisfies Record<
  string,
  AvatarId
>;
// Loaded with the page: what the hall shows. The characters seen only in the section rooms come with the background
// fetch of the next room (GalleryScene), so they do not hold up the first view.
Object.values(MODELS).forEach((url) => useGLTF.preload(url));
Object.values(AVATAR_ANIMATIONS).forEach((url) => useGLTF.preload(url));
[EXTRAS.elder, EXTRAS.kid].forEach((id) => useGLTF.preload(avatarModel(id)));
const ROOM_EXTRAS = [EXTRAS.teen, EXTRAS.stroller];

/** Other visitors in this room (live-visitors.ts): who, where (read every frame), their character and emotes. */
export type LiveVisitors = {
  ids: string[];
  poses: RefObject<Map<string, RemotePose>>;
  avatars: Record<string, AvatarId>;
  emotes: Record<string, ShownEmote>;
};

/** Where to glide the visitor; `yaw` set means also turn to face that way. `id` makes repeated requests distinct. */
export type WalkRequest = { x: number; z: number; yaw?: number; pitch?: number; id: number };

/** Put the visitor at this spot at once (after going through a door). `id` makes repeated requests distinct. */
export type SpawnRequest = { x: number; z: number; yaw: number; id: number };

/** Play the drawing process of painting `index` on the wall; `id` restarts it when asked again. */
export type ProcessPlay = { index: number; id: number };

export function GalleryScene({
  room,
  nextRoomTextures,
  hovered,
  active,
  walkTo,
  spawn,
  onHover,
  onSelect,
  listening,
  onListen,
  onWalk,
  onDoor,
  processPlay,
  onProcessDone,
  poseRef,
  live,
  zoomReset,
  onZoomedChange,
}: {
  room: RoomLayout;
  /**
   * Images of the room behind the end door, fetched in the background while this one is visited. Empty until the
   * first view has loaded, so the fetch never slows it down.
   */
  nextRoomTextures: string[];
  hovered: number | null;
  /** The painting being looked at or narrated: its light is turned up. */
  active: number | null;
  walkTo: WalkRequest | null;
  spawn: SpawnRequest | null;
  onHover: (index: number | null) => void;
  onSelect: (index: number) => void;
  /** The painting whose narration is playing outside the tour: its speaker button shows "Dừng". */
  listening: number | null;
  /** The speaker button under a painting's label: listen to it (or stop). */
  onListen: (index: number) => void;
  onWalk: (x: number, z: number) => void;
  /** Called when the visitor walks into, or clicks, a doorway. */
  onDoor: (door: Door) => void;
  processPlay: ProcessPlay | null;
  onProcessDone: (id: number) => void;
  /** Filled every frame with where the visitor stands and looks, for others to see. */
  poseRef?: RefObject<Pose | null>;
  live?: LiveVisitors;
  /** Changing this number zooms the view back out to normal. */
  zoomReset: number;
  /** Called when the view starts or stops being zoomed in (pinch or mouse wheel). */
  onZoomedChange: (zoomed: boolean) => void;
}) {
  const palette = paletteOf(room.section);
  useEffect(() => {
    if (!nextRoomTextures.length) return;
    useTexture.preload(nextRoomTextures);
    ROOM_EXTRAS.forEach((id) => useGLTF.preload(avatarModel(id)));
  }, [nextRoomTextures]);

  // Gallery lighting: a dim, warm room where each painting has its own (faked) spotlight, which costs
  // nothing per light, so it stays smooth on phones however many paintings there are.
  // One lamp under each skylight (bay); the tall hall gets three along its length.
  const lampXs = room.id === "lobby" ? [-room.length / 3, 0, room.length / 3] : room.bays.map((b) => b.x);
  return (
    <>
      <color attach="background" args={[palette.background]} />
      <fog attach="fog" args={[palette.background, 16, 48]} />
      <hemisphereLight args={["#fff1dc", "#5a4636", 0.55]} />
      <ambientLight intensity={0.3} />
      {lampXs.map((x) => (
        <pointLight key={x} position={[x, room.height - 0.6, 0]} intensity={room.id === "lobby" ? 14 : 9} color={palette.light} />
      ))}

      <Room room={room} palette={palette} onWalk={onWalk} />
      {room.doors.map((door) => (
        <Doorway
          key={`${door.wall}-${door.along}-${door.to}`}
          door={door}
          room={room}
          to={paletteOf(door.toSection)}
          toLobby={door.to === "lobby"}
          onEnter={onDoor}
        />
      ))}
      {room.items.map((item) => (
        // One boundary per painting: a new room shows at once, and its paintings appear as they load.
        <Suspense key={item.artwork.code} fallback={null}>
          <Painting
            item={item}
            hovered={hovered === item.index}
            active={active === item.index}
            ceilingHeight={room.height}
            onHover={onHover}
            onSelect={onSelect}
            listening={listening === item.index}
            onListen={onListen}
            process={processPlay?.index === item.index ? processPlay : null}
            onProcessDone={onProcessDone}
          />
        </Suspense>
      ))}
      <Furnishings room={room} />
      {live?.ids.map((id) => (
        // Each visitor's character loads on its own, the first time someone shows up as it.
        <Suspense key={id} fallback={null}>
          <RemoteVisitor id={id} avatar={live.avatars[id] ?? visitorLook(id).avatar} poses={live.poses} emote={live.emotes[id]} />
        </Suspense>
      ))}
      <CameraRig
        room={room}
        walkTo={walkTo}
        spawn={spawn}
        onDoor={onDoor}
        poseRef={poseRef}
        zoomReset={zoomReset}
        onZoomedChange={onZoomedChange}
      />
    </>
  );
}

/** A soft round glow (white centre fading to transparent), shared by every fake light. */
let glowTextureCache: THREE.CanvasTexture | null = null;
function glowTexture(): THREE.CanvasTexture {
  if (glowTextureCache) return glowTextureCache;
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.45, "rgba(255,255,255,0.55)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  glowTextureCache = new THREE.CanvasTexture(canvas);
  return glowTextureCache;
}

/** An additive glow on a surface: how a spotlight's pool of light looks, without a real light. */
function Glow({
  size,
  color,
  opacity,
  ...props
}: {
  size: [number, number];
  color: string;
  opacity: number;
  position: [number, number, number];
  rotation?: [number, number, number];
}) {
  const map = useMemo(() => glowTexture(), []);
  return (
    <mesh {...props}>
      <planeGeometry args={size} />
      <meshBasicMaterial
        map={map}
        color={color}
        transparent
        opacity={opacity}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
        fog={false}
        toneMapped={false}
      />
    </mesh>
  );
}

/** "12 tác phẩm" / "12 works" on signs. */
function worksCount(count: number, lang: Lang): string {
  return lang === "en" ? `${count} ${count === 1 ? "work" : "works"}` : `${count} tác phẩm`;
}

/* ----------------------------------------------------------------------------------------------- room */

/** How a wall is turned so that its front (a plane's +z) faces into the room. */
const WALL_ROTATION: Record<WallId, number> = { west: Math.PI / 2, east: -Math.PI / 2, north: 0, south: Math.PI };

function Room({
  room,
  palette,
  onWalk,
}: {
  room: RoomLayout;
  palette: RoomPalette;
  onWalk: (x: number, z: number) => void;
}) {
  const { length: L, width: W, height: H } = room;
  const isLobby = room.id === "lobby";
  const lang = useLang();
  const en = lang === "en";
  // Lettering painted on the end wall, no box: the museum's name in the hall, the section's name above its
  // main work in a room.
  const lettering = useMemo(
    () =>
      isLobby
        ? textTexture(1024, 480, null, [
            { text: "MINI MUSEUM", font: "700 128px Georgia, 'Times New Roman', serif", color: palette.bannerText, gap: 34 },
            {
              text: en ? "Character drawings by students" : "Tranh vẽ nhân vật của học sinh",
              font: "500 50px system-ui, sans-serif",
              color: palette.bannerSub,
              gap: 26,
            },
            {
              text: en ? "The sections open off both sides of the hall" : "Các khu trưng bày mở ra hai bên sảnh",
              font: "500 36px system-ui, sans-serif",
              color: palette.bannerSub,
              gap: 0,
            },
          ])
        : textTexture(1024, 280, null, [
            {
              text: localName(room.title, lang).toUpperCase(),
              font: "700 104px Georgia, 'Times New Roman', serif",
              color: palette.bannerText,
              gap: 22,
            },
            {
              // A sub-room says where it belongs: "G.1 · Khu Game · 12 tác phẩm".
              text: [
                room.code,
                room.kind === "sub" &&
                  room.section &&
                  (en ? `${themeText(room.section).en} section` : `Khu ${themeText(room.section).vi}`),
                worksCount(room.total, lang),
              ]
                .filter(Boolean)
                .join(" · "),
              font: "500 46px system-ui, sans-serif",
              color: palette.bannerSub,
              gap: 0,
            },
          ]),
    [isLobby, palette, room.title, room.code, room.kind, room.section, room.total, lang, en],
  );
  const letteringSize: [number, number] = isLobby ? [6, 2.81] : [3.4, 0.93];
  const letteringY = isLobby ? H - 2.2 : H - 0.95;

  const onFloorClick = (e: ThreeEvent<MouseEvent>) => {
    if (!isTap(e)) return;
    onWalk(e.point.x, e.point.z);
  };

  // Pilasters on the hall's long walls, between and around the doorways, give the walls a rhythm.
  const pilasterXs = isLobby
    ? [...new Set(room.doors.flatMap((d) => [d.along - 3, d.along + 3]))].filter((x) => Math.abs(x) < L / 2 - 0.5)
    : [];

  return (
    <group>
      {/* Floor: clicking it walks there. */}
      <mesh rotation-x={-Math.PI / 2} onClick={onFloorClick}>
        <planeGeometry args={[L, W]} />
        <meshStandardMaterial color={palette.floor} roughness={isLobby ? 0.55 : 0.8} />
      </mesh>
      {isLobby ? <StoneFloor room={room} palette={palette} /> : <BoardFloor room={room} palette={palette} />}

      <mesh rotation-x={Math.PI / 2} position={[0, H, 0]}>
        <planeGeometry args={[L, W]} />
        <meshStandardMaterial color={palette.ceiling} />
      </mesh>
      {isLobby ? (
        <HallSkylight height={H} palette={palette} />
      ) : (
        room.bays.map((bay) => <Laylight key={bay.x} x={bay.x} length={bay.length - 2.4} width={W * 0.4} height={H} palette={palette} />)
      )}

      {/* Walls: the end wall (east) in the room's accent colour, the others plain. */}
      <Wall position={[0, H / 2, -W / 2]} size={[L, H]} rotationY={0} color={palette.wall} />
      <Wall position={[0, H / 2, W / 2]} size={[L, H]} rotationY={Math.PI} color={palette.wall} />
      <Wall position={[-L / 2, H / 2, 0]} size={[W, H]} rotationY={Math.PI / 2} color={palette.wall} />
      <Wall position={[L / 2, H / 2, 0]} size={[W, H]} rotationY={-Math.PI / 2} color={palette.accent} />
      <Trim room={room} palette={palette} />

      <Glow
        size={[letteringSize[0] + 2.4, letteringSize[1] + 2]}
        color={palette.light}
        opacity={isLobby ? 0.35 : 0.25}
        position={[L / 2 - 0.03, letteringY, 0]}
        rotation={[0, -Math.PI / 2, 0]}
      />
      <mesh position={[L / 2 - 0.02, letteringY, 0]} rotation-y={-Math.PI / 2}>
        <planeGeometry args={letteringSize} />
        <meshBasicMaterial map={lettering} transparent toneMapped={false} fog={false} />
      </mesh>

      {pilasterXs.map((x) =>
        [-1, 1].map((s) => (
          <mesh key={`${x}${s}`} position={[x, H / 2, s * (W / 2 - 0.12)]}>
            <boxGeometry args={[0.6, H, 0.24]} />
            <meshStandardMaterial color={palette.skirting} roughness={0.9} />
          </mesh>
        )),
      )}
      {/* Between two bays: a pier on each side wall and a beam across the ceiling. */}
      {room.dividers.map(({ x }) => (
        <group key={x}>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[x, H / 2, s * (W / 2 - 0.25)]}>
              <boxGeometry args={[0.9, H, 0.5]} />
              <meshStandardMaterial color={palette.skirting} roughness={0.9} />
            </mesh>
          ))}
          <mesh position={[x, H - 0.35, 0]}>
            <boxGeometry args={[0.9, 0.7, W]} />
            <meshStandardMaterial color={palette.skirting} roughness={0.9} />
          </mesh>
        </group>
      ))}
      {isLobby && <FrontDoors room={room} />}
    </group>
  );
}

/** Skirting boards at the foot of every wall and a cornice along the top. */
function Trim({ room, palette }: { room: RoomLayout; palette: RoomPalette }) {
  const { length: L, width: W, height: H } = room;
  const runs: { position: [number, number, number]; size: [number, number, number] }[] = [];
  for (const [y, h, d] of [
    [0.07, 0.14, 0.04],
    [H - 0.14, 0.28, 0.14],
  ] as const) {
    runs.push({ position: [0, y, -W / 2 + d / 2], size: [L, h, d] });
    runs.push({ position: [0, y, W / 2 - d / 2], size: [L, h, d] });
    runs.push({ position: [-L / 2 + d / 2, y, 0], size: [d, h, W] });
    runs.push({ position: [L / 2 - d / 2, y, 0], size: [d, h, W] });
  }
  return (
    <>
      {runs.map((r, i) => (
        <mesh key={i} position={r.position}>
          <boxGeometry args={r.size} />
          <meshStandardMaterial color={palette.skirting} roughness={0.9} />
        </mesh>
      ))}
    </>
  );
}

/** Wooden boards running down the room. */
function BoardFloor({ room, palette }: { room: RoomLayout; palette: RoomPalette }) {
  const { length: L, width: W } = room;
  return (
    <>
      {Array.from({ length: Math.floor(W / 0.5) - 1 }, (_, i) => (
        <mesh key={i} rotation-x={-Math.PI / 2} position={[0, 0.002, -W / 2 + 0.5 * (i + 1)]}>
          <planeGeometry args={[L, 0.012]} />
          <meshStandardMaterial color={palette.floorLine} roughness={0.8} />
        </mesh>
      ))}
    </>
  );
}

/** Large stone tiles with an inlaid border in the hall's accent colour. */
function StoneFloor({ room, palette }: { room: RoomLayout; palette: RoomPalette }) {
  const { length: L, width: W } = room;
  const tile = 1.4;
  const lines: { position: [number, number, number]; size: [number, number] }[] = [];
  for (let x = -L / 2 + tile; x < L / 2 - 0.1; x += tile) lines.push({ position: [x, 0.002, 0], size: [0.012, W] });
  for (let z = -W / 2 + tile; z < W / 2 - 0.1; z += tile) lines.push({ position: [0, 0.002, z], size: [L, 0.012] });
  const inset = 1.1;
  const band = 0.22;
  const border: { position: [number, number, number]; size: [number, number] }[] = [
    { position: [0, 0.003, -W / 2 + inset], size: [L - 2 * inset + band, band] },
    { position: [0, 0.003, W / 2 - inset], size: [L - 2 * inset + band, band] },
    { position: [-L / 2 + inset, 0.003, 0], size: [band, W - 2 * inset + band] },
    { position: [L / 2 - inset, 0.003, 0], size: [band, W - 2 * inset + band] },
  ];
  return (
    <>
      {lines.map((l, i) => (
        <mesh key={i} rotation-x={-Math.PI / 2} position={l.position}>
          <planeGeometry args={l.size} />
          <meshStandardMaterial color={palette.floorLine} roughness={0.6} />
        </mesh>
      ))}
      {border.map((b, i) => (
        <mesh key={`b${i}`} rotation-x={-Math.PI / 2} position={b.position}>
          <planeGeometry args={b.size} />
          <meshStandardMaterial color={palette.accent} roughness={0.5} />
        </mesh>
      ))}
    </>
  );
}

/** A diffusing glass panel in the ceiling, in a recessed frame: soft light from above, like a museum skylight. */
function Laylight({
  x,
  length,
  width,
  height,
  palette,
}: {
  x: number;
  length: number;
  width: number;
  height: number;
  palette: RoomPalette;
}) {
  if (length < 1) return null;
  return (
    <group position={[x, height, 0]}>
      <mesh rotation-x={Math.PI / 2} position={[0, -0.006, 0]}>
        <planeGeometry args={[length + 0.36, width + 0.36]} />
        <meshStandardMaterial color={palette.skirting} />
      </mesh>
      <mesh rotation-x={Math.PI / 2} position={[0, -0.012, 0]}>
        <planeGeometry args={[length, width]} />
        <meshBasicMaterial color={palette.laylight} toneMapped={false} fog={false} />
      </mesh>
      {/* Glazing bars. */}
      {Array.from({ length: Math.max(0, Math.floor(length / 1.2)) }, (_, i) => (
        <mesh key={i} position={[-length / 2 + (length / (Math.floor(length / 1.2) + 1)) * (i + 1), -0.02, 0]}>
          <boxGeometry args={[0.05, 0.02, width]} />
          <meshStandardMaterial color={palette.skirting} />
        </mesh>
      ))}
      <Glow size={[length + 3, width + 3]} color={palette.light} opacity={0.3} position={[0, -0.015, 0]} rotation={[Math.PI / 2, 0, 0]} />
    </group>
  );
}

/** The hall's skylight: a deep square well over the sculpture, with a faint shaft of daylight. */
function HallSkylight({ height: H, palette }: { height: number; palette: RoomPalette }) {
  const size = 4.2;
  const depth = 0.9;
  return (
    <group position={[0, H, 0]}>
      {[
        { position: [0, -depth / 2, -size / 2] as [number, number, number], args: [size + 0.3, depth, 0.15] as [number, number, number] },
        { position: [0, -depth / 2, size / 2] as [number, number, number], args: [size + 0.3, depth, 0.15] as [number, number, number] },
        { position: [-size / 2, -depth / 2, 0] as [number, number, number], args: [0.15, depth, size + 0.3] as [number, number, number] },
        { position: [size / 2, -depth / 2, 0] as [number, number, number], args: [0.15, depth, size + 0.3] as [number, number, number] },
      ].map((b, i) => (
        <mesh key={i} position={b.position}>
          <boxGeometry args={b.args} />
          <meshStandardMaterial color={palette.ceiling} />
        </mesh>
      ))}
      <mesh rotation-x={Math.PI / 2} position={[0, -0.01, 0]}>
        <planeGeometry args={[size, size]} />
        <meshBasicMaterial color={palette.laylight} toneMapped={false} fog={false} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[(s * size) / 6, -0.03, 0]}>
          <boxGeometry args={[0.06, 0.04, size]} />
          <meshStandardMaterial color={palette.skirting} />
        </mesh>
      ))}
      <mesh position={[0, -0.03, 0]}>
        <boxGeometry args={[size, 0.04, 0.06]} />
        <meshStandardMaterial color={palette.skirting} />
      </mesh>
      {/* Shaft of light down to the floor, and the pool it makes there. */}
      <mesh position={[0, -H / 2, 0]}>
        <boxGeometry args={[size * 0.9, H, size * 0.9]} />
        <meshBasicMaterial
          color="#fff3da"
          transparent
          opacity={0.05}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          side={THREE.BackSide}
          fog={false}
        />
      </mesh>
      <Glow size={[size * 1.8, size * 1.8]} color={palette.light} opacity={0.45} position={[0, -H + 0.006, 0]} rotation={[-Math.PI / 2, 0, 0]} />
    </group>
  );
}

/** The museum's glazed front doors in the hall's west wall, with daylight outside. Not a way through. */
function FrontDoors({ room }: { room: RoomLayout }) {
  const w = 2.8;
  const h = 3.6;
  return (
    <group position={[-room.length / 2 + 0.02, 0, 0]} rotation-y={Math.PI / 2}>
      <mesh position={[0, h / 2, 0]}>
        <planeGeometry args={[w, h]} />
        <meshBasicMaterial color="#dfe9ee" toneMapped={false} fog={false} />
      </mesh>
      <Glow size={[w * 1.6, h * 1.3]} color="#ffffff" opacity={0.35} position={[0, h * 0.5, 0.01]} />
      {[-w / 2, 0, w / 2].map((x) => (
        <mesh key={x} position={[x, h / 2, 0.04]}>
          <boxGeometry args={[0.1, h, 0.08]} />
          <meshStandardMaterial color="#3b332c" metalness={0.4} roughness={0.5} />
        </mesh>
      ))}
      {[h, h * 0.72].map((y) => (
        <mesh key={y} position={[0, y, 0.04]}>
          <boxGeometry args={[w + 0.1, 0.1, 0.08]} />
          <meshStandardMaterial color="#3b332c" metalness={0.4} roughness={0.5} />
        </mesh>
      ))}
    </group>
  );
}

function Wall({
  position,
  size,
  rotationY,
  color,
}: {
  position: [number, number, number];
  size: [number, number];
  rotationY: number;
  color: string;
}) {
  return (
    <mesh position={position} rotation-y={rotationY}>
      <planeGeometry args={size} />
      <meshStandardMaterial color={color} roughness={0.95} />
    </mesh>
  );
}

/** Canvas size of the view through a doorway; about the doorways' proportions. */
const VISTA_W = 256;
const VISTA_H = 364;

/**
 * The room behind a doorway, drawn in one-point perspective: its floor, side walls and ceiling running to an
 * end wall in its accent colour. Returns the texture and where (in canvas pixels) its main work hangs.
 */
function vistaTexture(p: RoomPalette, toLobby: boolean): { texture: THREE.CanvasTexture; art: { cx: number; cy: number; maxW: number } } {
  const canvas = document.createElement("canvas");
  canvas.width = VISTA_W;
  canvas.height = VISTA_H;
  const ctx = canvas.getContext("2d")!;
  const fw = 136;
  const fh = fw * (toLobby ? 7 / 13 : 5.2 / 10);
  const eye = 1.6 / (toLobby ? 7 : 5.2);
  const vy = VISTA_H * 0.55;
  const left = (VISTA_W - fw) / 2;
  const right = left + fw;
  const top = vy - fh * (1 - eye);
  const bottom = top + fh;

  const quad = (pts: [number, number][], fill: string | CanvasGradient) => {
    ctx.beginPath();
    ctx.moveTo(...pts[0]);
    for (const pt of pts.slice(1)) ctx.lineTo(...pt);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };
  quad([[0, 0], [VISTA_W, 0], [right, top], [left, top]], p.ceiling);
  quad([[0, VISTA_H], [VISTA_W, VISTA_H], [right, bottom], [left, bottom]], p.floor);
  quad([[0, 0], [left, top], [left, bottom], [0, VISTA_H]], p.wall);
  quad([[VISTA_W, 0], [right, top], [right, bottom], [VISTA_W, VISTA_H]], p.wall);
  // The far side walls are darker than the near ones.
  ctx.globalAlpha = 0.18;
  quad([[VISTA_W, 0], [right, top], [right, bottom], [VISTA_W, VISTA_H]], "#000");
  ctx.globalAlpha = 1;
  quad([[left, top], [right, top], [right, bottom], [left, bottom]], p.accent);
  // Skylight down the middle of the ceiling.
  const sw = 0.2;
  quad(
    [
      [VISTA_W * (0.5 - sw), 0],
      [VISTA_W * (0.5 + sw), 0],
      [VISTA_W / 2 + fw * sw, top - 6],
      [VISTA_W / 2 - fw * sw, top - 6],
    ],
    p.laylight,
  );
  // Floor boards (or tile joints) running toward the end wall.
  ctx.strokeStyle = p.floorLine;
  ctx.lineWidth = 1;
  for (let i = 1; i < 8; i++) {
    const t = i / 8;
    ctx.beginPath();
    ctx.moveTo(VISTA_W * t, VISTA_H);
    ctx.lineTo(left + fw * t, bottom);
    ctx.stroke();
  }
  // Light falling off toward the doorway's edges.
  const shade = ctx.createRadialGradient(VISTA_W / 2, vy, 20, VISTA_W / 2, vy, VISTA_H * 0.7);
  shade.addColorStop(0, "rgba(0,0,0,0)");
  shade.addColorStop(1, "rgba(0,0,0,0.35)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, VISTA_W, VISTA_H);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return { texture, art: { cx: VISTA_W / 2, cy: top + fh * 0.55, maxW: fw * 0.42 } };
}

/** An arched opening, `w` wide and `h` tall at the crown, standing on y = 0 and centred on x = 0. */
function archShape<T extends THREE.Path>(w: number, h: number, shape: T): T {
  const r = w / 2;
  shape.moveTo(-r, 0);
  shape.lineTo(r, 0);
  shape.lineTo(r, h - r);
  shape.absarc(0, h - r, r, 0, Math.PI, false);
  shape.lineTo(-r, 0);
  return shape;
}

/** The opening of an archway (textured with the view through it), and its frame standing out from the wall. */
function useArchGeometry(w: number, h: number, jamb: number, reveal: number) {
  const opening = useMemo(() => {
    const geometry = new THREE.ShapeGeometry(archShape(w, h, new THREE.Shape()), 24);
    // ShapeGeometry's UVs are its x, y in metres: map them onto the 0-1 square of the view texture.
    const pos = geometry.attributes.position;
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      uv[i * 2] = (pos.getX(i) + w / 2) / w;
      uv[i * 2 + 1] = pos.getY(i) / h;
    }
    geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    return geometry;
  }, [w, h]);
  const frame = useMemo(() => {
    const outer = archShape(w + 2 * jamb, h + jamb, new THREE.Shape());
    outer.holes.push(archShape(w, h, new THREE.Path()));
    return new THREE.ExtrudeGeometry(outer, { depth: reveal, bevelEnabled: false, curveSegments: 24 });
  }, [w, h, jamb, reveal]);
  useEffect(
    () => () => {
      opening.dispose();
      frame.dispose();
    },
    [opening, frame],
  );
  return { opening, frame };
}

/**
 * A way through a thick wall, in the colours of the room it leads to, with a sign above and, through the opening,
 * a view of that room with its main work on the far wall. A door has square jambs and a lintel; an archway (into a
 * sub-room) is open and rounded, so it reads as part of the same wing rather than a separate space. Clicking it,
 * or walking into it (see CameraRig), goes through.
 */
function Doorway({
  door,
  room,
  to,
  toLobby,
  onEnter,
}: {
  door: Door;
  room: RoomLayout;
  to: RoomPalette;
  toLobby: boolean;
  onEnter: (door: Door) => void;
}) {
  const { width: w, height: h, title, count } = door;
  const arch = door.kind === "arch";
  const big = room.id === "lobby";
  const lang = useLang();
  const sign = useMemo(
    () =>
      textTexture(768, 192, to.accent, [
        {
          text: localName(title, lang).toUpperCase(),
          font: `700 ${arch ? 56 : 64}px system-ui, sans-serif`,
          color: to.bannerText,
          gap: count === undefined ? 0 : 10,
        },
        ...(count === undefined
          ? []
          : [{ text: worksCount(count, lang), font: "500 40px system-ui, sans-serif", color: to.bannerSub, gap: 0 }]),
      ]),
    [to, title, count, arch, lang],
  );
  const vista = useMemo(() => vistaTexture(to, toLobby), [to, toLobby]);
  const handlers = {
    onClick: (e: ThreeEvent<MouseEvent>) => {
      if (!isTap(e)) return;
      e.stopPropagation();
      onEnter(door);
    },
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      document.body.style.cursor = "pointer";
    },
    onPointerOut: () => {
      document.body.style.cursor = "";
    },
  };

  const { x, z } = doorPlacement(room, door);
  const jamb = big ? 0.28 : 0.2;
  const reveal = big ? 0.45 : 0.35;
  const signSize: [number, number] = big ? [2.8, 0.7] : arch ? [2.4, 0.6] : [2, 0.5];
  const archGeometry = useArchGeometry(w, h, jamb, reveal);
  return (
    <group position={[x, 0, z]} rotation-y={WALL_ROTATION[door.wall]}>
      <group {...handlers}>
        {/* The opening, with the next room seen through it. */}
        {arch ? (
          <mesh geometry={archGeometry.opening} position-z={0.01}>
            <meshBasicMaterial map={vista.texture} toneMapped={false} fog={false} />
          </mesh>
        ) : (
          <mesh position={[0, h / 2, 0.01]}>
            <planeGeometry args={[w, h]} />
            <meshBasicMaterial map={vista.texture} toneMapped={false} fog={false} />
          </mesh>
        )}
        {door.peek && (
          <Suspense fallback={null}>
            <PeekArt
              url={door.peek}
              position={[(vista.art.cx / VISTA_W - 0.5) * w, h - (vista.art.cy / VISTA_H) * h, 0.015]}
              maxWidth={(vista.art.maxW / VISTA_W) * w}
              maxHeight={(vista.art.maxW / VISTA_H) * h * 1.2}
            />
          </Suspense>
        )}
        {/* Sign above the opening. */}
        <mesh position={[0, h + (big ? 0.75 : arch ? 0.6 : 0.55), 0.03]}>
          <planeGeometry args={signSize} />
          <meshBasicMaterial map={sign} toneMapped={false} fog={false} />
        </mesh>
      </group>
      <Glow size={[w * 1.2, h * 1.1]} color={to.light} opacity={0.3} position={[0, h * 0.45, 0.02]} />
      {arch ? (
        <mesh geometry={archGeometry.frame}>
          <meshStandardMaterial color={to.accent} roughness={0.6} />
        </mesh>
      ) : (
        <>
          {/* Jambs and lintel stand out from the wall, so the doorway reads as a passage through it. */}
          {[-1, 1].map((s) => (
            <mesh key={s} position={[(s * (w + jamb)) / 2, h / 2, reveal / 2]}>
              <boxGeometry args={[jamb, h + jamb, reveal]} />
              <meshStandardMaterial color={to.accent} roughness={0.6} />
            </mesh>
          ))}
          <mesh position={[0, h + jamb / 2, reveal / 2]}>
            <boxGeometry args={[w + 2 * jamb, jamb, reveal]} />
            <meshStandardMaterial color={to.accent} roughness={0.6} />
          </mesh>
        </>
      )}
      {/* Threshold stone, and the next room's light spilling onto the floor. */}
      <mesh position={[0, 0.01, reveal / 2]}>
        <boxGeometry args={[w, 0.02, reveal]} />
        <meshStandardMaterial color={to.floor} roughness={0.7} />
      </mesh>
      <Glow size={[w + 1, 2]} color={to.light} opacity={0.3} position={[0, 0.006, 1]} rotation={[-Math.PI / 2, 0, 0]} />
    </group>
  );
}

/** The next room's main work, small on the far wall of the view through a doorway. */
function PeekArt({
  url,
  position,
  maxWidth,
  maxHeight,
}: {
  url: string;
  position: [number, number, number];
  maxWidth: number;
  maxHeight: number;
}) {
  const texture = useTexture(url, (loaded) => {
    loaded.colorSpace = THREE.SRGBColorSpace;
  });
  const image = texture.image as { width: number; height: number };
  const aspect = image.width / image.height;
  const width = Math.min(maxWidth, maxHeight * aspect);
  const height = width / aspect;
  return (
    <group position={position}>
      <mesh>
        <planeGeometry args={[width * 1.16, height + width * 0.16]} />
        <meshBasicMaterial color={COLORS.frame} toneMapped={false} fog={false} />
      </mesh>
      <mesh position={[0, 0, 0.002]}>
        <planeGeometry args={[width, height]} />
        <meshBasicMaterial map={texture} toneMapped={false} fog={false} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------------------------------- paintings */

const ACCENT = "#9a3b2e";
const listenTextures: Partial<Record<string, THREE.CanvasTexture>> = {};

/** The speaker button's face: "🔈 Nghe", or "■ Dừng" while playing. Textures shared by every painting. */
function listenTexture(playing: boolean, lang: Lang): THREE.CanvasTexture {
  const key = `${playing ? "playing" : "idle"}-${lang}`;
  const cached = listenTextures[key];
  if (cached) return cached;
  const canvas = document.createElement("canvas");
  canvas.width = 340;
  canvas.height = 130;
  const ctx = canvas.getContext("2d")!;
  const fg = playing ? "#ffffff" : ACCENT;
  ctx.fillStyle = playing ? ACCENT : COLORS.plaque;
  ctx.strokeStyle = ACCENT;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.roundRect(4, 4, 332, 122, 61);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = fg;
  ctx.strokeStyle = fg;
  if (playing) {
    ctx.fillRect(58, 43, 44, 44);
  } else {
    // Speaker: box and cone, then two sound waves.
    ctx.beginPath();
    ctx.moveTo(44, 50);
    ctx.lineTo(62, 50);
    ctx.lineTo(86, 30);
    ctx.lineTo(86, 100);
    ctx.lineTo(62, 80);
    ctx.lineTo(44, 80);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 7;
    ctx.lineCap = "round";
    for (const r of [18, 34]) {
      ctx.beginPath();
      ctx.arc(88, 65, r, -Math.PI / 4, Math.PI / 4);
      ctx.stroke();
    }
  }
  ctx.font = "700 50px system-ui, sans-serif";
  ctx.textBaseline = "middle";
  const label = lang === "en" ? (playing ? "Stop" : "Listen") : playing ? "Dừng" : "Nghe";
  ctx.fillText(label, 146, 68, 180);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  listenTextures[key] = texture;
  return texture;
}

function Painting({
  item,
  hovered,
  active,
  ceilingHeight,
  onHover,
  onSelect,
  listening,
  onListen,
  process,
  onProcessDone,
}: {
  item: PlacedArtwork;
  hovered: boolean;
  active: boolean;
  ceilingHeight: number;
  onHover: (index: number | null) => void;
  onSelect: (index: number) => void;
  listening: boolean;
  onListen: (index: number) => void;
  process: ProcessPlay | null;
  onProcessDone: (id: number) => void;
}) {
  const frames = item.artwork.processFrames;
  const lang = useLang();
  // Fetch the process photos while walking up to the painting, so the reveal starts on time.
  useEffect(() => {
    if (frames && active) useTexture.preload(frames);
  }, [frames, active]);

  // The small copy made for 3D when there is one: a full-size image per painting is too much for phones.
  const texture = useTexture(item.artwork.textureUrl ?? item.artwork.imageUrl, (loaded) => {
    loaded.colorSpace = THREE.SRGBColorSpace;
    loaded.anisotropy = 4;
  });

  const plaque = useMemo(
    () =>
      textTexture(640, 300, COLORS.plaque, [
        { text: item.artwork.title, font: "700 44px system-ui, sans-serif", color: "#231d16", gap: 22, wrap: 560 },
        { text: item.artwork.artistName, font: "500 34px system-ui, sans-serif", color: "#5c5246", gap: 14 },
        {
          text: [themeText(item.artwork.theme)[lang], item.artwork.medium && mediumText(item.artwork.medium)[lang]]
            .filter(Boolean)
            .join(" · ")
            .toUpperCase(),
          font: "700 26px system-ui, sans-serif",
          color: "#9a3b2e",
          gap: 0,
        },
      ]),
    [item.artwork, lang],
  );

  const { width: w, height: h } = item;
  const handlers = {
    onClick: (e: ThreeEvent<MouseEvent>) => {
      if (!isTap(e)) return;
      e.stopPropagation();
      onSelect(item.index);
    },
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      onHover(item.index);
      document.body.style.cursor = "pointer";
    },
    onPointerOut: () => {
      onHover(null);
      document.body.style.cursor = "";
    },
  };

  return (
    <group position={item.position} rotation-y={item.rotationY}>
      {/* Spotlight on the wall around the painting; brighter when hovered or being narrated. */}
      <Glow
        size={[w + 2.6, h + 2.8]}
        color="#ffd9a0"
        opacity={active ? 1 : hovered ? 0.85 : 0.6}
        position={[0, 0.2, -0.045]}
      />
      {/* Gold frame, cream mat, then the painting itself (unlit, so its colours stay true). */}
      <mesh position={[0, 0, 0]} {...handlers}>
        <boxGeometry args={[w + 0.34, h + 0.34, 0.06]} />
        <meshStandardMaterial
          color={COLORS.frame}
          metalness={0.2}
          roughness={0.45}
          emissive={active || hovered ? "#8a6a2a" : "#4a3818"}
        />
      </mesh>
      <mesh position={[0, 0, 0.01]}>
        <boxGeometry args={[w + 0.18, h + 0.18, 0.06]} />
        <meshBasicMaterial color="#f4eee2" fog={false} />
      </mesh>
      <mesh position={[0, 0, 0.042]} {...handlers}>
        <planeGeometry args={[w, h]} />
        <meshBasicMaterial map={texture} toneMapped={false} fog={false} />
      </mesh>
      {frames && process && (
        <Suspense fallback={null}>
          <ProcessLayers key={process.id} frames={frames} width={w} height={h} onDone={() => onProcessDone(process.id)} />
        </Suspense>
      )}
      {/* Wall label beside the painting, at reading height. */}
      <mesh position={[w / 2 + 0.55, -0.35, 0.01]} {...handlers}>
        <planeGeometry args={[0.6, 0.28]} />
        <meshBasicMaterial map={plaque} toneMapped={false} fog={false} />
      </mesh>
      {/* Speaker button centred under the frame (the label beside it is off screen on a portrait phone): tap to
          hear this painting, as with an audio-guide stand. */}
      <mesh
        position={[0, -h / 2 - 0.3, 0.012]}
        onClick={(e) => {
          if (!isTap(e)) return;
          e.stopPropagation();
          onListen(item.index);
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          document.body.style.cursor = "";
        }}
      >
        <planeGeometry args={[0.4, 0.153]} />
        <meshBasicMaterial map={listenTexture(listening, lang)} transparent toneMapped={false} fog={false} />
      </mesh>
      <SpotFixture target={[0, 0, 0.05]} from={[0, ceilingHeight - item.position[1] - 0.12, 1.1]} />
      {/* Pool of light on the floor in front of the painting. */}
      <Glow
        size={[2.6, 2.6]}
        color="#ffe2b8"
        opacity={active ? 0.55 : 0.35}
        position={[0, -item.position[1] + 0.005, 0.9]}
        rotation={[-Math.PI / 2, 0, 0]}
      />
    </group>
  );
}

/**
 * The drawing process played on the wall, over the painting: two layers, the current step and the next
 * one fading in over it, on the same timeline as the 2D player. Unmounts at the end, leaving the painting
 * (which is the last step).
 */
function ProcessLayers({
  frames,
  width,
  height,
  onDone,
}: {
  frames: string[];
  width: number;
  height: number;
  onDone: () => void;
}) {
  const textures = useTexture(frames, (loaded) => {
    for (const t of Array.isArray(loaded) ? loaded : [loaded]) t.colorSpace = THREE.SRGBColorSpace;
  });
  const baseMaterial = useRef<THREE.MeshBasicMaterial>(null);
  const nextMaterial = useRef<THREE.MeshBasicMaterial>(null);
  const startedAt = useRef<number | null>(null);
  const done = useRef(false);

  useFrame(({ clock }) => {
    const now = clock.elapsedTime * 1000;
    startedAt.current ??= now; // counted from the first frame shown, not from when loading began
    const t = now - startedAt.current;
    const { base, next, alpha } = frameAt(t, textures.length);
    const bm = baseMaterial.current;
    const nm = nextMaterial.current;
    if (!bm || !nm) return;
    bm.map = textures[base];
    nm.map = textures[next ?? base];
    nm.opacity = next === null ? 0 : alpha;
    if (t > totalMs(textures.length) && !done.current) {
      done.current = true;
      onDone();
    }
  });

  return (
    <>
      <mesh position={[0, 0, 0.043]}>
        <planeGeometry args={[width, height]} />
        <meshBasicMaterial ref={baseMaterial} map={textures[0]} toneMapped={false} fog={false} />
      </mesh>
      <mesh position={[0, 0, 0.044]}>
        <planeGeometry args={[width, height]} />
        <meshBasicMaterial
          ref={nextMaterial}
          map={textures[0]}
          transparent
          opacity={0}
          depthWrite={false}
          toneMapped={false}
          fog={false}
        />
      </mesh>
    </>
  );
}

/** A small ceiling spotlight aimed at the painting, with a faint beam of light. */
function SpotFixture({ from, target }: { from: [number, number, number]; target: [number, number, number] }) {
  const { beamPosition, beamQuaternion, length, headQuaternion } = useMemo(() => {
    const a = new THREE.Vector3(...from);
    const b = new THREE.Vector3(...target);
    const dir = b.clone().sub(a);
    const length = dir.length();
    dir.normalize();
    // Cone tip (+y) at the lamp, open end toward the painting.
    const beamQuaternion = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
    const headQuaternion = beamQuaternion.clone();
    return { beamPosition: a.clone().add(b).multiplyScalar(0.5), beamQuaternion, length, headQuaternion };
  }, [from, target]);

  return (
    <group>
      <mesh position={from} quaternion={headQuaternion}>
        <cylinderGeometry args={[0.07, 0.1, 0.22, 16]} />
        <meshStandardMaterial color="#26211d" metalness={0.5} roughness={0.4} />
      </mesh>
      <mesh position={beamPosition} quaternion={beamQuaternion}>
        <coneGeometry args={[1.1, length, 32, 1, true]} />
        <meshBasicMaterial
          color="#ffe7c2"
          transparent
          opacity={0.045}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          side={THREE.DoubleSide}
          fog={false}
        />
      </mesh>
    </group>
  );
}

/* --------------------------------------------------------------------------------- furniture, visitors */

function Furnishings({ room }: { room: RoomLayout }) {
  const { length: L, items } = room;
  const half = L / 2;
  // Placed by layout.ts, which also makes them solid to walk into.
  const placed = room.furniture.map((f) => {
    const key = `${f.kind}${f.x},${f.z}`;
    const at: [number, number, number] = [f.x, 0, f.z];
    switch (f.kind) {
      case "bench":
        return <Model key={key} url={MODELS.bench} height={0.85} position={at} />;
      case "plant":
        return <Model key={key} url={MODELS.plant} height={1.6} position={at} />;
      case "plinth":
        return (
          <group key={key}>
            <Model url={MODELS.plinth} height={0.9} position={at} />
            <Model url={MODELS.sculpture} height={0.9} position={[f.x, 0.9, f.z]} rotationY={-Math.PI / 2} />
          </group>
        );
      case "elder":
        return <Character key={key} avatar={EXTRAS.elder} position={at} rotationY={f.rotationY} />;
      case "kid":
        return <Character key={key} avatar={EXTRAS.kid} height={1.25} position={at} rotationY={f.rotationY} />;
    }
  });

  if (room.id === "lobby") return <group>{placed}</group>;

  const standBy = (i: number, offset: number) => {
    const item = items[i];
    if (!item || item.feature) return null;
    const north = item.wall === "north";
    return {
      position: [item.view.x + offset, 0, item.view.z + (north ? -0.6 : 0.6)] as [number, number, number],
      // Characters face +z; turn them to look at their painting.
      rotationY: north ? Math.PI : 0,
    };
  };
  const gentleman = standBy(1, 0.7);
  const child = standBy(4, -0.5);
  const walkFrom = -half + 6;
  const walkTo = half - 5;

  // The visitors standing at paintings and the one strolling are not solid: they hide as the camera comes near.
  return (
    <group>
      {placed}
      {gentleman && (
        <Bystander at={gentleman.position}>
          <Character avatar={EXTRAS.elder} {...gentleman} />
        </Bystander>
      )}
      {child && (
        <Bystander at={child.position}>
          <Character avatar={EXTRAS.teen} height={1.3} {...child} />
        </Bystander>
      )}
      {/* Strolls along the south side, starting mid-room so it never blocks the entrance view. */}
      {walkTo - walkFrom > 2 && (
        <Walker avatar={EXTRAS.stroller} z={1.7} fromX={walkFrom} toX={walkTo} speed={0.8} />
      )}
    </group>
  );
}

/** A copy of a GLB scene, scaled to a real-world height and stood on the floor. Skinned models are cloned properly. */
function useStandingCopy(scene: THREE.Object3D, height: number) {
  return useMemo(() => {
    const object = cloneSkinned(scene);
    object.traverse((child) => {
      // Decorations and characters never take clicks, so they don't block the floor or the paintings.
      child.raycast = () => {};
    });
    const box = new THREE.Box3().setFromObject(object);
    const size = box.getSize(new THREE.Vector3());
    const scale = size.y > 0 ? height / size.y : 1;
    return { object, scale, lift: -box.min.y * scale };
  }, [scene, height]);
}

/** A piece of furniture or decoration. */
function Model({
  url,
  height,
  position,
  rotationY = 0,
}: {
  url: string;
  height: number;
  position: [number, number, number];
  rotationY?: number;
}) {
  const gltf = useGLTF(url);
  const { object, scale, lift } = useStandingCopy(gltf.scene, height);
  return (
    <group position={[position[0], position[1] + lift, position[2]]} rotation-y={rotationY}>
      <group scale={scale}>
        <primitive object={object} />
      </group>
    </group>
  );
}

/**
 * A character (avatars.ts), standing or walking. All share one skeleton, so the same two animation files,
 * loaded once, drive every character. Characters face +z.
 */
function Character({
  avatar,
  height = AVATAR_HEIGHT,
  position = [0, 0, 0],
  rotationY = 0,
  walking = false,
}: {
  avatar: AvatarId;
  height?: number;
  position?: [number, number, number];
  rotationY?: number;
  walking?: boolean;
}) {
  const gltf = useGLTF(avatarModel(avatar));
  const idle = useGLTF(AVATAR_ANIMATIONS.idle);
  const walk = useGLTF(AVATAR_ANIMATIONS.walk);
  const clips = useMemo(() => [...idle.animations, ...walk.animations], [idle.animations, walk.animations]);
  const { object, scale, lift } = useStandingCopy(gltf.scene, height);

  const ref = useRef<THREE.Group>(null);
  const { actions } = useAnimations(clips, ref);
  useEffect(() => {
    const action = actions[walking ? AVATAR_CLIPS.walk : AVATAR_CLIPS.idle];
    action?.reset().fadeIn(0.25).play();
    return () => {
      action?.fadeOut(0.25);
    };
  }, [actions, walking]);

  return (
    <group position={[position[0], position[1] + lift, position[2]]} rotation-y={rotationY}>
      <group ref={ref} scale={scale}>
        <primitive object={object} />
      </group>
    </group>
  );
}

/** Hide the walking visitor when it comes this close (metres) to the camera. */
const NEAR_CAMERA_M = 1.3;

/**
 * A visitor standing at a painting. Hidden while the camera is closer than an arm's length or so, so looking
 * at the same painting never puts them right in front of the lens.
 */
function Bystander({ at, children }: { at: [number, number, number]; children: React.ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ camera }) => {
    if (ref.current) ref.current.visible = Math.hypot(camera.position.x - at[0], camera.position.z - at[2]) > NEAR_CAMERA_M + 0.4;
  });
  return <group ref={ref}>{children}</group>;
}

/** A visitor strolling up and down the hall. */
function Walker({
  avatar,
  z,
  fromX,
  toX,
  speed,
}: {
  avatar: AvatarId;
  z: number;
  fromX: number;
  toX: number;
  speed: number;
}) {
  const ref = useRef<THREE.Group>(null);
  const state = useRef({ x: fromX, dir: 1 });
  useFrame(({ camera }, delta) => {
    const s = state.current;
    s.x += s.dir * speed * Math.min(delta, 0.05);
    if (s.x > toX) s.dir = -1;
    if (s.x < fromX) s.dir = 1;
    if (ref.current) {
      ref.current.position.x = s.x;
      ref.current.rotation.y = s.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      // Its path crosses the spots where visitors stand to look at the right-hand wall: rather than walk
      // through the camera and fill the screen, it is hidden while closer than an arm's length or so.
      ref.current.visible = Math.hypot(camera.position.x - s.x, camera.position.z - z) > NEAR_CAMERA_M;
    }
  });
  return (
    <group ref={ref} position={[fromX, 0, z]}>
      <Character avatar={avatar} walking />
    </group>
  );
}

/**
 * Another visitor, live: glides smoothly to each position received, walks while moving, stands idle
 * otherwise, with their name above and their emote for a few seconds.
 */
function RemoteVisitor({
  id,
  avatar,
  poses,
  emote,
}: {
  id: string;
  avatar: AvatarId;
  poses: RefObject<Map<string, RemotePose>>;
  emote?: ShownEmote;
}) {
  const lang = useLang();
  const name = useMemo(() => visitorLook(id, lang).name, [id, lang]);
  const ref = useRef<THREE.Group>(null);
  const tag = useRef<HTMLDivElement>(null);
  const shown = useRef<{ x: number; z: number; yaw: number; speed: number } | null>(null);
  const movingRef = useRef(false);
  const [moving, setMoving] = useState(false);

  useFrame(({ camera }, rawDelta) => {
    const group = ref.current;
    if (!group) return;
    const target = poses.current?.get(id);
    let s = shown.current;
    if (target && (!s || Math.hypot(target.x - s.x, target.z - s.z) > 6)) {
      // First position, or a jump (through a door): appear there at once.
      s = shown.current = { x: target.x, z: target.z, yaw: target.yaw, speed: 0 };
    } else if (target && s) {
      const dt = Math.min(rawDelta, 0.1);
      const k = 1 - Math.exp(-6 * dt);
      const dx = (target.x - s.x) * k;
      const dz = (target.z - s.z) * k;
      s.x += dx;
      s.z += dz;
      s.yaw += shortestAngle(target.yaw - s.yaw) * k;
      s.speed += (Math.hypot(dx, dz) / Math.max(dt, 1e-3) - s.speed) * Math.min(1, 8 * dt);
    }
    const near = s ? Math.hypot(camera.position.x - s.x, camera.position.z - s.z) < NEAR_CAMERA_M : true;
    group.visible = Boolean(s) && !near;
    if (tag.current) tag.current.style.visibility = group.visible ? "visible" : "hidden";
    if (!s) return;
    group.position.set(s.x, 0, s.z);
    // Characters face +z; the camera looks toward -z at yaw 0, so they turn half a turn more.
    group.rotation.y = s.yaw + Math.PI;
    const nowMoving = movingRef.current ? s.speed > 0.15 : s.speed > 0.4;
    if (nowMoving !== movingRef.current) {
      movingRef.current = nowMoving;
      setMoving(nowMoving);
    }
  });

  return (
    <group ref={ref} visible={false}>
      <Character avatar={avatar} walking={moving} />
      <Html position={[0, AVATAR_HEIGHT + 0.3, 0]} center distanceFactor={8} zIndexRange={[5, 0]} pointerEvents="none">
        <div ref={tag} style={{ visibility: "hidden" }} className="flex select-none flex-col items-center gap-1">
          {emote && (
            <span key={emote.key} className="animate-[emote-pop_3s_ease-out_forwards] text-4xl drop-shadow">
              {emote.emoji}
            </span>
          )}
          <span className="whitespace-nowrap rounded-full bg-black/60 px-2.5 py-0.5 text-sm font-semibold text-white">
            {name}
          </span>
        </div>
      </Html>
    </group>
  );
}

/* --------------------------------------------------------------------------------------------- camera */

/** How close to the walkable edge in front of a doorway counts as walking into it. */
const DOOR_ZONE_M = 0.3;
/** A walk to a spot that has not got closer for this long ignores the furniture (a safety net: the tour never stalls). */
const STUCK_S = 1.5;

type Goal = {
  x: number;
  z: number;
  yaw?: number;
  pitch: number;
  id: number;
  /** Moved out of the furniture yet (on the first frame). */
  cleared: boolean;
  /** Closest it has come, and for how long it has not come closer. */
  closest: number;
  stuckFor: number;
  ghost: boolean;
};

/**
 * First-person camera.
 * - Drag (mouse or finger) to look around.
 * - Pinch with two fingers, or turn the mouse wheel, to zoom in on what is in front (src/lib/gallery-3d/zoom.ts).
 *   Walking somewhere, going through a door or `zoomReset` brings the view back to normal.
 * - W/S or ↑/↓ to walk, A/D to step sideways, ←/→ to turn.
 * - A walk request (clicking the floor or a painting) glides the visitor there, round the furniture (obstacles.ts).
 * - Furniture is solid: walking into it with the keys slides along it.
 * - A spawn request (after going through a door) puts the visitor there at once.
 * - Walking into a doorway calls `onDoor`.
 */
function CameraRig({
  room,
  walkTo,
  spawn,
  onDoor,
  poseRef,
  zoomReset,
  onZoomedChange,
}: {
  room: RoomLayout;
  walkTo: WalkRequest | null;
  spawn: SpawnRequest | null;
  onDoor: (door: Door) => void;
  poseRef?: RefObject<Pose | null>;
  zoomReset: number;
  onZoomedChange: (zoomed: boolean) => void;
}) {
  const { camera, gl } = useThree();
  const look = useRef({ yaw: room.start.yaw, pitch: 0 });
  const pos = useRef(new THREE.Vector2(room.start.x, room.start.z));
  const goal = useRef<Goal | null>(null);
  /** Off once a doorway has been used, until the visitor is placed in the next room. */
  const doorsArmed = useRef(true);
  const callbacks = useRef({ onDoor, onZoomedChange });
  useEffect(() => {
    callbacks.current = { onDoor, onZoomedChange };
  }, [onDoor, onZoomedChange]);
  /** Magnification: `target` follows the fingers or the wheel, `current` eases toward it every frame. */
  const zoom = useRef({ target: 1, current: 1, reported: false });
  const keys = useRef(new Set<string>());
  const drag = useRef({ active: false, x: 0, y: 0 });

  // Must run before the walk effect: entering a room and walking to a painting there can arrive together. Layout
  // effects, so no frame sees the new room with the old position (a deferred effect let a follower of a group, moved
  // by a network message, stand in the new room's doorway for a frame and walk straight back out).
  useLayoutEffect(() => {
    if (!spawn) return;
    pos.current.set(spawn.x, spawn.z);
    look.current = { yaw: spawn.yaw, pitch: 0 };
    goal.current = null;
    doorsArmed.current = true;
    zoom.current.target = 1;
  }, [spawn]);

  useLayoutEffect(() => {
    if (!walkTo) return;
    goal.current = {
      x: walkTo.x,
      z: walkTo.z,
      yaw: walkTo.yaw,
      pitch: walkTo.pitch ?? 0,
      id: walkTo.id,
      cleared: false,
      closest: Infinity,
      stuckFor: 0,
      ghost: false,
    };
    zoom.current.target = 1;
  }, [walkTo]);

  useEffect(() => {
    zoom.current.target = 1;
  }, [zoomReset]);

  useEffect(() => {
    const el = gl.domElement;
    const d = drag.current;
    const z = zoom.current;
    /** Fingers (or the mouse) currently pressed on the room, by pointer id. */
    const down = new Map<number, { x: number; y: number }>();
    let pinchFrom = 0;
    const spread = () => {
      const [a, b] = [...down.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };

    const onDown = (e: PointerEvent) => {
      if (e.target !== el) return;
      down.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (down.size === 2) {
        // A second finger: stop looking around and pinch instead.
        d.active = false;
        pinchFrom = spread();
        pinch.until = Infinity;
        return;
      }
      if (down.size > 2) return;
      d.active = true;
      d.x = e.clientX;
      d.y = e.clientY;
    };
    const onMove = (e: PointerEvent) => {
      const p = down.get(e.pointerId);
      if (p) {
        p.x = e.clientX;
        p.y = e.clientY;
      }
      if (down.size >= 2 && pinchFrom > 0) {
        if (!p) return;
        const now = spread();
        z.target = pinchZoom(z.target, pinchFrom, now);
        pinchFrom = now;
        return;
      }
      if (!d.active) return;
      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      d.x = e.clientX;
      d.y = e.clientY;
      // Zoomed in, the same drag turns the view less, so what is under the finger stays under it.
      const turn = 1 / z.current;
      look.current.yaw += dx * 0.005 * turn;
      look.current.pitch = THREE.MathUtils.clamp(look.current.pitch + dy * 0.004 * turn, -0.6, 0.6);
      if (goal.current && Math.abs(dx) + Math.abs(dy) > 1) goal.current.yaw = undefined;
    };
    const onUp = (e: PointerEvent) => {
      down.delete(e.pointerId);
      if (pinchFrom > 0 && down.size < 2) {
        pinchFrom = 0;
        pinch.until = performance.now() + PINCH_SETTLE_MS;
        // One finger left on the screen carries on looking around from where it is, without a jump.
        const [rest] = [...down.values()];
        if (rest) {
          d.active = true;
          d.x = rest.x;
          d.y = rest.y;
        }
        return;
      }
      if (down.size === 0) d.active = false;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      z.target = wheelZoom(z.target, e.deltaY);
    };
    const movementKeys = new Set(["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"]);
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable=true]")) return;
      const key = e.key.toLowerCase();
      if (!movementKeys.has(key)) return;
      e.preventDefault();
      keys.current.add(key);
    };
    const onKeyUp = (e: KeyboardEvent) => keys.current.delete(e.key.toLowerCase());
    const onBlur = () => keys.current.clear();

    el.addEventListener("pointerdown", onDown);
    el.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("wheel", onWheel);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [gl]);

  useFrame((state, rawDelta) => {
    // Real time down to 10 frames a second, so a slow phone walks and tours at the same pace as a fast one; the cap
    // only stops a jump after the tab was hidden. (At 0.05 every phone under 20 fps walked in slow motion.)
    const dt = Math.min(rawDelta, 0.1);
    const k = keys.current;
    const l = look.current;
    const p = pos.current;

    const forward = (k.has("w") || k.has("arrowup") ? 1 : 0) - (k.has("s") || k.has("arrowdown") ? 1 : 0);
    const strafe = (k.has("d") ? 1 : 0) - (k.has("a") ? 1 : 0);
    const turn = (k.has("arrowleft") ? 1 : 0) - (k.has("arrowright") ? 1 : 0);

    if (forward || strafe || turn) goal.current = null;
    l.yaw += turn * 1.8 * dt;
    if (forward || strafe) {
      const speed = 2.6 * dt;
      p.x += (-Math.sin(l.yaw) * forward + Math.cos(l.yaw) * strafe) * speed;
      p.y += (-Math.cos(l.yaw) * forward - Math.sin(l.yaw) * strafe) * speed;
    }

    const g = goal.current;
    if (g) {
      // A spot clicked on the floor under a bench: stand beside it instead. Done here, where `room` is current.
      if (!g.cleared) {
        Object.assign(g, pushOut(room.obstacles, room.bounds, g));
        g.cleared = true;
      }
      const dist = Math.hypot(g.x - p.x, g.z - p.y);
      const step = Math.min(dist, Math.max(0.6, dist * 2.2) * dt);
      if (dist > 0.001) {
        // Round the furniture in the way; a walk that stops getting closer (it should not) goes straight.
        const next = g.ghost
          ? { x: p.x + ((g.x - p.x) / dist) * step, z: p.y + ((g.z - p.y) / dist) * step }
          : stepToward(room.obstacles, room.bounds, { x: p.x, z: p.y }, g, step);
        p.set(next.x, next.z);
      }
      if (dist < g.closest - 0.05) {
        g.closest = dist;
        g.stuckFor = 0;
      } else if ((g.stuckFor += dt) > STUCK_S) {
        g.ghost = true;
      }
      let yawDone = true;
      if (g.yaw !== undefined) {
        const diff = shortestAngle(g.yaw - l.yaw);
        l.yaw += diff * (1 - Math.exp(-5 * dt));
        l.pitch += (g.pitch - l.pitch) * (1 - Math.exp(-5 * dt));
        yawDone = Math.abs(diff) < 0.005;
      }
      if (dist < 0.01 && yawDone) {
        goal.current = null;
      }
    }

    const b = room.bounds;
    p.x = THREE.MathUtils.clamp(p.x, b.minX, b.maxX);
    p.y = THREE.MathUtils.clamp(p.y, b.minZ, b.maxZ);
    // Walking into furniture with the keys slides along it.
    if (!goal.current?.ghost) {
      const out = pushOut(room.obstacles, b, { x: p.x, z: p.y });
      p.set(out.x, out.z);
    }

    // Pressed up against a doorway (walking or clicking the floor in front of it): go through.
    if (doorsArmed.current) {
      for (const door of room.doors) {
        const across = door.wall === "west" || door.wall === "east" ? p.y : p.x;
        const atWall =
          door.wall === "west"
            ? p.x <= b.minX + DOOR_ZONE_M
            : door.wall === "east"
              ? p.x >= b.maxX - DOOR_ZONE_M
              : door.wall === "north"
                ? p.y <= b.minZ + DOOR_ZONE_M
                : p.y >= b.maxZ - DOOR_ZONE_M;
        if (atWall && Math.abs(across - door.along) < door.width / 2) {
          doorsArmed.current = false;
          goal.current = null;
          keys.current.clear();
          callbacks.current.onDoor(door);
          break;
        }
      }
    }

    camera.position.set(p.x, EYE_HEIGHT, p.y);
    camera.rotation.set(l.pitch, l.yaw, 0, "YXZ");

    // Ease the zoom toward where the fingers or the wheel left it; touch the projection only while it changes.
    const zm = zoom.current;
    if (zm.current !== zm.target) {
      zm.current += (zm.target - zm.current) * (1 - Math.exp(-12 * dt));
      if (Math.abs(zm.target - zm.current) < 0.002) zm.current = zm.target;
      const cam = state.camera as THREE.PerspectiveCamera;
      cam.fov = fovForZoom(zm.current);
      cam.updateProjectionMatrix();
      const zoomed = zm.current > ZOOMED_ABOVE;
      if (zoomed !== zm.reported) {
        zm.reported = zoomed;
        callbacks.current.onZoomedChange(zoomed);
      }
    }
    if (poseRef) {
      const pose = (poseRef.current ??= { x: 0, z: 0, yaw: 0 });
      pose.x = p.x;
      pose.z = p.y;
      pose.yaw = l.yaw;
    }
  });

  return null;
}

function shortestAngle(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/* ------------------------------------------------------------------------------------------ utilities */

type TextLine = { text: string; font: string; color: string; gap: number; wrap?: number };

/** Draws a few centred lines of text onto a canvas, for wall labels, signs and wall lettering. */
function textTexture(width: number, height: number, background: string | null, lines: TextLine[]): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  // No background: lettering straight on the wall.
  if (background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "top";

  const rows: { text: string; font: string; color: string; size: number; gapAfter: number }[] = [];
  for (const line of lines) {
    ctx.font = line.font;
    const size = Number(/(\d+)px/.exec(line.font)?.[1] ?? 32);
    const wrapped = line.wrap ? wrapText(ctx, line.text, line.wrap) : [line.text];
    wrapped.forEach((text, i) =>
      rows.push({ text, font: line.font, color: line.color, size, gapAfter: i === wrapped.length - 1 ? line.gap : 6 }),
    );
  }
  const total = rows.reduce((sum, r) => sum + r.size * 1.15 + r.gapAfter, 0);
  let y = (height - total) / 2;
  for (const r of rows) {
    ctx.font = r.font;
    ctx.fillStyle = r.color;
    // Long names are squeezed to fit rather than cut off.
    ctx.fillText(r.text, width / 2, y, width * 0.92);
    y += r.size * 1.15 + r.gapAfter;
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (ctx.measureText(next).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 2);
}

/** Restores the normal cursor if the scene unmounts while a painting is hovered. */
export function useHoverCursorReset() {
  useEffect(
    () => () => {
      document.body.style.cursor = "";
    },
    [],
  );
}
