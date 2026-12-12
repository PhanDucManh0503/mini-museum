import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { GoogleGenAI } from "@google/genai";
import type { ArtworkCheck, CheckInput } from "./artwork-check";
import { checkWithClaude } from "./claude";
import { checkWithGemini } from "./gemini";
import { CallLimiter } from "./limits";

export type { ArtworkCheck, ArtworkSuggestion, CheckInput, ReviewFlag } from "./artwork-check";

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
  const provider = aiProvider();
  if (!provider || !checksPerUser.take(userId)) return null;
  try {
    const result =
      provider === "gemini"
        ? await checkWithGemini((gemini ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })), input)
        : await checkWithClaude((claude ??= new Anthropic({ timeout: 30_000, maxRetries: 1 })), input);
    // One line per call: Vercel logs are where the monthly cost is added up until it is stored in the database.
    console.info(JSON.stringify({ ai: "artwork-check", provider, ok: result.ok, costUsd: result.costUsd }));
    return result;
  } catch (error) {
    const status = error instanceof Anthropic.APIError ? error.status : undefined;
    console.error(JSON.stringify({ ai: "artwork-check", provider, error: String(error), status }));
    return null;
  }
}
