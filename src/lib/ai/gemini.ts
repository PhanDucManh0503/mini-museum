import {
  FinishReason,
  ThinkingLevel,
  type GenerateContentResponse,
  type GoogleGenAI,
  type Part,
} from "@google/genai";
import { asCheck, checkTask, studentText, type ArtworkCheck, type CheckInput } from "./artwork-check.ts";
import { costUsd, type AiModel } from "./pricing.ts";
import { readJson, type Ending, type JsonResult, type JsonTask } from "./task.ts";

/** Has a free tier (Google may use what is sent on it to improve its products: see D6 in docs/PLAN.md). */
export const GEMINI_MODEL: AiModel = "gemini-3.5-flash-lite";

export type ModelsClient = { models: Pick<GoogleGenAI["models"], "generateContent"> };

/** Endings where Gemini's safety filters stopped the answer. */
const BLOCKED = new Set<FinishReason | undefined>([
  FinishReason.SAFETY,
  FinishReason.PROHIBITED_CONTENT,
  FinishReason.BLOCKLIST,
  FinishReason.SPII,
  FinishReason.IMAGE_SAFETY,
]);

/**
 * One task on Gemini: `input` is the user message, as text or as parts (an image, then text). API errors (network,
 * quota, bad key) are thrown for the caller to handle.
 */
export async function geminiJson<T>(
  client: ModelsClient,
  task: JsonTask<T>,
  input: string | Part[],
): Promise<JsonResult<T>> {
  const response = await client.models.generateContent({
    model: GEMINI_MODEL,
    contents: [{ role: "user", parts: typeof input === "string" ? [{ text: input }] : input }],
    config: {
      systemInstruction: task.prompt,
      responseMimeType: "application/json",
      responseJsonSchema: task.jsonSchema,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      maxOutputTokens: task.maxTokens,
      httpOptions: { timeout: task.timeoutMs },
    },
  });
  const cost = costUsd(GEMINI_MODEL, geminiUsage(response));
  return readJson(task.read, response.text ?? "", geminiEnding(response), cost);
}

/** The upload check (P4.2, P4.3) on Gemini: the drawing, then the student's own words. */
export async function checkWithGemini(client: ModelsClient, input: CheckInput): Promise<ArtworkCheck> {
  const image = { inlineData: { mimeType: input.image.mediaType, data: input.image.data } };
  const task = checkTask(input.sections, input.mediums);
  return asCheck(await geminiJson(client, task, [image, { text: studentText(input) }]));
}

/** How the answer ended: in full, cut short (token limit and the like), or stopped by a safety filter. */
export function geminiEnding(response: GenerateContentResponse): Ending {
  const finish = response.candidates?.[0]?.finishReason;
  const blocked = Boolean(response.promptFeedback?.blockReason) || BLOCKED.has(finish);
  return blocked ? "refused" : finish === FinishReason.STOP ? "done" : "cut";
}

/** Gemini's token counts in the shape `costUsd` takes; thinking tokens are billed as output. */
export function geminiUsage(response: GenerateContentResponse) {
  const usage = response.usageMetadata ?? {};
  const cached = usage.cachedContentTokenCount ?? 0;
  return {
    input_tokens: (usage.promptTokenCount ?? 0) - cached,
    cache_read_input_tokens: cached,
    output_tokens: (usage.candidatesTokenCount ?? 0) + (usage.thoughtsTokenCount ?? 0),
  };
}
