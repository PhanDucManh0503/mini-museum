/**
 * Visiting as a group (docs/PLAN.md, 3D.13): a teacher leads and gets a short code; the others type it in and
 * their 3D room follows the leader's: the same room, the same painting, the same narration. Only a teacher's account
 * may send on a group's channel (supabase/schema.sql), so whoever a follower hears is a teacher.
 *
 * Only these three facts travel, as numbers and ids checked against the exhibition's own layout, so nothing a
 * visitor writes ever shows on another screen.
 */
export const GROUP_CODE_LENGTH = 5;
const GROUP_CODE = new RegExp(`^[0-9]{${GROUP_CODE_LENGTH}}$`);

/** What followers copy from the leader. */
export type GroupState = {
  room: string;
  /** The painting the leader is at (listening to it or reading its panel), by its index in the exhibition. */
  painting: number | null;
  /** The leader is listening to that painting's narration. */
  narrating: boolean;
  /** That narration is paused. */
  paused: boolean;
};

export function isGroupCode(value: unknown): value is string {
  return typeof value === "string" && GROUP_CODE.test(value);
}

/** Digits only, so it is easy to read out to a class; `random` returns numbers in [0, 1). */
export function newGroupCode(random: () => number): string {
  return Array.from({ length: GROUP_CODE_LENGTH }, () => Math.floor(random() * 10)).join("");
}

/** Keeps what a phone types into the code box to the digits of a code. */
export function cleanGroupCode(typed: string): string {
  return typed.replace(/\D/g, "").slice(0, GROUP_CODE_LENGTH);
}

/** A leader's message, or null when it is not one this exhibition could have sent. */
export function parseGroupState(payload: unknown, rooms: ReadonlySet<string>, paintings: number): GroupState | null {
  if (typeof payload !== "object" || payload === null) return null;
  const { room, painting, narrating, paused } = payload as Record<string, unknown>;
  if (typeof room !== "string" || !rooms.has(room)) return null;
  if (painting !== null && !(Number.isInteger(painting) && (painting as number) >= 0 && (painting as number) < paintings)) {
    return null;
  }
  if (typeof narrating !== "boolean" || typeof paused !== "boolean") return null;
  const playing = narrating && painting !== null;
  return { room, painting: painting as number | null, narrating: playing, paused: playing && paused };
}

export function sameGroupState(a: GroupState | null, b: GroupState | null): boolean {
  return a?.room === b?.room && a?.painting === b?.painting && a?.narrating === b?.narrating && a?.paused === b?.paused;
}

/** When several teachers lead on the same code, every follower picks the same one. */
export function pickLeader(leaders: string[]): string | null {
  return leaders.length ? [...leaders].sort()[0] : null;
}

/**
 * The sender a follower copies: among those heard in the last `goneMs` (each sender's last message time in `heard`),
 * the one pickLeader picks. Chosen from who sends, not from presence, which anyone on the channel can claim.
 */
export function currentLeader(heard: ReadonlyMap<string, number>, now: number, goneMs: number): string | null {
  return pickLeader([...heard].filter(([, at]) => now - at <= goneMs).map(([id]) => id));
}
