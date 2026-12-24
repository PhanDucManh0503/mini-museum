import type { GoogleGenAI } from "@google/genai";
import { costUsd } from "./pricing.ts";
import type { VoiceId } from "./providers.ts";

/**
 * A Vietnamese AI voice reading a work's commentary (3D.8), made once when an admin asks for it at /admin/narration,
 * heard there, and kept only if they save it. Gemini only: Claude has no text-to-speech.
 */

/** Gemini's text-to-speech model; Vietnamese is one of its languages (found by itself from the text). */
export const VOICE_MODEL = "gemini-3.8-flash-tts" as const;

/** How the voice should sound; read as a direction, not spoken (the text itself is read word for word). */
const STYLE = "a warm, calm museum guide speaking to secondary-school students, unhurried, clear Vietnamese";

/** MP3 at this rate is about 8 KB a second: 3,000 characters (around 4 minutes) stay far under the 10 MB limit. */
const BIT_RATE = 64_000;

/** Long commentaries take a while to read out. */
export const VOICE_TIMEOUT_MS = 120_000;

export type VoiceResult =
  | { ok: true; audio: Buffer; type: "audio/mpeg" | "audio/wav"; costUsd: number }
  /**
   * unusable: no audio, or audio of a kind the bucket does not take. The answer does not say why: "failed" is an error
   * on Google's side as well as a text it would not read.
   */
  | { ok: false; error: "unusable"; costUsd: number };

export type VoiceClient = Pick<GoogleGenAI, "interactions">;

/** Reads `text` aloud. API errors (network, quota, bad key) are thrown for the caller to handle. */
export async function speakWithGemini(client: VoiceClient, text: string, voice: VoiceId): Promise<VoiceResult> {
  const interaction = await client.interactions.create(
    {
      model: VOICE_MODEL,
      input: [
        {
          type: "user_input",
          content: [{ type: "text", text, annotations: [{ type: "speech_metadata", style: STYLE }] }],
        },
      ],
      response_format: { type: "audio", mime_type: "audio/mp3", bit_rate: BIT_RATE },
      generation_config: { speech_config: [{ voice }] },
      // The text is public commentary, but nothing needs Google to keep it.
      store: false,
    },
    { timeout_ms: VOICE_TIMEOUT_MS },
  );
  return readVoice(interaction);
}

type VoiceAnswer = {
  status?: string;
  output_audio?: { data?: string; mime_type?: string };
  usage?: { total_input_tokens?: number; total_output_tokens?: number };
};

/** The audio from Gemini's answer, as the bytes to store and their type. */
export function readVoice(answer: VoiceAnswer): VoiceResult {
  const cost = costUsd(VOICE_MODEL, {
    input_tokens: answer.usage?.total_input_tokens ?? 0,
    output_tokens: answer.usage?.total_output_tokens ?? 0,
  });
  const audio = answer.output_audio;
  if (!audio?.data) return { ok: false, error: "unusable", costUsd: cost };
  if (answer.status && answer.status !== "completed") return { ok: false, error: "unusable", costUsd: cost };
  const mime = audio.mime_type ?? "audio/mp3";
  const type = mime === "audio/mp3" || mime === "audio/mpeg" ? "audio/mpeg" : mime === "audio/wav" ? "audio/wav" : null;
  if (!type) return { ok: false, error: "unusable", costUsd: cost };
  const bytes = Buffer.from(audio.data, "base64");
  if (bytes.length === 0) return { ok: false, error: "unusable", costUsd: cost };
  return { ok: true, audio: bytes, type, costUsd: cost };
}
