import type Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it, vi } from "vitest";
import type { CheckInput } from "./artwork-check";
import { checkWithClaude as checkArtwork } from "./claude";
import { DEFAULT_MEDIUMS } from "../artworks/mediums";
import { SAMPLE_SECTIONS } from "../artworks/sample";

const input: CheckInput = {
  image: { data: "aGk=", mediaType: "image/webp" },
  sections: SAMPLE_SECTIONS,
  mediums: DEFAULT_MEDIUMS,
  title: "Rem",
  description: "Vẽ Rem",
};
const usage = { input_tokens: 1_000_000, output_tokens: 0 };

/** A fake client whose next answer is `text` with the given stop reason. */
function clientAnswering(text: string, stop_reason: Anthropic.StopReason = "end_turn") {
  const create = vi.fn(async () => ({ content: [{ type: "text", text }], stop_reason, usage }));
  return { client: { messages: { create } } as unknown as Parameters<typeof checkArtwork>[0], create };
}

const answer = (fields: object) =>
  JSON.stringify({
    theme: "anime",
    medium: "chi-mau",
    title: " Rem ",
    fandom: "Re:Zero",
    needsReview: false,
    reason: null,
    ...fields,
  });

describe("checkWithClaude", () => {
  it("returns the suggestion and flag, cleaned up for the upload form", async () => {
    const { client } = clientAnswering(answer({ medium: "khac", fandom: " ", reason: "ignored" }));
    expect(await checkArtwork(client, input)).toEqual({
      ok: true,
      suggestion: { theme: "anime", medium: undefined, title: "Rem", fandom: undefined },
      flag: { needsReview: false, reason: undefined },
      costUsd: 0.1,
    });
  });

  it("keeps the reason when the drawing needs a close look", async () => {
    const { client } = clientAnswering(answer({ needsReview: true, reason: "Có số điện thoại trong tranh." }));
    const result = await checkArtwork(client, input);
    expect(result.ok && result.flag).toEqual({ needsReview: true, reason: "Có số điện thoại trong tranh." });
  });

  it("reports a refusal so the review queue can show it", async () => {
    const { client } = clientAnswering("", "refusal");
    expect(await checkArtwork(client, input)).toEqual({ ok: false, error: "refused", costUsd: 0.1 });
  });

  it.each([
    ["a cut-off answer", answer({}).slice(0, 20), "max_tokens"],
    ["text that is not JSON", "Xin chào", "end_turn"],
    ["a section that does not exist", answer({ theme: "phong-canh" }), "end_turn"],
    ["an empty title", answer({ title: "  " }), "end_turn"],
  ] as const)("gives no suggestion for %s", async (_, text, stop) => {
    const { client } = clientAnswering(text, stop);
    expect(await checkArtwork(client, input)).toMatchObject({ ok: false, error: "unusable" });
  });

  it("sends the student's text as data, with the image, to the model in the plan", async () => {
    const { client, create } = clientAnswering(answer({}));
    await checkArtwork(client, input);
    const request = (create.mock.calls[0] as unknown as [Anthropic.MessageCreateParamsNonStreaming])[0];
    expect(request.model).toBe("claude-haiku-5-5");
    const [image, text] = request.messages[0].content as Anthropic.ContentBlockParam[];
    expect(image).toMatchObject({ type: "image", source: { type: "base64", media_type: "image/webp", data: "aGk=" } });
    expect(text).toEqual({ type: "text", text: "<student_text>\nTitle: Rem\nDescription: Vẽ Rem\n</student_text>" });
  });
});
