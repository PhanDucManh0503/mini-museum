import { Suspense, useEffect, useMemo } from "react";
import type { ThreeEvent } from "@react-three/fiber";
import { useTexture } from "@react-three/drei";
import * as THREE from "three";
import { useLang } from "@/components/i18n/use-lang";
import type { Lang } from "@/lib/i18n/lang";
import { doorPlacement, type Door, type RoomLayout, type WallId } from "@/lib/gallery-3d/layout";
import { glowTexture, textTexture, VISTA_H, VISTA_W, vistaTexture } from "@/components/gallery-3d/canvas-textures";
import { Bystander, Character, EXTRAS, Model, MODELS, Walker } from "@/components/gallery-3d/figures";
import { LoadBoundary } from "@/components/gallery-3d/load-boundary";
import { COLORS, type RoomPalette } from "@/components/gallery-3d/palettes";
import { isTap } from "@/components/gallery-3d/pointer";

/** A room of the 3D gallery: walls, floor, ceiling light, doorways with the view through them, and furniture. */

/** An additive glow on a surface: how a spotlight's pool of light looks, without a real light. */
export function Glow({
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

/** How a wall is turned so that its front (a plane's +z) faces into the room. */
const WALL_ROTATION: Record<WallId, number> = { west: Math.PI / 2, east: -Math.PI / 2, north: 0, south: Math.PI };

export function Room({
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
            { text: "MINI MUSEUM", font: "700 128px system-ui, sans-serif", color: palette.bannerText, gap: 34 },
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
              text: room.title[lang].toUpperCase(),
              font: "700 104px system-ui, sans-serif",
              color: palette.bannerText,
              gap: 22,
            },
            {
              // A sub-room says where it belongs: "G.1 · Khu Game · 12 tác phẩm".
              text: [
                room.code,
                room.kind === "sub" &&
                  room.sectionName &&
                  (en ? `${room.sectionName.en} section` : `Khu ${room.sectionName.vi}`),
                worksCount(room.total, lang),
              ]
                .filter(Boolean)
                .join(" · "),
              font: "500 46px system-ui, sans-serif",
              color: palette.bannerSub,
              gap: 0,
            },
          ]),
    [isLobby, palette, room.title, room.code, room.kind, room.sectionName, room.total, lang, en],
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
export function Doorway({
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
          text: title[lang].toUpperCase(),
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
          <LoadBoundary key={door.peek} clear={() => useTexture.clear(door.peek!)}>
            <Suspense fallback={null}>
              <PeekArt
                url={door.peek}
                position={[(vista.art.cx / VISTA_W - 0.5) * w, h - (vista.art.cy / VISTA_H) * h, 0.015]}
                maxWidth={(vista.art.maxW / VISTA_W) * w}
                maxHeight={(vista.art.maxW / VISTA_H) * h * 1.2}
              />
            </Suspense>
          </LoadBoundary>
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

export function Furnishings({ room }: { room: RoomLayout }) {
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
