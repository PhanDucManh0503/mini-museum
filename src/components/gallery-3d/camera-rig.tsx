import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { EYE_HEIGHT, type Door, type RoomLayout } from "@/lib/gallery-3d/layout";
import type { Pose } from "@/components/gallery-3d/live-visitors";
import { ZOOMED_ABOVE, fovForZoom, pinchZoom, wheelZoom } from "@/lib/gallery-3d/zoom";
import { pushOut, stepToward } from "@/lib/gallery-3d/obstacles";
import { FOLLOW, followSpot } from "@/lib/gallery-3d/follow-camera";
import { pinch, PINCH_SETTLE_MS } from "@/components/gallery-3d/pointer";
import type { SpawnRequest, WalkRequest } from "@/components/gallery-3d/scene-types";

/**
 * The visitor's eyes: walking, looking, zooming, gliding to a spot or a painting, and going through doors. Or, in the
 * view from behind (3D.19), a camera following the visitor's character (SelfFigure in figures.tsx).
 */

/** Through the visitor's eyes, or from behind their character. */
export type CameraView = "eyes" | "behind";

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
export function CameraRig({
  room,
  walkTo,
  spawn,
  onDoor,
  poseRef,
  zoomReset,
  onZoomedChange,
  view = "eyes",
}: {
  room: RoomLayout;
  walkTo: WalkRequest | null;
  spawn: SpawnRequest | null;
  onDoor: (door: Door) => void;
  poseRef?: RefObject<Pose | null>;
  zoomReset: number;
  onZoomedChange: (zoomed: boolean) => void;
  view?: CameraView;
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
  /** Where the camera stands in the view from behind (eased toward its spot); null puts it there at once. */
  const behind = useRef<{ x: number; z: number } | null>(null);
  useEffect(() => {
    behind.current = null;
  }, [view]);

  // Must run before the walk effect: entering a room and walking to a painting there can arrive together. Layout
  // effects, so no frame sees the new room with the old position (a deferred effect let a follower of a group, moved
  // by a network message, stand in the new room's doorway for a frame and walk straight back out).
  // Each request once: these effects run again when the scene comes back from waiting for a model, and an old walk
  // would then set off in the new room.
  const placed = useRef<number | null>(null);
  const walked = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (!spawn || placed.current === spawn.id) return;
    placed.current = spawn.id;
    pos.current.set(spawn.x, spawn.z);
    look.current = { yaw: spawn.yaw, pitch: 0 };
    behind.current = null;
    goal.current = null;
    doorsArmed.current = true;
    zoom.current.target = 1;
  }, [spawn]);

  useLayoutEffect(() => {
    if (!walkTo || walked.current === walkTo.id) return;
    walked.current = walkTo.id;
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
      // The browser's own shortcuts (Cmd+D, Alt+←). With Cmd held, macOS never says the letter was released.
      if (e.metaKey || e.ctrlKey || e.altKey) return;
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

    if (view === "behind") {
      const spot = followSpot({ x: p.x, z: p.y }, l.yaw, b);
      // Eased, so the camera glides in and out where the room ends instead of jumping.
      const c = (behind.current ??= { ...spot });
      const k = 1 - Math.exp(-10 * dt);
      c.x += (spot.x - c.x) * k;
      c.z += (spot.z - c.z) * k;
      camera.position.set(c.x, FOLLOW.height, c.z);
      camera.rotation.set(l.pitch + FOLLOW.pitch, l.yaw, 0, "YXZ");
    } else {
      camera.position.set(p.x, EYE_HEIGHT, p.y);
      camera.rotation.set(l.pitch, l.yaw, 0, "YXZ");
    }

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

export function shortestAngle(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}
