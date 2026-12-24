import { z } from "zod";

/**
 * What a student may write on their profile (P2.3), checked the same way in the form, the Server Actions and,
 * for the avatar, the database (supabase/schema.sql repeats the two lists; fields.test.ts keeps them in step).
 */

// ─── Avatar: one animal in one colour, picked from a fixed set ────────────────────────────────────────────────
// No uploaded photos: a picture of a child's face must never become their public avatar (rules, "cam").

export const AVATAR_ANIMALS = [
  { id: "cat", label: "Mèo" },
  { id: "dog", label: "Chó" },
  { id: "rabbit", label: "Thỏ" },
  { id: "bird", label: "Chim" },
  { id: "fish", label: "Cá" },
  { id: "squirrel", label: "Sóc" },
  { id: "turtle", label: "Rùa" },
  { id: "snail", label: "Ốc sên" },
  { id: "panda", label: "Gấu trúc" },
  { id: "shrimp", label: "Tôm" },
  { id: "bug", label: "Bọ cánh cứng" },
  { id: "origami", label: "Hạc giấy" },
] as const;

/** Background tint and icon colour; each pair keeps the icon at 4.5:1 or more against its background. */
export const AVATAR_COLORS = [
  { id: "blue", label: "xanh dương", bg: "#dbe8f7", fg: "#1f4f8a" },
  { id: "green", label: "xanh lá", bg: "#dcefdc", fg: "#2f6b33" },
  { id: "orange", label: "cam", bg: "#fbe3cf", fg: "#93420f" },
  { id: "purple", label: "tím", bg: "#e9e0f5", fg: "#5b3a8c" },
  { id: "pink", label: "hồng", bg: "#f8dce6", fg: "#8f2c55" },
  { id: "yellow", label: "vàng", bg: "#f8edc4", fg: "#6e5208" },
] as const;

export type AvatarAnimal = (typeof AVATAR_ANIMALS)[number]["id"];
export type AvatarColor = (typeof AVATAR_COLORS)[number]["id"];
export type Avatar = { animal: AvatarAnimal; color: AvatarColor };

export function formatAvatar(avatar: Avatar): string {
  return `${avatar.animal}:${avatar.color}`;
}

/** "cat:blue" → the avatar, or null for anything outside the set. */
export function parseAvatar(value: unknown): Avatar | null {
  if (typeof value !== "string") return null;
  const [animal, color, extra] = value.split(":");
  if (extra !== undefined) return null;
  const a = AVATAR_ANIMALS.find((x) => x.id === animal);
  const c = AVATAR_COLORS.find((x) => x.id === color);
  return a && c ? { animal: a.id, color: c.id } : null;
}

/** The avatar shown until one is picked: the same every time for the same profile code. */
export function defaultAvatar(publicCode: string): Avatar {
  let h = 0;
  for (const ch of publicCode) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return {
    animal: AVATAR_ANIMALS[h % AVATAR_ANIMALS.length].id,
    color: AVATAR_COLORS[Math.floor(h / AVATAR_ANIMALS.length) % AVATAR_COLORS.length].id,
  };
}

/** The avatar to draw for a profile: the one picked, else the default. */
export function avatarOf(profile: { avatar: string | null; publicCode: string }): Avatar {
  return parseAvatar(profile.avatar) ?? defaultAvatar(profile.publicCode);
}

export function avatarLabel(avatar: Avatar): string {
  const animal = AVATAR_ANIMALS.find((a) => a.id === avatar.animal)!.label;
  const color = AVATAR_COLORS.find((c) => c.id === avatar.color)!.label;
  return `${animal} ${color}`;
}

// ─── Names and bios ───────────────────────────────────────────────────────────────────────────────────────

export const DISPLAY_NAME_MAX = 40;
export const BIO_MAX = 160;

/** One line of text as typed, tidied: one kind of Vietnamese accents, single spaces. */
export function tidy(s: string): string {
  return s.normalize("NFC").replace(/\s+/g, " ").trim();
}

/**
 * Contact details a child must not put on a public page. Returns why the text is refused, or null.
 * A first filter only: a teacher still reads every name and bio before it goes public.
 */
export function findContactInfo(text: string): string | null {
  if (/[^\s@]+@[^\s@]+\.[a-z]{2,}/i.test(text)) return "Không ghi địa chỉ email.";
  if (/(https?:\/\/|www\.)|\b[a-z0-9-]+\.(com|vn|net|org|io|me|tv|gg|ly|co)\b/i.test(text)) return "Không ghi đường link.";
  // Nine or more digits, maybe split by spaces, dots or dashes: a phone number (Vietnamese ones have 10).
  if (/(\d[\s.\-]?){9,}/.test(text)) return "Không ghi số điện thoại.";
  return null;
}

export const displayNameSchema = z
  .string()
  .transform(tidy)
  .pipe(
    z
      .string()
      // Counted as the database does, so an emoji is one character, not two.
      .refine((s) => [...s].length >= 2, "Tên hiển thị cần ít nhất 2 ký tự.")
      .max(DISPLAY_NAME_MAX, `Tên hiển thị tối đa ${DISPLAY_NAME_MAX} ký tự.`)
      .superRefine((s, ctx) => {
        const why = findContactInfo(s);
        if (why) ctx.addIssue({ code: "custom", message: `Tên hiển thị: ${why}` });
      }),
  );

/** Empty means "no bio". */
export const bioSchema = z
  .string()
  .transform(tidy)
  .pipe(
    z
      .string()
      .max(BIO_MAX, `Giới thiệu tối đa ${BIO_MAX} ký tự.`)
      .superRefine((s, ctx) => {
        const why = findContactInfo(s);
        if (why) ctx.addIssue({ code: "custom", message: `Giới thiệu: ${why}` });
      }),
  );

export const avatarSchema = z.string().refine((s) => parseAvatar(s) !== null, "Hình đại diện không hợp lệ.");

/** A profile's public code: 6 lowercase letters or digits, made by the database. */
export const PROFILE_CODE = /^[a-z0-9]{6}$/;
