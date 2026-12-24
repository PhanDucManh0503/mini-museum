import { describe, expect, it, vi } from "vitest";
import { readVoice, speakWithGemini, VOICE_MODEL, VOICE_TIMEOUT_MS, type VoiceClient } from "./voice";

const mp3 = Buffer.from("ID3 fake mp3").toString("base64");
const usage = { total_input_tokens: 100, total_output_tokens: 750 };

describe("reading the AI voice's answer", () => {
  it("returns the MP3 and what it cost (25 tokens a second of audio)", () => {
    const result = readVoice({ status: "completed", output_audio: { data: mp3, mime_type: "audio/mp3" }, usage });
    expect(result).toMatchObject({ ok: true, type: "audio/mpeg" });
    if (result.ok) expect(result.audio.toString()).toBe("ID3 fake mp3");
    // 100 text tokens at $0.50 and 750 audio tokens (30 s) at $9 per million.
    expect(result.costUsd).toBeCloseTo(0.00005 + 0.00675, 8);
  });

  it("takes a WAV if that is what came back, and nothing the bucket does not take", () => {
    expect(readVoice({ status: "completed", output_audio: { data: mp3, mime_type: "audio/wav" } })).toMatchObject({
      ok: true,
      type: "audio/wav",
    });
    expect(readVoice({ status: "completed", output_audio: { data: mp3, mime_type: "audio/l16" } })).toMatchObject({
      ok: false,
      error: "unusable",
    });
  });

  it("takes a failed answer, one with no audio or one cut short as unusable, with its cost", () => {
    expect(readVoice({ status: "failed", usage })).toMatchObject({ ok: false, error: "unusable" });
    expect(readVoice({ status: "completed" })).toMatchObject({ ok: false, error: "unusable", costUsd: 0 });
    expect(readVoice({ status: "completed", output_audio: { data: "" } })).toMatchObject({ ok: false });
    expect(readVoice({ status: "incomplete", output_audio: { data: mp3, mime_type: "audio/mp3" } })).toMatchObject({
      ok: false,
      error: "unusable",
    });
  });
});

describe("asking for the voice", () => {
  it("sends the words verbatim with the chosen voice, asks for MP3, keeps nothing at Google", async () => {
    const create = vi.fn(async (params: unknown, options: unknown) => {
      void params;
      void options;
      return { status: "completed", output_audio: { data: mp3, mime_type: "audio/mp3" }, usage };
    });
    const client = { interactions: { create } } as unknown as VoiceClient;
    const result = await speakWithGemini(client, "Bức tranh vẽ bằng bút bi xanh.", "Sulafat");
    expect(result.ok).toBe(true);
    const [params, options] = create.mock.calls[0] as [Record<string, unknown>, unknown];
    expect(params).toMatchObject({
      model: VOICE_MODEL,
      input: [{ type: "user_input", content: [{ type: "text", text: "Bức tranh vẽ bằng bút bi xanh." }] }],
      response_format: { type: "audio", mime_type: "audio/mp3" },
      generation_config: { speech_config: [{ voice: "Sulafat" }] },
      store: false,
    });
    expect(options).toEqual({ timeout_ms: VOICE_TIMEOUT_MS });
  });
});
