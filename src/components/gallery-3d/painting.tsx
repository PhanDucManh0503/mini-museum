import { Suspense, useEffect, useMemo, useRef } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { useTexture } from "@react-three/drei";
import * as THREE from "three";
import { useLang } from "@/components/i18n/use-lang";
import { artistNameIn } from "@/lib/artworks/schema";
import type { PlacedArtwork } from "@/lib/gallery-3d/layout";
import { frameAt, totalMs } from "@/lib/process/timeline";
import { listenTexture, textTexture } from "@/components/gallery-3d/canvas-textures";
import { LoadBoundary } from "@/components/gallery-3d/load-boundary";
import { COLORS } from "@/components/gallery-3d/palettes";
import { isTap } from "@/components/gallery-3d/pointer";
import { Glow } from "@/components/gallery-3d/room";
import type { ProcessPlay } from "@/components/gallery-3d/scene-types";

/** A painting on the wall: frame, label, listen button, the drawing process layers, and its spotlight. */

type PaintingProps = {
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
};

/** The painting once its picture has loaded; an empty frame, still labelled and clickable, when it cannot. */
export function Painting(props: PaintingProps) {
  const url = pictureOf(props.item);
  return (
    <LoadBoundary clear={() => useTexture.clear(url)} fallback={<HungPainting {...props} texture={null} />}>
      <LoadedPainting {...props} />
    </LoadBoundary>
  );
}

/** The small copy made for 3D when there is one: a full-size image per painting is too much for phones. */
const pictureOf = (item: PlacedArtwork) => item.artwork.textureUrl ?? item.artwork.imageUrl;

function LoadedPainting(props: PaintingProps) {
  const texture = useTexture(pictureOf(props.item), (loaded) => {
    loaded.colorSpace = THREE.SRGBColorSpace;
    loaded.anisotropy = 4;
  });
  return <HungPainting {...props} texture={texture} />;
}

function HungPainting({
  texture,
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
}: PaintingProps & { texture: THREE.Texture | null }) {
  const frames = item.artwork.processFrames;
  const lang = useLang();
  // Fetch the process photos while walking up to the painting, so the reveal starts on time.
  useEffect(() => {
    if (frames && active) useTexture.preload(frames);
  }, [frames, active]);

  const plaque = useMemo(
    () =>
      textTexture(640, 300, COLORS.plaque, [
        { text: item.artwork.title, font: "700 44px system-ui, sans-serif", color: "#1c1f2a", gap: 22, wrap: 560 },
        { text: artistNameIn(lang, item.artwork.artistName), font: "500 34px system-ui, sans-serif", color: "#555b6b", gap: 14 },
        {
          text: [item.artwork.section.name[lang], item.artwork.mediumName?.[lang]]
            .filter(Boolean)
            .join(" · ")
            .toUpperCase(),
          font: "700 26px system-ui, sans-serif",
          color: "#2747b8",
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
        {texture ? (
          <meshBasicMaterial map={texture} toneMapped={false} fog={false} />
        ) : (
          <meshBasicMaterial color="#e6dfd0" toneMapped={false} fog={false} />
        )}
      </mesh>
      {frames && process && (
        <LoadBoundary
          key={process.id}
          clear={() => useTexture.clear(frames)}
          onFail={() => onProcessDone(process.id)}
        >
          <Suspense fallback={null}>
            <ProcessLayers frames={frames} width={w} height={h} onDone={() => onProcessDone(process.id)} />
          </Suspense>
        </LoadBoundary>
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
