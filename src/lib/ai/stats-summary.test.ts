import type Anthropic from "@anthropic-ai/sdk";
import { FinishReason, type GenerateContentParameters } from "@google/genai";
import { describe, expect, it, vi } from "vitest";
import { summarizeWithClaude, summarizeWithGemini, type SummaryRequest } from "./stats-summary";

const request: SummaryRequest = {
  period: "30 ngày, từ 2026-11-13 đến 2026-12-12",
  facts: ["Lượt xem 30 ngày: 1,234.", "Có 2 tranh đang chờ duyệt."],
};
const answer = JSON.stringify({ summary: " Có 2 tranh đang chờ duyệt. Lượt xem 30 ngày là 1,234. " });

/** A fake Gemini client whose next response is `text` with the given finish reason. */
function geminiReturning(text: string, finishReason: FinishReason = FinishReason.STOP) {
  const generateContent = vi.fn(async () => ({
    text,
    candidates: [{ finishReason }],
    usageMetadata: { promptTokenCount: 1_000_000, candidatesTokenCount: 0 },
  }));
  const client = { models: { generateContent } } as unknown as Parameters<typeof summarizeWithGemini>[0];
  return { client, generateContent };
}

/** A fake Claude client whose next answer is `text` with the given stop reason. */
function claudeAnswering(text: string, stop_reason: Anthropic.StopReason = "end_turn") {
  const usage = { input_tokens: 1_000_000, output_tokens: 0 };
  const create = vi.fn(async () => ({ content: [{ type: "text", text }], stop_reason, usage }));
  return { client: { messages: { create } } as unknown as Parameters<typeof summarizeWithClaude>[0], create };
}

describe("summarizeWithGemini", () => {
  it("returns the paragraph, trimmed, with its cost", async () => {
    const { client } = geminiReturning(answer);
    const result = await summarizeWithGemini(client, request);
    expect(result).toMatchObject({ ok: true, text: "Có 2 tranh đang chờ duyệt. Lượt xem 30 ngày là 1,234." });
    expect(result.costUsd).toBeGreaterThan(0);
  });

  it("reports a refusal when a safety filter stopped the answer", async () => {
    const { client } = geminiReturning("", FinishReason.SAFETY);
    expect(await summarizeWithGemini(client, request)).toMatchObject({ ok: false, error: "refused" });
  });

  it("gives no paragraph for a cut-off answer", async () => {
    const { client } = geminiReturning(answer.slice(0, 20), FinishReason.MAX_TOKENS);
    expect(await summarizeWithGemini(client, request)).toMatchObject({ ok: false, error: "unusable" });
  });

  it("sends the facts as one JSON message and asks for JSON back", async () => {
    const { client, generateContent } = geminiReturning(answer);
    await summarizeWithGemini(client, request);
    const sent = (generateContent.mock.calls[0] as unknown as [GenerateContentParameters])[0];
    expect(sent.model).toBe("gemini-3.5-flash-lite");
    expect(sent.config).toMatchObject({ responseMimeType: "application/json" });
    expect(sent.config?.responseJsonSchema).not.toHaveProperty("$schema");
    expect(sent.contents).toEqual([{ role: "user", parts: [{ text: JSON.stringify(request) }] }]);
  });
});

describe("summarizeWithClaude", () => {
  it("returns the paragraph with its cost", async () => {
    const { client } = claudeAnswering(answer);
    expect(await summarizeWithClaude(client, request)).toEqual({
      ok: true,
      text: "Có 2 tranh đang chờ duyệt. Lượt xem 30 ngày là 1,234.",
      costUsd: 0.1,
    });
  });

  it("reports a refusal", async () => {
    const { client } = claudeAnswering("", "refusal");
    expect(await summarizeWithClaude(client, request)).toEqual({ ok: false, error: "refused", costUsd: 0.1 });
  });

  it("gives no paragraph for a cut-off answer", async () => {
    const { client } = claudeAnswering(answer.slice(0, 20), "max_tokens");
    expect(await summarizeWithClaude(client, request)).toMatchObject({ ok: false, error: "unusable" });
  });

  it("sends the facts as data to the model in the plan", async () => {
    const { client, create } = claudeAnswering(answer);
    await summarizeWithClaude(client, request);
    const sent = (create.mock.calls[0] as unknown as [Anthropic.MessageCreateParamsNonStreaming])[0];
    expect(sent.model).toBe("claude-haiku-5-5");
    expect(sent.messages).toEqual([{ role: "user", content: [{ type: "text", text: JSON.stringify(request) }] }]);
  });
});

describe("the paragraph's checks", () => {
  it.each([
    ["text that is not JSON", "Xin chào"],
    ["an empty summary", JSON.stringify({ summary: "   " })],
    ["a missing summary", JSON.stringify({ text: "Có 2 tranh." })],
    ["a summary far too long", JSON.stringify({ summary: "a".repeat(901) })],
  ])("gives no paragraph for %s", async (_, text) => {
    const { client } = geminiReturning(text);
    expect(await summarizeWithGemini(client, request)).toMatchObject({ ok: false, error: "unusable" });
  });
});
