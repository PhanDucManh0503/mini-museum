import type { GoogleGenAI } from "@google/genai";
import { costUsd } from "./pricing.ts";

/**
 * Embeddings for similar works (P4.8): a work's picture and its words as one vector, so works that look alike or
 * tell of the same thing are near each other. Gemini only: Claude has no embedding model.
 *
 * gemini-embedding-2 puts pictures and text in one space and takes both in one request; parts sent together give one
 * embedding. It takes PNG or JPEG (not WebP) and no task type; vectors shorter than 3072 come back normalized.
 */
export const EMBEDDING_MODEL = "gemini-embedding-2";
/** Must match the column in supabase/schema.sql (artwork_embeddings.embedding). */
export const EMBEDDING_DIMENSIONS = 768;

export type EmbedClient = { models: Pick<GoogleGenAI["models"], "embedContent"> };

/** A work as it is embedded: its words, and its picture as JPEG. */
export type EmbedInput = { text: string; jpeg: Uint8Array };

export type Embedding = { values: number[]; costUsd: number };

/** One work's embedding. API errors and an answer of the wrong shape are thrown for the caller to handle. */
export async function embedWithGemini(client: EmbedClient, input: EmbedInput): Promise<Embedding> {
  const response = await client.models.embedContent({
    model: EMBEDDING_MODEL,
    contents: [
      { inlineData: { mimeType: "image/jpeg", data: Buffer.from(input.jpeg).toString("base64") } },
      { text: input.text },
    ],
    config: { outputDimensionality: EMBEDDING_DIMENSIONS, httpOptions: { timeout: 30_000 } },
  });
  const values = response.embeddings?.length === 1 ? response.embeddings[0].values : undefined;
  if (!values || values.length !== EMBEDDING_DIMENSIONS || !values.every(Number.isFinite)) {
    throw new Error(`unusable embedding: ${response.embeddings?.length ?? 0} vectors, ${values?.length ?? 0} values`);
  }
  const tokens = response.usageMetadata?.promptTokenCount ?? 0;
  return { values, costUsd: costUsd(EMBEDDING_MODEL, { input_tokens: tokens, output_tokens: 0 }) };
}
