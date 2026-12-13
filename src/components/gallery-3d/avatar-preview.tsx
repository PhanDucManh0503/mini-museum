"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import type * as THREE from "three";
import { Character } from "@/components/gallery-3d/figures";
import { AVATAR_HEIGHT, type AvatarId } from "@/lib/gallery-3d/avatars";

/**
 * The visitor's character turning slowly on the spot, standing then walking, in the character picker (3D.19): how
 * they look to everyone else. Its own small canvas, drawn only while the picker is open.
 */
export function AvatarPreview({ avatar, label }: { avatar: AvatarId; label: string }) {
  return (
    <div className="h-36 w-full overflow-hidden rounded-xl bg-gradient-to-b from-wall to-wall-deep" role="img" aria-label={label}>
      <Canvas
        camera={{ fov: 30, position: [0, AVATAR_HEIGHT * 0.62, 3.6] }}
        dpr={[1, 2]}
        gl={{ antialias: true, alpha: true }}
        onCreated={({ camera }) => camera.lookAt(0, AVATAR_HEIGHT * 0.5, 0)}
      >
        <hemisphereLight args={["#fff1dc", "#5a4636", 1.4]} />
        <directionalLight position={[2, 4, 3]} intensity={1.6} />
        <Suspense fallback={null}>
          <Turning key={avatar} avatar={avatar} />
        </Suspense>
      </Canvas>
    </div>
  );
}

/** Seconds standing, then walking, and so on. */
const PHASE_S = 3;

function Turning({ avatar }: { avatar: AvatarId }) {
  const ref = useRef<THREE.Group>(null);
  const [walking, setWalking] = useState(false);
  useEffect(() => {
    const timer = setInterval(() => setWalking((w) => !w), PHASE_S * 1000);
    return () => clearInterval(timer);
  }, []);
  useFrame((_, delta) => {
    if (ref.current) ref.current.rotation.y += Math.min(delta, 0.1) * 0.6;
  });
  return (
    <group ref={ref} rotation-y={0.5}>
      <Character avatar={avatar} walking={walking} />
    </group>
  );
}
