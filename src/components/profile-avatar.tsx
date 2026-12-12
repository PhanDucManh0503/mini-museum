import { Bird, Bug, Cat, Dog, Fish, Origami, Panda, Rabbit, Shrimp, Snail, Squirrel, Turtle, type LucideIcon } from "lucide-react";
import { AVATAR_COLORS, avatarLabel, type Avatar, type AvatarAnimal } from "@/lib/profile/fields";

const ICONS: Record<AvatarAnimal, LucideIcon> = {
  cat: Cat,
  dog: Dog,
  rabbit: Rabbit,
  bird: Bird,
  fish: Fish,
  squirrel: Squirrel,
  turtle: Turtle,
  snail: Snail,
  panda: Panda,
  shrimp: Shrimp,
  bug: Bug,
  origami: Origami,
};

/**
 * A profile's avatar: an animal from the fixed set on a tinted circle (src/lib/profile/fields.ts). Decorative by
 * default, since the name is always next to it; pass `labelled` where the picture stands alone.
 */
export function ProfileAvatar({ avatar, size = 48, labelled = false }: { avatar: Avatar; size?: number; labelled?: boolean }) {
  const Icon = ICONS[avatar.animal];
  const color = AVATAR_COLORS.find((c) => c.id === avatar.color)!;
  return (
    <span
      role={labelled ? "img" : undefined}
      aria-label={labelled ? avatarLabel(avatar) : undefined}
      aria-hidden={labelled ? undefined : true}
      className="inline-flex shrink-0 items-center justify-center rounded-full"
      style={{ width: size, height: size, backgroundColor: color.bg, color: color.fg }}
    >
      <Icon aria-hidden style={{ width: size * 0.55, height: size * 0.55 }} />
    </span>
  );
}
