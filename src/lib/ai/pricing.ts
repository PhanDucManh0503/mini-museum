/**
 * Paid prices in USD per million tokens, from the Claude and Gemini pricing pages on 12/12/2026 (Claude: prompts up to
 * 100K tokens; longer ones cost 5x and are never sent here). On Gemini's free tier the bill is 0 and these numbers say
 * what the same calls would cost on the paid tier. Check the pages again before changing models.
 */
export const PRICES = {
  "claude-haiku-5-5": { input: 0.1, output: 0.5 },
  "gemini-3.5-flash-lite": { input: 0.3, output: 2.5 },
  /** Text in, audio out (25 tokens a second of audio). Introductory price until 31/12/2026, then twice this. */
  "gemini-3.8-flash-tts": { input: 0.5, output: 9 },
  /** Embeddings (P4.8): the image input price, the higher of the two (text is 0.2), since each call sends a picture. */
  "gemini-embedding-2": { input: 0.45, output: 0 },
} as const;

export type AiModel = keyof typeof PRICES;

export type TokenUsage = {
  input_tokens: number;
  output_tokens: number;
  cache_creation_input_tokens?: number | null;
  cache_read_input_tokens?: number | null;
};

/** What one call cost. Cache writes are billed at 1.25x the input price and cache reads at 0.1x. */
export function costUsd(model: AiModel, usage: TokenUsage): number {
  const price = PRICES[model];
  const input =
    usage.input_tokens + 1.25 * (usage.cache_creation_input_tokens ?? 0) + 0.1 * (usage.cache_read_input_tokens ?? 0);
  return (input * price.input + usage.output_tokens * price.output) / 1_000_000;
}
