/**
 * Visiting as a group (docs/PLAN.md, 3D.13): a teacher leads and gets a short code; the others type it in and
 * their 3D room follows the leader's: the same room, the same painting, the same narration. Only a teacher's account
 * may send on a group's channel (supabase/schema.sql), so whoever a follower hears is a teacher.
 *
 * Only these facts travel: ids looked up in the follower's own exhibition, and flags, so nothing a visitor writes ever
 * shows on another screen. The painting travels as its code, which never changes: its place in the list differs
 * between a page opened before a work was approved or hidden and one opened after.
 */
export const GROUP_CODE_LENGTH = 5;
const GROUP_CODE = new RegExp(`^[0-9]{${GROUP_CODE_LENGTH}}$`);

/** What followers copy from the leader. */
export type GroupState = {
  room: string;
  /** The painting the leader is at (listening to it or reading its panel), by its code. */
  painting: string | null;
  /** The leader is listening to that painting's narration. */
  narrating: boolean;
  /** That narration is paused. */
  paused: boolean;
  /** The last narration ran to its end (rather than being stopped): followers a little behind hear it out. */
  finished: boolean;
};

/** A work's code, as in links; longer only for the made-up ones of the dev server (demo.ts). */
const WORK_CODE = /^[a-z0-9]{1,12}$/;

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

/**
 * A leader's message, or null when it is not one. A room or work this page does not have (it was opened before or after
 * a change to the exhibition) is still the leader speaking: the page decides what it can follow.
 */
export function parseGroupState(payload: unknown): GroupState | null {
  if (typeof payload !== "object" || payload === null) return null;
  const { room, painting, narrating, paused, finished } = payload as Record<string, unknown>;
  if (typeof room !== "string" || room.length > 100) return null;
  if (painting !== null && !(typeof painting === "string" && WORK_CODE.test(painting))) return null;
  if (typeof narrating !== "boolean" || typeof paused !== "boolean") return null;
  const playing = narrating && painting !== null;
  return { room, painting, narrating: playing, paused: playing && paused, finished: !playing && finished === true };
}

export function sameGroupState(a: GroupState | null, b: GroupState | null): boolean {
  if (!a || !b) return a === b;
  return (
    a.room === b.room &&
    a.painting === b.painting &&
    a.narrating === b.narrating &&
    a.paused === b.paused &&
    a.finished === b.finished
  );
}

/**
 * Whether a follower listening to `listening` in `room` lets it play on: the leader's own ran to its end, and the
 * leader has not gone anywhere else.
 */
export function hearsOut(state: GroupState, room: string, listening: string | null): boolean {
  return (
    state.finished &&
    listening !== null &&
    state.room === room &&
    (state.painting === null || state.painting === listening)
  );
}

/** When several teachers lead on the same code, every follower picks the same one. */
export function pickLeader(leaders: string[]): string | null {
  return leaders.length ? [...leaders].sort()[0] : null;
}

/** Notes that `id` was heard, forgetting senders gone quiet: a teacher who reloads the page comes back as a new one. */
export function hear(heard: Map<string, number>, id: string, now: number, goneMs: number) {
  for (const [other, at] of heard) if (now - at > goneMs) heard.delete(other);
  // Keep a handful, never a growing list.
  if (heard.size < 8 || heard.has(id)) heard.set(id, now);
}

/**
 * The sender a follower copies: among those heard in the last `goneMs` (each sender's last message time in `heard`),
 * the one pickLeader picks. Chosen from who sends, not from presence, which anyone on the channel can claim.
 */
export function currentLeader(heard: ReadonlyMap<string, number>, now: number, goneMs: number): string | null {
  return pickLeader([...heard].filter(([, at]) => now - at <= goneMs).map(([id]) => id));
}
