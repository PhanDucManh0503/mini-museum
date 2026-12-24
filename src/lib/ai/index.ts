import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { GoogleGenAI } from "@google/genai";
import type { ArtworkCheck, CheckInput } from "./artwork-check";
import { checkWithClaude } from "./claude";
import { checkWithGemini } from "./gemini";
import { CallLimiter, takeBoth } from "./limits";
import { oneAtATime } from "./one-at-a-time";
import { countAiCalls } from "./spend";
import type { AiProvider } from "./providers";
import { answerWithClaude, answerWithGemini, type AssistantRequest, type AssistantResult } from "./admin-assistant";
import { summarizeWithClaude, summarizeWithGemini, type SummaryRequest, type SummaryResult } from "./stats-summary";
import type { VoiceId } from "./providers";
import { speakWithGemini, type VoiceResult } from "./voice";
import { embedWithGemini } from "./embedding";
import { syncEmbeddings } from "@/lib/artworks/embeddings";
import { adminSupabase } from "@/lib/supabase/admin";
import {
  helpWithClaude,
  helpWithGemini,
  type DescriptionHelpRequest,
  type DescriptionHelpResult,
} from "./description-help";

export type { ArtworkCheck, ArtworkSuggestion, CheckInput, ReviewFlag } from "./artwork-check";
export type { SummaryRequest } from "./stats-summary";
export type { AssistantRequest } from "./admin-assistant";
export type { AiProvider } from "./providers";
export type { DescriptionHelpKind, DescriptionHelpRequest } from "./description-help";

/** Uploads are a few a day per student; 20 leaves room for retries and still stops a runaway loop. */
const checksPerUser = new CallLimiter(20, 24 * 60 * 60 * 1000);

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

/** A student fixes or asks for ideas a few times per drawing; 30 a day covers several drawings. */
const helpsPerUser = new CallLimiter(30, 24 * 60 * 60 * 1000);
const helpsPerDay = new CallLimiter(1000, 24 * 60 * 60 * 1000);

/**
 * Help with a drawing's introduction (P4.5): "over-limit" when this student has asked enough for today, "busy" when
 * everybody together has, null when AI is off or the call failed. A failed call is not counted against the student,
 * whom the form asks to try again; it still counts for the day, which is what stops a runaway.
 */
export async function helpWithDescription(
  userId: string,
  request: DescriptionHelpRequest,
): Promise<DescriptionHelpResult | "over-limit" | "busy" | null> {
  if (!aiProvider()) return null;
  const allowed = takeBoth(helpsPerUser, userId, helpsPerDay);
  if (allowed !== "ok") return allowed === "own" ? "over-limit" : "busy";
  const answer = await callAi(
    `description-${request.kind}`,
    (client) => helpWithGemini(client, request),
    (client) => helpWithClaude(client, request),
  );
  if (!answer) helpsPerUser.release(userId);
  return answer?.result ?? null;
}

/**
 * A work is looked at once per picture, and a second time if its answer could not be kept. A call that failed gives
 * its try back (the queue tells the admin to reload), so the day's cap is what stops a page stuck reloading. A waiting edit of a work on show has its own key (src/lib/admin/review/ai.ts): new pictures sent again and again get
 * no more looks a day.
 */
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
  if (!aiProvider() || takeBoth(reviewChecksPerWork, artworkId, reviewChecksPerDay) !== "ok") return null;
  const looked = await runCheck("review-check", input);
  if (!looked) reviewChecksPerWork.release(artworkId);
  return looked;
}

function runCheck(label: string, input: CheckInput) {
  return callAi(
    label,
    (client) => checkWithGemini(client, input),
    (client) => checkWithClaude(client, input),
  );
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
  if (!aiProvider() || !summariesPerDay.take("all")) return null;
  return callAi(
    "stats-summary",
    (client) => summarizeWithGemini(client, request),
    (client) => summarizeWithClaude(client, request),
  );
}

/** A teacher asks a few questions a day; the caps stop a stuck page or a misuse from running up the bill. */
const questionsPerAdmin = new CallLimiter(40, 24 * 60 * 60 * 1000);
const questionsPerDay = new CallLimiter(200, 24 * 60 * 60 * 1000);

/**
 * The admin assistant's answer to one question (P4.7): "over-limit" when this admin or the server has asked enough
 * for today, null when AI is off or the call failed.
 */
export async function askAssistant(
  adminId: string,
  request: AssistantRequest,
): Promise<{ provider: AiProvider; result: AssistantResult } | "over-limit" | null> {
  if (!aiProvider()) return null;
  if (takeBoth(questionsPerAdmin, adminId, questionsPerDay) !== "ok") return "over-limit";
  const answer = await callAi(
    "admin-assistant",
    (client) => answerWithGemini(client, request),
    (client) => answerWithClaude(client, request),
  );
  if (!answer) questionsPerAdmin.release(adminId);
  return answer;
}

/** The AI voice (3D.8) needs Gemini: Claude has no text-to-speech. */
export function voiceAvailable(): boolean {
  return Boolean(process.env.GEMINI_API_KEY);
}

/** An admin voices a few works at a sitting and may try a voice or two; the caps stop a runaway. */
const voicesPerAdmin = new CallLimiter(40, 24 * 60 * 60 * 1000);
const voicesPerDay = new CallLimiter(150, 24 * 60 * 60 * 1000);
let voiceClient: GoogleGenAI | undefined;

/**
 * A work's commentary read aloud (3D.8): "over-limit" when this admin or the server has made enough today, null when
 * there is no Gemini key or the call failed.
 */
export async function speakNarration(
  adminId: string,
  text: string,
  voice: VoiceId,
): Promise<VoiceResult | "over-limit" | null> {
  if (!voiceAvailable()) return null;
  if (takeBoth(voicesPerAdmin, adminId, voicesPerDay) !== "ok") return "over-limit";
  try {
    // The speech models answer on the v1beta Interactions API (the SDK's default is v1).
    voiceClient ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY, httpOptions: { apiVersion: "v1beta" } });
    const result = await speakWithGemini(voiceClient, text, voice);
    console.info(JSON.stringify({ ai: "narration-voice", provider: "gemini", ok: result.ok, costUsd: result.costUsd }));
    await countAiCalls("narration-voice", result.costUsd);
    return result;
  } catch (error) {
    console.error(JSON.stringify({ ai: "narration-voice", provider: "gemini", error: String(error) }));
    voicesPerAdmin.release(adminId);
    return null;
  }
}

/** Similar works (P4.8) need Gemini, Claude having no embedding model, and the secret key to keep them. */
export function similarWorksAvailable(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.SUPABASE_SECRET_KEY);
}

const embedOneRunAtATime = oneAtATime(embedStale);

/**
 * Gives works on show whose embedding is missing or stale a new one (src/lib/artworks/embeddings.ts), at most `limit`
 * in one run, and returns how many it made: 0 when AI is off or the run failed. One run at a time per server
 * instance; a call while one is under way (which read the works before this change) gets one more run after it.
 */
export function refreshSimilarWorks(limit = 20): Promise<number> {
  if (!similarWorksAvailable()) return Promise.resolve(0);
  return embedOneRunAtATime(limit);
}

async function embedStale(limit: number): Promise<number> {
  const supabase = adminSupabase();
  if (!supabase) return 0;
  try {
    gemini ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const client = gemini;
    const result = await syncEmbeddings({ supabase, embed: (input) => embedWithGemini(client, input), limit });
    if (result.embedded) await countAiCalls("embeddings", result.costUsd, result.embedded);
    if (result.refused) {
      // Not something a later run fixes by itself: someone has to look at the Google account.
      console.error(JSON.stringify({ ai: "embeddings", provider: "gemini", ...result }));
    } else if (result.embedded || result.failed) {
      console.info(JSON.stringify({ ai: "embeddings", provider: "gemini", ...result }));
    }
    return result.embedded;
  } catch (error) {
    console.error(JSON.stringify({ ai: "embeddings", provider: "gemini", error: String(error) }));
    return 0;
  }
}

/**
 * One call to whichever service is on, logged with its cost and added to the month's (./spend.ts), whatever the answer.
 * Null when AI is off or the call threw.
 */
async function callAi<T extends { ok: boolean; costUsd: number }>(
  label: string,
  withGemini: (client: GoogleGenAI) => Promise<T>,
  withClaude: (client: Anthropic) => Promise<T>,
): Promise<{ provider: AiProvider; result: T } | null> {
  const provider = aiProvider();
  if (!provider) return null;
  try {
    const result =
      provider === "gemini"
        ? await withGemini((gemini ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })))
        : await withClaude((claude ??= new Anthropic({ timeout: 30_000, maxRetries: 1 })));
    console.info(JSON.stringify({ ai: label, provider, ok: result.ok, costUsd: result.costUsd }));
    await countAiCalls(label, result.costUsd);
    return { provider, result };
  } catch (error) {
    const status = error instanceof Anthropic.APIError ? error.status : undefined;
    console.error(JSON.stringify({ ai: label, provider, error: String(error), status }));
    return null;
  }
}
