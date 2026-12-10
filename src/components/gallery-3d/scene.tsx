"use client";

import { Suspense, useEffect, useMemo, useRef } from "react";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useAnimations, useGLTF, useTexture } from "@react-three/drei";
import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { mediumLabel, themeLabel } from "@/lib/artworks/schema";
import { EYE_HEIGHT, type HallLayout, type PlacedArtwork } from "@/lib/gallery-3d/layout";
import { frameAt, totalMs } from "@/lib/process/timeline";

/** A pointer that moved more than this many pixels between press and release was a drag, not a click. */
const CLICK_TOLERANCE_PX = 6;

const COLORS = {
  wall: "#f1ebdf",
  accentWall: "#9a3b2e",
  floor: "#a87c55",
  ceiling: "#faf8f3",
  frame: "#c49a5a",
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

/** Play the drawing process of painting `index` on the wall; `id` restarts it when asked again. */
export type ProcessPlay = { index: number; id: number };

export function GalleryScene({
  layout,
  hovered,
  active,
  walkTo,
  onHover,
  onSelect,
  onWalk,
  onArrive,
  onManualMove,
  processPlay,
  onProcessDone,
}: {
  layout: HallLayout;
  hovered: number | null;
  /** The painting being looked at or narrated: its light is turned up. */
  active: number | null;
  walkTo: WalkRequest | null;
  onHover: (index: number | null) => void;
  onSelect: (index: number) => void;
  onWalk: (x: number, z: number) => void;
  /** Called with the request id when a walk request has been reached. */
  onArrive: (id: number) => void;
  /** Called when the visitor starts walking with the keyboard. */
  onManualMove: () => void;
  processPlay: ProcessPlay | null;
  onProcessDone: (id: number) => void;
}) {
  // Gallery lighting: a dim, warm room where each painting has its own (faked) spotlight, which costs
  // nothing per light, so it stays smooth on phones however many paintings there are.
  const lampXs = [-layout.length / 3, 0, layout.length / 3];
  return (
    <>
      <color attach="background" args={["#2e2620"]} />
      <fog attach="fog" args={["#2e2620", 16, 48]} />
      <hemisphereLight args={["#fff1dc", "#5a4636", 0.55]} />
      <ambientLight intensity={0.3} />
      {lampXs.map((x) => (
        <pointLight key={x} position={[x, 3.6, 0]} intensity={9} color="#ffd9a8" />
      ))}

      <Room layout={layout} onWalk={onWalk} />
      {layout.items.map((item) => (
        <Painting
          key={item.artwork.code}
          item={item}
          hovered={hovered === item.index}
          active={active === item.index}
          ceilingHeight={layout.height}
          onHover={onHover}
          onSelect={onSelect}
          process={processPlay?.index === item.index ? processPlay : null}
          onProcessDone={onProcessDone}
        />
      ))}
      <Furnishings layout={layout} />
      <CameraRig layout={layout} walkTo={walkTo} onArrive={onArrive} onManualMove={onManualMove} />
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
      {/* Lighting tracks along the ceiling, one above each wall of paintings. */}
      {[-W / 2 + 1.1, W / 2 - 1.1].map((z) => (
        <mesh key={z} position={[0, H - 0.03, z]}>
          <boxGeometry args={[L - 1, 0.04, 0.08]} />
          <meshStandardMaterial color="#2b2622" metalness={0.4} roughness={0.5} />
        </mesh>
      ))}
      {/* Long walls. */}
      <Wall position={[0, H / 2, -W / 2]} size={[L, H]} rotationY={0} color={COLORS.wall} />
      <Wall position={[0, H / 2, W / 2]} size={[L, H]} rotationY={Math.PI} color={COLORS.wall} />
      {/* Entrance wall behind the visitor, accent wall with the banner at the far end. */}
      <Wall position={[-L / 2, H / 2, 0]} size={[W, H]} rotationY={Math.PI / 2} color={COLORS.wall} />
      <Wall position={[L / 2, H / 2, 0]} size={[W, H]} rotationY={-Math.PI / 2} color={COLORS.accentWall} />
      <Glow size={[7, 4.5]} color="#ffcf9a" opacity={0.55} position={[L / 2 - 0.03, 2.5, 0]} rotation={[0, -Math.PI / 2, 0]} />
      <mesh position={[L / 2 - 0.02, 2.6, 0]} rotation-y={-Math.PI / 2}>
        <planeGeometry args={[4, 1.5]} />
        <meshBasicMaterial map={banner} toneMapped={false} fog={false} />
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
  active,
  ceilingHeight,
  onHover,
  onSelect,
  process,
  onProcessDone,
}: {
  item: PlacedArtwork;
  hovered: boolean;
  active: boolean;
  ceilingHeight: number;
  onHover: (index: number | null) => void;
  onSelect: (index: number) => void;
  process: ProcessPlay | null;
  onProcessDone: (id: number) => void;
}) {
  const frames = item.artwork.processFrames;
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
          text: [themeLabel(item.artwork.theme), item.artwork.medium && mediumLabel(item.artwork.medium)]
            .filter(Boolean)
            .join(" · ")
            .toUpperCase(),
          font: "700 26px system-ui, sans-serif",
          color: "#9a3b2e",
          gap: 0,
        },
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

/** Hide the walking visitor when it comes this close (metres) to the camera. */
const NEAR_CAMERA_M = 1.3;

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
function CameraRig({
  layout,
  walkTo,
  onArrive,
  onManualMove,
}: {
  layout: HallLayout;
  walkTo: WalkRequest | null;
  onArrive: (id: number) => void;
  onManualMove: () => void;
}) {
  const { camera, gl } = useThree();
  const look = useRef({ yaw: layout.start.yaw, pitch: 0 });
  const pos = useRef(new THREE.Vector2(layout.start.x, layout.start.z));
  const goal = useRef<{ x: number; z: number; yaw?: number; pitch: number; id: number } | null>(null);
  const callbacks = useRef({ onArrive, onManualMove });
  useEffect(() => {
    callbacks.current = { onArrive, onManualMove };
  }, [onArrive, onManualMove]);
  const keys = useRef(new Set<string>());
  const drag = useRef({ active: false, x: 0, y: 0 });

  useEffect(() => {
    if (walkTo) goal.current = { x: walkTo.x, z: walkTo.z, yaw: walkTo.yaw, pitch: walkTo.pitch ?? 0, id: walkTo.id };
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
      // Turning (←/→) is fine while listening; walking means the visitor took over.
      if (!keys.current.has(key) && key !== "arrowleft" && key !== "arrowright") callbacks.current.onManualMove();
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
      if (dist < 0.01 && yawDone) {
        goal.current = null;
        callbacks.current.onArrive(g.id);
      }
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
