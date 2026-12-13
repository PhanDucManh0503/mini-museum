import { FinishReason, ThinkingLevel, type GenerateContentResponse, type GoogleGenAI } from "@google/genai";
import { z } from "zod";
import {
  ModelAnswerSchema,
  readAnswer,
  studentText,
  SYSTEM_PROMPT,
  type ArtworkCheck,
  type CheckInput,
} from "./artwork-check.ts";
import { costUsd, type AiModel } from "./pricing.ts";

/** Has a free tier (Google may use what is sent on it to improve its products: see D6 in docs/PLAN.md). */
export const GEMINI_MODEL: AiModel = "gemini-3.5-flash-lite";

export type ModelsClient = { models: Pick<GoogleGenAI["models"], "generateContent"> };

const ANSWER_JSON_SCHEMA = z.toJSONSchema(ModelAnswerSchema);
delete ANSWER_JSON_SCHEMA.$schema;

/** Endings where Gemini's safety filters stopped the answer. */
const BLOCKED = new Set<FinishReason | undefined>([
  FinishReason.SAFETY,
  FinishReason.PROHIBITED_CONTENT,
  FinishReason.BLOCKLIST,
  FinishReason.SPII,
  FinishReason.IMAGE_SAFETY,
]);

/** The check on Gemini. API errors (network, quota, bad key) are thrown for the caller to handle. */
export async function checkWithGemini(client: ModelsClient, input: CheckInput): Promise<ArtworkCheck> {
  const response = await client.models.generateContent({
    model: GEMINI_MODEL,
    contents: [
      {
        role: "user",
        parts: [
          { inlineData: { mimeType: input.image.mediaType, data: input.image.data } },
          { text: studentText(input) },
        ],
      },
    ],
    config: {
      systemInstruction: SYSTEM_PROMPT,
      responseMimeType: "application/json",
      responseJsonSchema: ANSWER_JSON_SCHEMA,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      maxOutputTokens: 2048,
      httpOptions: { timeout: 30_000 },
    },
  });

  return readAnswer(response.text ?? "", geminiEnding(response), costUsd(GEMINI_MODEL, geminiUsage(response)));
}

/** How the answer ended: in full, cut short (token limit and the like), or stopped by a safety filter. */
export function geminiEnding(response: GenerateContentResponse): "done" | "cut" | "refused" {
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
