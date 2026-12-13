import type Anthropic from "@anthropic-ai/sdk";
import { FinishReason, type GenerateContentParameters } from "@google/genai";
import { describe, expect, it, vi } from "vitest";
import { answerWithClaude, answerWithGemini, type AssistantRequest } from "./admin-assistant";

const request: AssistantRequest = {
  question: "Có bao nhiêu tranh chờ duyệt?",
  today: "2026-12-13",
  sections: [{ id: "waiting", title: "Việc đang chờ admin", lines: ["Tranh chờ duyệt: 2."] }],
};
const answer = JSON.stringify({ answer: " Đang có 2 tranh chờ duyệt. ", sources: ["waiting"] });

/** A fake Gemini client whose next response is `text` with the given finish reason. */
function geminiReturning(text: string, finishReason: FinishReason = FinishReason.STOP) {
  const generateContent = vi.fn(async () => ({
    text,
    candidates: [{ finishReason }],
    usageMetadata: { promptTokenCount: 1_000_000, candidatesTokenCount: 0 },
  }));
  const client = { models: { generateContent } } as unknown as Parameters<typeof answerWithGemini>[0];
  return { client, generateContent };
}

/** A fake Claude client whose next answer is `text` with the given stop reason. */
function claudeAnswering(text: string, stop_reason: Anthropic.StopReason = "end_turn") {
  const usage = { input_tokens: 1_000_000, output_tokens: 0 };
  const create = vi.fn(async () => ({ content: [{ type: "text", text }], stop_reason, usage }));
  return { client: { messages: { create } } as unknown as Parameters<typeof answerWithClaude>[0], create };
}

describe("answerWithGemini", () => {
  it("returns the answer, trimmed, the sections it used and its cost", async () => {
    const { client } = geminiReturning(answer);
    const result = await answerWithGemini(client, request);
    expect(result).toMatchObject({ ok: true, text: "Đang có 2 tranh chờ duyệt.", sources: ["waiting"] });
    expect(result.costUsd).toBeCloseTo(0.3);
  });

  it("reports a refusal when a safety filter stopped the answer", async () => {
    const { client } = geminiReturning("", FinishReason.SAFETY);
    expect(await answerWithGemini(client, request)).toMatchObject({ ok: false, error: "refused" });
  });

  it("gives no answer when it was cut off", async () => {
    const { client } = geminiReturning(answer.slice(0, 20), FinishReason.MAX_TOKENS);
    expect(await answerWithGemini(client, request)).toMatchObject({ ok: false, error: "unusable" });
  });

  it("sends the question and the data as one JSON message, with no tool, and asks for JSON back", async () => {
    const { client, generateContent } = geminiReturning(answer);
    await answerWithGemini(client, request);
    const sent = (generateContent.mock.calls[0] as unknown as [GenerateContentParameters])[0];
    expect(sent.model).toBe("gemini-3.5-flash-lite");
    expect(sent.config).toMatchObject({ responseMimeType: "application/json" });
    expect(sent.config?.tools).toBeUndefined();
    expect(sent.config?.responseJsonSchema).not.toHaveProperty("$schema");
    expect(sent.contents).toEqual([{ role: "user", parts: [{ text: JSON.stringify(request) }] }]);
  });
});

describe("answerWithClaude", () => {
  it("returns the answer with its cost", async () => {
    const { client } = claudeAnswering(answer);
    expect(await answerWithClaude(client, request)).toEqual({
      ok: true,
      text: "Đang có 2 tranh chờ duyệt.",
      sources: ["waiting"],
      costUsd: 0.1,
    });
  });

  it("reports a refusal", async () => {
    const { client } = claudeAnswering("", "refusal");
    expect(await answerWithClaude(client, request)).toEqual({ ok: false, error: "refused", costUsd: 0.1 });
  });

  it("gives no answer when it was cut off", async () => {
    const { client } = claudeAnswering(answer.slice(0, 20), "max_tokens");
    expect(await answerWithClaude(client, request)).toMatchObject({ ok: false, error: "unusable" });
  });

  it("sends the data as one message to the model in the plan, with no tool", async () => {
    const { client, create } = claudeAnswering(answer);
    await answerWithClaude(client, request);
    const sent = (create.mock.calls[0] as unknown as [Anthropic.MessageCreateParamsNonStreaming])[0];
    expect(sent.model).toBe("claude-haiku-5-5");
    expect(sent.tools).toBeUndefined();
    expect(sent.messages).toEqual([{ role: "user", content: [{ type: "text", text: JSON.stringify(request) }] }]);
  });
});

describe("the answer's checks", () => {
  it.each([
    ["text that is not JSON", "Xin chào"],
    ["an empty answer", JSON.stringify({ answer: "  ", sources: [] })],
    ["no list of sources", JSON.stringify({ answer: "Có 2 tranh." })],
    ["an answer far too long", JSON.stringify({ answer: "a".repeat(1501), sources: [] })],
  ])("gives no answer for %s", async (_, text) => {
    const { client } = claudeAnswering(text);
    expect(await answerWithClaude(client, request)).toMatchObject({ ok: false, error: "unusable" });
  });
});
