import { FinishReason, type GenerateContentParameters } from "@google/genai";
import { describe, expect, it, vi } from "vitest";
import { TRANSLATE_PROMPT, translateWithGemini, untranslated, withTranslation } from "./translate";

const usageMetadata = { promptTokenCount: 1_000_000, candidatesTokenCount: 100_000, thoughtsTokenCount: 300_000 };

/** A fake client whose next response is `response`, with `text` read from it the way the SDK does. */
function clientReturning(response: { text?: string; finishReason?: FinishReason; blockReason?: string }) {
  const generateContent = vi.fn<(request: GenerateContentParameters) => Promise<unknown>>(async () => ({
    text: response.text,
    candidates: response.finishReason ? [{ finishReason: response.finishReason }] : [],
    promptFeedback: response.blockReason ? { blockReason: response.blockReason } : undefined,
    usageMetadata,
  }));
  const client = { models: { generateContent } } as unknown as Parameters<typeof translateWithGemini>[0];
  return { client, generateContent };
}

describe("untranslated", () => {
  it("asks only for the texts with no English yet", () => {
    expect(untranslated({ description: " Vẽ Furina ", narration: "Lời", narrationEn: "Words" })).toEqual({
      description: "Vẽ Furina",
    });
    expect(untranslated({ description: "Vẽ", descriptionEn: "   ", narration: "Lời" })).toEqual({
      description: "Vẽ",
      narration: "Lời",
    });
  });

  it("returns null when there is nothing to translate", () => {
    expect(untranslated({})).toBeNull();
    expect(untranslated({ description: "  " })).toBeNull();
    expect(untranslated({ description: "Vẽ", descriptionEn: "Drawn" })).toBeNull();
  });
});

describe("withTranslation", () => {
  it("fills empty English fields and keeps everything else", () => {
    const artwork = { code: "abc123", description: "Vẽ", narration: "Lời", narrationEn: "" };
    expect(withTranslation(artwork, { descriptionEn: "Drawn", narrationEn: "Words" })).toEqual({
      ...artwork,
      descriptionEn: "Drawn",
      narrationEn: "Words",
    });
  });

  it("never replaces a translation edited by hand", () => {
    const artwork = { description: "Vẽ", descriptionEn: "Fixed by a teacher" };
    expect(withTranslation(artwork, { descriptionEn: "Drawn" })).toEqual(artwork);
  });
});

describe("translateWithGemini", () => {
  it("sends only the texts to translate, behind the prompt, and returns the English", async () => {
    const { client, generateContent } = clientReturning({
      text: JSON.stringify({ description: "Furina, drawn in pencil." }),
      finishReason: FinishReason.STOP,
    });
    const result = await translateWithGemini(client, { description: "Vẽ Furina bằng bút chì." });
    expect(result).toEqual({
      ok: true,
      translation: { descriptionEn: "Furina, drawn in pencil." },
      costUsd: expect.closeTo(0.3 + 0.4 * 2.5),
    });
    const request = generateContent.mock.calls[0][0];
    expect(request.config?.systemInstruction).toBe(TRANSLATE_PROMPT);
    expect(request.contents).toEqual([
      { role: "user", parts: [{ text: JSON.stringify({ description: "Vẽ Furina bằng bút chì." }) }] },
    ]);
  });

  it("keeps only the fields that were asked for", async () => {
    const { client } = clientReturning({
      text: JSON.stringify({ description: "Drawn.", narration: "Not asked for." }),
      finishReason: FinishReason.STOP,
    });
    const result = await translateWithGemini(client, { description: "Vẽ." });
    expect(result).toMatchObject({ ok: true, translation: { descriptionEn: "Drawn." } });
    expect(result.ok && result.translation).not.toHaveProperty("narrationEn");
  });

  it.each([
    ["the text was blocked", { blockReason: "PROHIBITED_CONTENT" }, "refused"],
    ["a safety filter stopped the answer", { text: "", finishReason: FinishReason.SAFETY }, "refused"],
    ["the answer was cut short", { text: '{"description": "Dra', finishReason: FinishReason.MAX_TOKENS }, "unusable"],
    ["the answer is not JSON", { text: "Here you go: Drawn.", finishReason: FinishReason.STOP }, "unusable"],
    ["a text came back empty", { text: '{"description": " "}', finishReason: FinishReason.STOP }, "unusable"],
    ["a text is missing", { text: '{"description": "Drawn."}', finishReason: FinishReason.STOP }, "unusable"],
  ])("keeps nothing when %s", async (_, response, error) => {
    const { client } = clientReturning(response);
    const result = await translateWithGemini(client, { description: "Vẽ.", narration: "Lời." });
    expect(result).toMatchObject({ ok: false, error });
  });

  it("lets API errors through for the caller", async () => {
    const generateContent = vi.fn(async () => {
      throw new Error("quota");
    });
    const client = { models: { generateContent } } as unknown as Parameters<typeof translateWithGemini>[0];
    await expect(translateWithGemini(client, { description: "Vẽ." })).rejects.toThrow("quota");
  });
});
