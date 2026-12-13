import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { GoogleGenAI } from "@google/genai";
import type { ArtworkCheck, CheckInput } from "./artwork-check";
import { checkWithClaude } from "./claude";
import { checkWithGemini } from "./gemini";
import { CallLimiter } from "./limits";
import { summarizeWithClaude, summarizeWithGemini, type SummaryRequest, type SummaryResult } from "./stats-summary";

export type { ArtworkCheck, ArtworkSuggestion, CheckInput, ReviewFlag } from "./artwork-check";
export type { SummaryRequest } from "./stats-summary";

/** Uploads are a few a day per student; 20 leaves room for retries and still stops a runaway loop. */
const checksPerUser = new CallLimiter(20, 24 * 60 * 60 * 1000);

export type AiProvider = "gemini" | "claude";

/**
 * Which service the server calls, from the key it has (never sent to the browser): GEMINI_API_KEY first, for trying
 * things on Gemini's free tier, then ANTHROPIC_API_KEY. Null when neither is set: AI features are off.
 */
export function aiProvider(): AiProvider | null {
  if (process.env.GEMINI_API_KEY) return "gemini";
  if (process.env.ANTHROPIC_API_KEY) return "claude";
  return null;
}

let claude: Anthropic | undefined;
let gemini: GoogleGenAI | undefined;

/**
 * Suggestions and a review flag for one upload, or null when AI is off, the person is over their limit, or the call
 * failed. Uploading must never wait on or fail because of this.
 */
export async function checkUpload(userId: string, input: CheckInput): Promise<ArtworkCheck | null> {
  if (!checksPerUser.take(userId)) return null;
  return (await runCheck("artwork-check", input))?.result ?? null;
}

/** A work is looked at once per picture; a second try covers a failed call, and the cap a page stuck reloading. */
const reviewChecksPerWork = new CallLimiter(2, 24 * 60 * 60 * 1000);
const reviewChecksPerDay = new CallLimiter(300, 24 * 60 * 60 * 1000);

/**
 * The same look for the review queue (P4.3), when an admin opens it: works sent before AI was on, or whose upload
 * check was not kept, get one here. Null when AI is off, over its limits, or the call failed.
 */
export async function checkForReview(
  artworkId: string,
  input: CheckInput,
): Promise<{ provider: AiProvider; result: ArtworkCheck } | null> {
  if (!aiProvider() || !reviewChecksPerWork.take(artworkId) || !reviewChecksPerDay.take("all")) return null;
  return runCheck("review-check", input);
}

async function runCheck(
  label: string,
  input: CheckInput,
): Promise<{ provider: AiProvider; result: ArtworkCheck } | null> {
  const provider = aiProvider();
  if (!provider) return null;
  try {
    const result =
      provider === "gemini"
        ? await checkWithGemini((gemini ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })), input)
        : await checkWithClaude((claude ??= new Anthropic({ timeout: 30_000, maxRetries: 1 })), input);
    // One line per call: Vercel logs show the cost of each call; review checks also store it (artwork_checks).
    console.info(JSON.stringify({ ai: label, provider, ok: result.ok, costUsd: result.costUsd }));
    return { provider, result };
  } catch (error) {
    const status = error instanceof Anthropic.APIError ? error.status : undefined;
    console.error(JSON.stringify({ ai: label, provider, error: String(error), status }));
    return null;
  }
}

/**
 * The statistics page is cached per set of numbers (src/lib/admin/stats/written.ts), so this is a few calls a day;
 * the cap only stops a runaway.
 */
const summariesPerDay = new CallLimiter(60, 24 * 60 * 60 * 1000);

/** The statistics in a short paragraph (P4.6), or null when AI is off, over its cap, or the call failed. */
export async function summarizeStats(
  request: SummaryRequest,
): Promise<{ provider: AiProvider; result: SummaryResult } | null> {
  const provider = aiProvider();
  if (!provider || !summariesPerDay.take("all")) return null;
  try {
    const result =
      provider === "gemini"
        ? await summarizeWithGemini((gemini ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })), request)
        : await summarizeWithClaude((claude ??= new Anthropic({ timeout: 30_000, maxRetries: 1 })), request);
    console.info(JSON.stringify({ ai: "stats-summary", provider, ok: result.ok, costUsd: result.costUsd }));
    return { provider, result };
  } catch (error) {
    const status = error instanceof Anthropic.APIError ? error.status : undefined;
    console.error(JSON.stringify({ ai: "stats-summary", provider, error: String(error), status }));
    return null;
  }
}
