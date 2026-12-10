/** Timing of the "drawing process" animation, shared by the on-page player and the video/GIF export. */
export const HOLD_MS = 1400;
export const FADE_MS = 900;
export const END_HOLD_MS = 2600;

export const totalMs = (steps: number) => Math.max(0, steps - 1) * (HOLD_MS + FADE_MS) + END_HOLD_MS;

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

/** At time `t`: the step shown underneath, and the next step fading in over it with `alpha`. */
export function frameAt(t: number, steps: number): { base: number; next: number | null; alpha: number } {
  const seg = HOLD_MS + FADE_MS;
  if (steps < 2 || t >= (steps - 1) * seg) return { base: steps - 1, next: null, alpha: 0 };
  const i = Math.floor(t / seg);
  const local = t - i * seg;
  if (local < HOLD_MS) return { base: i, next: null, alpha: 0 };
  return { base: i, next: i + 1, alpha: ease((local - HOLD_MS) / FADE_MS) };
}
