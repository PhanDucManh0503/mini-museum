import { FinishReason, type GenerateContentParameters } from "@google/genai";
import { describe, expect, it, vi } from "vitest";
import type { CheckInput } from "./artwork-check";
import { checkWithGemini } from "./gemini";
import { DEFAULT_MEDIUMS } from "../artworks/mediums";
import { SAMPLE_SECTIONS } from "../artworks/sample";

const input: CheckInput = {
  image: { data: "aGk=", mediaType: "image/webp" },
  sections: SAMPLE_SECTIONS,
  mediums: DEFAULT_MEDIUMS,
  description: "Vẽ Furina",
};
const usageMetadata = { promptTokenCount: 1_000_000, candidatesTokenCount: 100_000, thoughtsTokenCount: 300_000 };
const answer = JSON.stringify({
  theme: "game",
  medium: "chi-mau",
  title: "Furina",
  fandom: "Genshin Impact",
  needsReview: false,
  reason: null,
});

/** A fake client whose next response is `response`, with `text` read from it the way the SDK does. */
function clientReturning(response: { text?: string; finishReason?: FinishReason; blockReason?: string }) {
  const generateContent = vi.fn(async () => ({
    text: response.text,
    candidates: response.finishReason ? [{ finishReason: response.finishReason }] : [],
    promptFeedback: response.blockReason ? { blockReason: response.blockReason } : undefined,
    usageMetadata,
  }));
  const client = { models: { generateContent } } as unknown as Parameters<typeof checkWithGemini>[0];
  return { client, generateContent };
}

describe("checkWithGemini", () => {
  it("returns the suggestion, priced at the paid rate with thinking billed as output", async () => {
    const { client } = clientReturning({ text: answer, finishReason: FinishReason.STOP });
    const result = await checkWithGemini(client, input);
    expect(result).toMatchObject({ ok: true, suggestion: { theme: "game", fandom: "Genshin Impact" } });
    expect(result.costUsd).toBeCloseTo(0.3 + 0.4 * 2.5);
  });

  it.each([
    ["the image was blocked before answering", { blockReason: "PROHIBITED_CONTENT" }],
    ["the answer was stopped by a safety filter", { text: "", finishReason: FinishReason.SAFETY }],
  ])("reports a refusal when %s", async (_, response) => {
    const { client } = clientReturning(response);
    expect(await checkWithGemini(client, input)).toMatchObject({ ok: false, error: "refused" });
  });

  it("gives no suggestion for a cut-off answer", async () => {
    const { client } = clientReturning({ text: answer.slice(0, 30), finishReason: FinishReason.MAX_TOKENS });
    expect(await checkWithGemini(client, input)).toMatchObject({ ok: false, error: "unusable" });
  });

  it("asks for JSON in the answer's shape and sends the student's text as data", async () => {
    const { client, generateContent } = clientReturning({ text: answer, finishReason: FinishReason.STOP });
    await checkWithGemini(client, input);
    const request = (generateContent.mock.calls[0] as unknown as [GenerateContentParameters])[0];
    expect(request.model).toBe("gemini-3.5-flash-lite");
    expect(request.config).toMatchObject({ responseMimeType: "application/json" });
    const schema = request.config?.responseJsonSchema;
    expect(schema).toMatchObject({ type: "object", required: expect.arrayContaining(["theme", "needsReview"]) });
    expect(schema).not.toHaveProperty("$schema");
    expect(request.contents).toEqual([
      {
        role: "user",
        parts: [
          { inlineData: { mimeType: "image/webp", data: "aGk=" } },
          { text: "<student_text>\nDescription: Vẽ Furina\n</student_text>" },
        ],
      },
    ]);
  });
});
