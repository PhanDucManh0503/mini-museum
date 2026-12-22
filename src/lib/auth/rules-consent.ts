import type { Profile } from "@/lib/auth/session";
import { isAdmin } from "./roles.ts";
import { RULES_VERSION } from "./rules.ts";

/**
 * Asking again when the rules change (P2.2): the rules page promises that anyone who accepted earlier rules accepts
 * the new ones before the site stores or shows more of them. Until then they may still look at their corner and
 * delete or take down their works, but not post, edit or change their profile. Admins are not asked: the rules are
 * written for students.
 *
 * Relative imports: `npm run embed:missing` reaches this file with plain Node (src/lib/artworks/embeddings.ts).
 */
export function needsRulesConsent(profile: Pick<Profile, "role" | "status" | "rulesVersion"> | null): boolean {
  return profile !== null && !isAdmin(profile) && profile.rulesVersion !== RULES_VERSION;
}

/** The page that asks, then goes back to `next`. */
export function rulesAcceptPath(next: string): string {
  return `/rules/accept?next=${encodeURIComponent(next)}`;
}

/** Why a server action refuses until the new rules are accepted. */
export const RULES_REFUSAL = "Quy định của Mini Museum vừa thay đổi. Em đọc và đồng ý quy định mới trước nhé.";
