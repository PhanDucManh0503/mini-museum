/**
 * The switch for every AI feature (P4.9). Off unless AI_ENABLED is "1": a key alone turns nothing on, so a key left on
 * the server, or put back by mistake, sends no student's drawing or words to anyone.
 *
 * Off since 25/12/2026: the Gemini API's terms do not allow it in a site likely to be used by people under 18
 * (docs/PLAN.md, D6). Before turning it on again: a service whose terms allow it, the rules saying what is sent
 * (src/lib/auth/rules.ts, a new RULES_VERSION) and the parents' form (docs/PARENT-CONSENT.md).
 *
 * No server code and no imports with "@/": the scripts that call the AI use it too.
 */
import type { AiProvider } from "./providers.ts";

type Env = Record<string, string | undefined>;

export function aiEnabled(env: Env = process.env): boolean {
  return env.AI_ENABLED === "1";
}

/** The Gemini key, or undefined while AI is off or there is none. */
export function geminiKey(env: Env = process.env): string | undefined {
  return aiEnabled(env) ? env.GEMINI_API_KEY || undefined : undefined;
}

/** Which service the server calls: Gemini when it has its key, then Claude; null while AI is off or without a key. */
export function providerFor(env: Env = process.env): AiProvider | null {
  if (geminiKey(env)) return "gemini";
  return aiEnabled(env) && env.ANTHROPIC_API_KEY ? "claude" : null;
}

/** What a script that calls the AI prints before it stops, while AI is off. */
export const SCRIPT_OFF =
  "AI is off (docs/PLAN.md, P4.9): this sends students' drawings or words to an AI service. Nothing was sent.\n" +
  "Set AI_ENABLED=1 only for a service whose terms allow it.";
