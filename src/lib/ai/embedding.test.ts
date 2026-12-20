import type { EmbedContentParameters } from "@google/genai";
import { describe, expect, it, vi } from "vitest";
import { EMBEDDING_DIMENSIONS, EMBEDDING_MODEL, embedWithGemini, type EmbedClient } from "./embedding";

const vector = Array.from({ length: EMBEDDING_DIMENSIONS }, (_, i) => i / EMBEDDING_DIMENSIONS);

function clientReturning(embeddings: { values?: number[] }[], promptTokenCount = 1_000_000) {
  const embedContent = vi.fn<(params: EmbedContentParameters) => Promise<unknown>>(async () => ({
    embeddings,
    usageMetadata: { promptTokenCount },
  }));
  return { client: { models: { embedContent } } as unknown as EmbedClient, embedContent };
}

describe("embedWithGemini", () => {
  it("sends the picture and the words together, for one vector of the table's size", async () => {
    const { client, embedContent } = clientReturning([{ values: vector }]);
    const result = await embedWithGemini(client, { text: "Furina", jpeg: new Uint8Array([1, 2, 3]) });

    expect(result).toEqual({ values: vector, costUsd: 0.45 });
    const request = embedContent.mock.calls[0][0];
    expect(request.model).toBe(EMBEDDING_MODEL);
    expect(request.contents).toEqual([
      { inlineData: { mimeType: "image/jpeg", data: Buffer.from([1, 2, 3]).toString("base64") } },
      { text: "Furina" },
    ]);
    expect(request.config?.outputDimensionality).toBe(EMBEDDING_DIMENSIONS);
  });

  it.each([
    ["no vector", []],
    ["two vectors", [{ values: vector }, { values: vector }]],
    ["a vector of another size", [{ values: vector.slice(1) }]],
    ["a vector that is not all numbers", [{ values: [...vector.slice(1), Number.NaN] }]],
  ])("refuses an answer with %s", async (_, embeddings) => {
    const { client } = clientReturning(embeddings);
    await expect(embedWithGemini(client, { text: "x", jpeg: new Uint8Array() })).rejects.toThrow(/unusable/);
  });
});
