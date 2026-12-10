"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useAnimations, useGLTF, useTexture } from "@react-three/drei";
import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { themeLabel } from "@/lib/artworks/schema";
import { EYE_HEIGHT, type HallLayout, type PlacedArtwork } from "@/lib/gallery-3d/layout";

/** A pointer that moved more than this many pixels between press and release was a drag, not a click. */
const CLICK_TOLERANCE_PX = 6;

const COLORS = {
  wall: "#f1ebdf",
  accentWall: "#9a3b2e",
  floor: "#a87c55",
  ceiling: "#faf8f3",
  frame: "#c49a5a",
  mat: "#fffdf8",
  plaque: "#fffdf8",
};

const MODELS = {
  bench: "/models/bench.glb",
  plant: "/models/plant.glb",
  plinth: "/models/plinth.glb",
  sculpture: "/models/hand-sculpture.glb",
  gentleman: "/models/visitor-gentleman.glb",
  child: "/models/visitor-child.glb",
  hiker: "/models/visitor-hiker.glb",
};
Object.values(MODELS).forEach((url) => useGLTF.preload(url));

/** Where to glide the visitor; `yaw` set means also turn to face that way. `id` makes repeated requests distinct. */
export type WalkRequest = { x: number; z: number; yaw?: number; pitch?: number; id: number };

export function GalleryScene({
  layout,
  hovered,
  walkTo,
  onHover,
  onSelect,
  onWalk,
}: {
  layout: HallLayout;
  hovered: number | null;
  walkTo: WalkRequest | null;
  onHover: (index: number | null) => void;
  onSelect: (index: number) => void;
  onWalk: (x: number, z: number) => void;
}) {
  return (
    <>
      <color attach="background" args={["#e9e2d4"]} />
      <hemisphereLight args={["#fffaf0", "#a08060", 1.3]} />
      <ambientLight intensity={1.2} />
      <directionalLight position={[0, 10, 2]} intensity={1.0} />

      <Room layout={layout} onWalk={onWalk} />
      {layout.items.map((item) => (
        <Painting
          key={item.artwork.code}
          item={item}
          hovered={hovered === item.index}
          onHover={onHover}
          onSelect={onSelect}
        />
      ))}
      <Furnishings layout={layout} />
      <CameraRig layout={layout} walkTo={walkTo} />
    </>
  );
}

/* ----------------------------------------------------------------------------------------------- room */

function Room({ layout, onWalk }: { layout: HallLayout; onWalk: (x: number, z: number) => void }) {
  const { length: L, width: W, height: H } = layout;
  const banner = useMemo(
    () =>
      textTexture(1024, 384, "#9a3b2e", [
        { text: "MINI MUSEUM", font: "700 88px Georgia, 'Times New Roman', serif", color: "#fdf6e9", gap: 40 },
        { text: "Phòng tranh trực tuyến của học sinh", font: "500 46px system-ui, sans-serif", color: "#f3dcd5", gap: 0 },
      ]),
    [],
  );

  const onFloorClick = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > CLICK_TOLERANCE_PX) return;
    onWalk(e.point.x, e.point.z);
  };

  return (
    <group>
      {/* Floor: clicking it walks there. */}
      <mesh rotation-x={-Math.PI / 2} onClick={onFloorClick}>
        <planeGeometry args={[L, W]} />
        <meshStandardMaterial color={COLORS.floor} roughness={0.8} />
      </mesh>
      {/* Floor boards: thin darker lines along the hall. */}
      {Array.from({ length: Math.floor(W / 0.6) }, (_, i) => (
        <mesh key={i} rotation-x={-Math.PI / 2} position={[0, 0.002, -W / 2 + 0.6 * (i + 1)]}>
          <planeGeometry args={[L, 0.015]} />
          <meshBasicMaterial color="#8d6542" />
        </mesh>
      ))}
      {/* Ceiling with light strips. */}
      <mesh rotation-x={Math.PI / 2} position={[0, H, 0]}>
        <planeGeometry args={[L, W]} />
        <meshStandardMaterial color={COLORS.ceiling} />
      </mesh>
      {[-W / 4, W / 4].map((z) => (
        <mesh key={z} position={[0, H - 0.02, z]} rotation-x={Math.PI / 2}>
          <planeGeometry args={[L - 2, 0.25]} />
          <meshBasicMaterial color="#fffdf5" />
        </mesh>
      ))}
      {/* Long walls. */}
      <Wall position={[0, H / 2, -W / 2]} size={[L, H]} rotationY={0} color={COLORS.wall} />
      <Wall position={[0, H / 2, W / 2]} size={[L, H]} rotationY={Math.PI} color={COLORS.wall} />
      {/* Entrance wall behind the visitor, accent wall with the banner at the far end. */}
      <Wall position={[-L / 2, H / 2, 0]} size={[W, H]} rotationY={Math.PI / 2} color={COLORS.wall} />
      <Wall position={[L / 2, H / 2, 0]} size={[W, H]} rotationY={-Math.PI / 2} color={COLORS.accentWall} />
      <mesh position={[L / 2 - 0.02, 2.6, 0]} rotation-y={-Math.PI / 2}>
        <planeGeometry args={[4, 1.5]} />
        <meshBasicMaterial map={banner} toneMapped={false} />
      </mesh>
      {/* Skirting boards. */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[0, 0.06, s * (W / 2 - 0.02)]}>
          <boxGeometry args={[L, 0.12, 0.04]} />
          <meshStandardMaterial color="#d9cfbd" />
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

/* ------------------------------------------------------------------------------------------- paintings */

function Painting({
  item,
  hovered,
  onHover,
  onSelect,
}: {
  item: PlacedArtwork;
  hovered: boolean;
  onHover: (index: number | null) => void;
  onSelect: (index: number) => void;
}) {
  const texture = useTexture(item.artwork.imageUrl, (loaded) => {
    loaded.colorSpace = THREE.SRGBColorSpace;
    loaded.anisotropy = 4;
  });

  const plaque = useMemo(
    () =>
      textTexture(640, 300, COLORS.plaque, [
        { text: item.artwork.title, font: "700 44px system-ui, sans-serif", color: "#231d16", gap: 22, wrap: 560 },
        { text: item.artwork.artistName, font: "500 34px system-ui, sans-serif", color: "#5c5246", gap: 14 },
        { text: themeLabel(item.artwork.theme).toUpperCase(), font: "700 26px system-ui, sans-serif", color: "#9a3b2e", gap: 0 },
      ]),
    [item.artwork],
  );

  const { width: w, height: h } = item;
  const handlers = {
    onClick: (e: ThreeEvent<MouseEvent>) => {
      if (e.delta > CLICK_TOLERANCE_PX) return;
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
      {/* Gold frame, cream mat, then the painting itself (unlit, so its colours stay true). */}
      <mesh position={[0, 0, 0]} {...handlers}>
        <boxGeometry args={[w + 0.34, h + 0.34, 0.06]} />
        <meshStandardMaterial
          color={COLORS.frame}
          metalness={0.15}
          roughness={0.5}
          emissive={hovered ? "#8a6a2a" : "#000000"}
        />
      </mesh>
      <mesh position={[0, 0, 0.01]}>
        <boxGeometry args={[w + 0.18, h + 0.18, 0.06]} />
        <meshStandardMaterial color={COLORS.mat} />
      </mesh>
      <mesh position={[0, 0, 0.042]} {...handlers}>
        <planeGeometry args={[w, h]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
      {/* Wall label beside the painting, at reading height. */}
      <mesh position={[w / 2 + 0.55, -0.35, 0.01]} {...handlers}>
        <planeGeometry args={[0.6, 0.28]} />
        <meshBasicMaterial map={plaque} toneMapped={false} />
      </mesh>
      {/* Soft light pool on the floor in front of the painting. */}
      <mesh position={[0, -item.position[1] + 0.004, 0.9]} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[0.9, 32]} />
        <meshBasicMaterial color="#fff4dc" transparent opacity={0.18} />
      </mesh>
    </group>
  );
}

/* --------------------------------------------------------------------------------- furniture, visitors */

function Furnishings({ layout }: { layout: HallLayout }) {
  const { length: L, width: W, slotXs, items } = layout;
  const half = L / 2;
  // Benches in the middle of the hall, between every second pair of paintings.
  const benchXs = slotXs.slice(0, -1).filter((_, i) => i % 2 === 0).map((x) => x + 2.3);
  const standBy = (i: number, offset: number) => {
    const item = items[i];
    if (!item) return null;
    const towardWall = item.side === "left" ? -0.6 : 0.6;
    return {
      position: [item.view.x + offset, 0, item.view.z + towardWall] as [number, number, number],
      // Characters face +z; turn them to look at their painting.
      rotationY: item.side === "left" ? Math.PI : 0,
    };
  };
  const gentleman = standBy(2, 0.7);
  const child = standBy(5, -0.5);

  return (
    <group>
      {benchXs.map((x) => (
        <Model key={x} url={MODELS.bench} height={0.85} position={[x, 0, 0]} rotationY={Math.PI / 2} />
      ))}
      <Model url={MODELS.plant} height={1.6} position={[-half + 0.7, 0, -W / 2 + 0.7]} />
      <Model url={MODELS.plant} height={1.6} position={[-half + 0.7, 0, W / 2 - 0.7]} />
      <Model url={MODELS.plant} height={1.6} position={[half - 0.7, 0, -W / 2 + 0.7]} />
      <Model url={MODELS.plant} height={1.6} position={[half - 0.7, 0, W / 2 - 0.7]} />
      {/* Sculpture on a plinth in front of the banner wall. */}
      <Model url={MODELS.plinth} height={0.9} position={[half - 2.2, 0, 0]} />
      <Model url={MODELS.sculpture} height={0.9} position={[half - 2.2, 0.9, 0]} rotationY={-Math.PI / 2} />

      {gentleman && <Model url={MODELS.gentleman} height={1.78} {...gentleman} animation="Idle" />}
      {child && <Model url={MODELS.child} height={1.2} {...child} animation="Idle" />}
      {/* Strolls along the right side, starting mid-hall so it never blocks the entrance view. */}
      <Walker url={MODELS.hiker} height={1.72} z={1.7} fromX={-half + 7} toX={half - 4} speed={0.8} />
    </group>
  );
}

/** A GLB model scaled to a real-world height and stood on the floor. Skinned models are cloned properly. */
function Model({
  url,
  height,
  position,
  rotationY = 0,
  animation,
}: {
  url: string;
  height: number;
  position: [number, number, number];
  rotationY?: number;
  animation?: string;
}) {
  const gltf = useGLTF(url);
  const { object, scale, lift } = useMemo(() => {
    const object = cloneSkinned(gltf.scene);
    object.traverse((child) => {
      // Decorations never take clicks, so they don't block the floor or the paintings.
      child.raycast = () => {};
    });
    const box = new THREE.Box3().setFromObject(object);
    const size = box.getSize(new THREE.Vector3());
    const scale = size.y > 0 ? height / size.y : 1;
    return { object, scale, lift: -box.min.y * scale };
  }, [gltf.scene, height]);

  const ref = useRef<THREE.Group>(null);
  const { actions } = useAnimations(gltf.animations, ref);
  useEffect(() => {
    if (!animation) return;
    const action = actions[animation];
    action?.reset().fadeIn(0.3).play();
    return () => {
      action?.fadeOut(0.3);
    };
  }, [actions, animation]);

  return (
    <group position={[position[0], position[1] + lift, position[2]]} rotation-y={rotationY}>
      <group ref={ref} scale={scale}>
        <primitive object={object} />
      </group>
    </group>
  );
}

/** A visitor strolling up and down the hall. */
function Walker({
  url,
  height,
  z,
  fromX,
  toX,
  speed,
}: {
  url: string;
  height: number;
  z: number;
  fromX: number;
  toX: number;
  speed: number;
}) {
  const ref = useRef<THREE.Group>(null);
  const state = useRef({ x: fromX, dir: 1 });
  useFrame((_, delta) => {
    const s = state.current;
    s.x += s.dir * speed * Math.min(delta, 0.05);
    if (s.x > toX) s.dir = -1;
    if (s.x < fromX) s.dir = 1;
    if (ref.current) {
      ref.current.position.x = s.x;
      ref.current.rotation.y = s.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    }
  });
  return (
    <group ref={ref} position={[fromX, 0, z]}>
      <Model url={url} height={height} position={[0, 0, 0]} animation="Walk" />
    </group>
  );
}

/* --------------------------------------------------------------------------------------------- camera */

/**
 * First-person camera.
 * - Drag (mouse or finger) to look around.
 * - W/S or ↑/↓ to walk, A/D to step sideways, ←/→ to turn.
 * - A walk request (clicking the floor or a painting) glides the visitor there.
 */
function CameraRig({ layout, walkTo }: { layout: HallLayout; walkTo: WalkRequest | null }) {
  const { camera, gl } = useThree();
  const look = useRef({ yaw: layout.start.yaw, pitch: 0 });
  const pos = useRef(new THREE.Vector2(layout.start.x, layout.start.z));
  const goal = useRef<{ x: number; z: number; yaw?: number; pitch: number } | null>(null);
  const keys = useRef(new Set<string>());
  const drag = useRef({ active: false, x: 0, y: 0 });

  useEffect(() => {
    if (walkTo) goal.current = { x: walkTo.x, z: walkTo.z, yaw: walkTo.yaw, pitch: walkTo.pitch ?? 0 };
  }, [walkTo]);

  useEffect(() => {
    const el = gl.domElement;
    const d = drag.current;

    const onDown = (e: PointerEvent) => {
      d.active = true;
      d.x = e.clientX;
      d.y = e.clientY;
    };
    const onMove = (e: PointerEvent) => {
      if (!d.active) return;
      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      d.x = e.clientX;
      d.y = e.clientY;
      look.current.yaw += dx * 0.005;
      look.current.pitch = THREE.MathUtils.clamp(look.current.pitch + dy * 0.004, -0.6, 0.6);
      if (goal.current && Math.abs(dx) + Math.abs(dy) > 1) goal.current.yaw = undefined;
    };
    const onUp = () => {
      d.active = false;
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
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      el.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [gl]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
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
      const dx = g.x - p.x;
      const dz = g.z - p.y;
      const dist = Math.hypot(dx, dz);
      const step = Math.min(dist, Math.max(0.6, dist * 2.2) * dt);
      if (dist > 0.001) {
        p.x += (dx / dist) * step;
        p.y += (dz / dist) * step;
      }
      let yawDone = true;
      if (g.yaw !== undefined) {
        const diff = shortestAngle(g.yaw - l.yaw);
        l.yaw += diff * (1 - Math.exp(-5 * dt));
        l.pitch += (g.pitch - l.pitch) * (1 - Math.exp(-5 * dt));
        yawDone = Math.abs(diff) < 0.005;
      }
      if (dist < 0.01 && yawDone) goal.current = null;
    }

    const b = layout.bounds;
    p.x = THREE.MathUtils.clamp(p.x, b.minX, b.maxX);
    p.y = THREE.MathUtils.clamp(p.y, b.minZ, b.maxZ);

    camera.position.set(p.x, EYE_HEIGHT, p.y);
    camera.rotation.set(l.pitch, l.yaw, 0, "YXZ");
  });

  return null;
}

function shortestAngle(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/* ------------------------------------------------------------------------------------------ utilities */

type TextLine = { text: string; font: string; color: string; gap: number; wrap?: number };

/** Draws a few centred lines of text onto a canvas, for wall labels and the banner. */
function textTexture(width: number, height: number, background: string, lines: TextLine[]): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);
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
    ctx.fillText(r.text, width / 2, y);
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
