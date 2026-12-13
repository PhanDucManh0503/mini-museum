import type { RefObject } from "react";
import type { RemotePose, ShownEmote } from "@/components/gallery-3d/live-visitors";
import type { AvatarId } from "@/lib/gallery-3d/avatars";

/** What the gallery page (gallery-3d.tsx) asks of the 3D scene (scene.tsx), and what it hands it. */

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
