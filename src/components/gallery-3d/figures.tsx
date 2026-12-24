import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import { Html, useAnimations, useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { useLang } from "@/components/i18n/use-lang";
import { visitorLook, type Pose, type RemotePose, type ShownEmote } from "@/components/gallery-3d/live-visitors";
import { AVATAR_ANIMATIONS, AVATAR_CLIPS, AVATAR_HEIGHT, avatarModel, type AvatarId } from "@/lib/gallery-3d/avatars";
import { LoadBoundary } from "@/components/gallery-3d/load-boundary";
import { shortestAngle } from "@/components/gallery-3d/camera-rig";

/** People in the rooms: characters standing or strolling, and other visitors shown live (live-visitors.ts). */

export const MODELS = {
  bench: "/models/bench.glb",
  plant: "/models/plant.glb",
  plinth: "/models/plinth.glb",
  sculpture: "/models/hand-sculpture.glb",
};
/** Characters standing or strolling in the rooms (not other visitors): loaded with the room. */
export const EXTRAS = {
  elder: "lorekeeper",
  kid: "protagonist-b",
  teen: "protagonist-a",
  stroller: "hiker",
} as const satisfies Record<string, AvatarId>;
// Loaded with the page: what the hall shows. The characters seen only in the section rooms come with the background
// fetch of the next room (GalleryScene), so they do not hold up the first view.
Object.values(MODELS).forEach((url) => useGLTF.preload(url));
Object.values(AVATAR_ANIMATIONS).forEach((url) => useGLTF.preload(url));
[EXTRAS.elder, EXTRAS.kid].forEach((id) => useGLTF.preload(avatarModel(id)));
export const ROOM_EXTRAS = [EXTRAS.teen, EXTRAS.stroller];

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

/** A piece of furniture or decoration; left out when it cannot load. */
export function Model(props: Parameters<typeof LoadedModel>[0]) {
  return (
    <LoadBoundary clear={() => useGLTF.clear(props.url)}>
      <LoadedModel {...props} />
    </LoadBoundary>
  );
}

function LoadedModel({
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
 * loaded once, drive every character. Characters face +z. Left out when it cannot load (another visitor's name still
 * shows).
 */
export function Character(props: Parameters<typeof LoadedCharacter>[0]) {
  const files = [avatarModel(props.avatar), ...Object.values(AVATAR_ANIMATIONS)];
  return (
    <LoadBoundary key={props.avatar} clear={() => files.forEach((url) => useGLTF.clear(url))}>
      <LoadedCharacter {...props} />
    </LoadBoundary>
  );
}

function LoadedCharacter({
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
export function Bystander({ at, children }: { at: [number, number, number]; children: React.ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ camera }) => {
    if (ref.current) ref.current.visible = Math.hypot(camera.position.x - at[0], camera.position.z - at[2]) > NEAR_CAMERA_M + 0.4;
  });
  return <group ref={ref}>{children}</group>;
}

/** A visitor strolling up and down the hall. */
export function Walker({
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
export function RemoteVisitor({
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

/**
 * The visitor's own character, in the view from behind (3D.19): stands where the camera rig puts the visitor each
 * frame, walks while they move. Mounted after the rig, so it reads this frame's position, not the last one's.
 */
export function SelfFigure({ avatar, poseRef }: { avatar: AvatarId; poseRef: RefObject<Pose | null> }) {
  const ref = useRef<THREE.Group>(null);
  const last = useRef<{ x: number; z: number; speed: number } | null>(null);
  const movingRef = useRef(false);
  const [moving, setMoving] = useState(false);

  useFrame((_, rawDelta) => {
    const group = ref.current;
    const pose = poseRef.current;
    if (!group || !pose) return;
    const dt = Math.max(Math.min(rawDelta, 0.1), 1e-3);
    const l = last.current;
    // A jump (through a door) is not walking.
    const step = l ? Math.hypot(pose.x - l.x, pose.z - l.z) : 0;
    const speed = l && step < 2 ? l.speed + (step / dt - l.speed) * Math.min(1, 8 * dt) : 0;
    last.current = { x: pose.x, z: pose.z, speed };
    group.position.set(pose.x, 0, pose.z);
    // Characters face +z; the camera looks toward -z at yaw 0, so they turn half a turn more.
    group.rotation.y = pose.yaw + Math.PI;
    group.visible = true;
    const nowMoving = movingRef.current ? speed > 0.15 : speed > 0.4;
    if (nowMoving !== movingRef.current) {
      movingRef.current = nowMoving;
      setMoving(nowMoving);
    }
  });

  return (
    <group ref={ref} visible={false}>
      <Character avatar={avatar} walking={moving} />
    </group>
  );
}
