import { randomInt } from "node:crypto";
import { ARTWORKS } from "./catalog";

/**
 * New artwork codes: 6 lowercase letters or digits, the work's permanent id in its link and printed QR code.
 * 36^6 ≈ 2 billion codes, so a clash is rare; the database's unique constraint catches one and the caller retries.
 */

const ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";

/** `pick(n)` returns a whole number from 0 to n - 1; tests pass their own. */
export function randomArtworkCode(pick: (n: number) => number = randomInt): string {
  let code = "";
  for (let i = 0; i < 6; i++) code += ALPHABET[pick(ALPHABET.length)];
  return code;
}

// The works in catalog.json are not in the database until DB.6, but their QR codes may already be printed.
const CATALOG_CODES = new Set(ARTWORKS.map((a) => a.code));

/** A code already used by a work in catalog.json: never give it to a new work. */
export function isCatalogCode(code: string): boolean {
  return CATALOG_CODES.has(code);
}

/** A random code not used in catalog.json. The database still has the last word (unique constraint). */
export function newArtworkCode(pick?: (n: number) => number): string {
  let code: string;
  do code = randomArtworkCode(pick);
  while (isCatalogCode(code));
  return code;
}
