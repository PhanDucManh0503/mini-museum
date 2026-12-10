/**
 * Characters a visitor can appear as in the 3D gallery (KayKit, CC0: public/models/CREDITS.md). They share one
 * skeleton, so the same two animations (standing, walking) drive them all.
 *
 * No default by gender: that would mean asking for it, which is as much effort as picking, and the gallery
 * does not need to know. A visitor who does not pick gets one at random (see live-visitors.ts).
 */
export const AVATARS = [
  { id: "protagonist-a", label: "Bạn tóc xanh" },
  { id: "protagonist-b", label: "Bạn mũ cam" },
  { id: "magical-girl", label: "Cô bé phép thuật" },
  { id: "farmer", label: "Cô nông dân" },
  { id: "lorekeeper", label: "Ông giữ sách" },
  { id: "hiker", label: "Dân phượt" },
  { id: "driver", label: "Anh sành điệu" },
  { id: "space-ranger", label: "Phi hành gia" },
  { id: "robot", label: "Rô-bốt" },
  { id: "mage", label: "Pháp sư" },
] as const;

export type AvatarId = (typeof AVATARS)[number]["id"];

/** Height the characters are shown at, in metres: chibi figures, a little shorter than a grown-up. */
export const AVATAR_HEIGHT = 1.45;

export const AVATAR_ANIMATIONS = { idle: "/models/visitors/anim-idle.glb", walk: "/models/visitors/anim-walk.glb" };
export const AVATAR_CLIPS = { idle: "Idle_A", walk: "Walking_A" } as const;

export function isAvatarId(value: unknown): value is AvatarId {
  return typeof value === "string" && AVATARS.some((a) => a.id === value);
}

export function avatarModel(id: AvatarId): string {
  return `/models/visitors/${id}.glb`;
}

export function avatarThumb(id: AvatarId): string {
  return `/models/visitors/thumbs/${id}.webp`;
}

export function avatarLabel(id: AvatarId): string {
  return AVATARS.find((a) => a.id === id)?.label ?? id;
}
