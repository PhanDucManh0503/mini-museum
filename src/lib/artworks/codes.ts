import { randomInt } from "node:crypto";

/**
 * New artwork codes: 6 lowercase letters or digits, the work's permanent id in its link and printed QR code.
 * 36^6 ≈ 2 billion codes, so a clash is rare; the database's unique constraint catches one (every work with a printed
 * code is a row there, imported ones included) and the caller retries.
 */

const ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";

/** `pick(n)` returns a whole number from 0 to n - 1; tests pass their own. */
export function newArtworkCode(pick: (n: number) => number = randomInt): string {
  let code = "";
  for (let i = 0; i < 6; i++) code += ALPHABET[pick(ALPHABET.length)];
  return code;
}
