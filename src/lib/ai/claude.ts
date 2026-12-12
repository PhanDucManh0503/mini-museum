import type Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import {
  ModelAnswerSchema,
  readAnswer,
  studentText,
  SYSTEM_PROMPT,
  type ArtworkCheck,
  type CheckInput,
} from "./artwork-check.ts";
import { costUsd, type AiModel } from "./pricing.ts";

export const CLAUDE_MODEL: AiModel = "claude-haiku-5-5";

type MessagesClient = { messages: Pick<Anthropic["messages"], "create"> };

/** `create`, not `parse`: `parse` throws on a cut-off or refused answer, and those must come back as results here. */
const OUTPUT_FORMAT = zodOutputFormat(ModelAnswerSchema);

/** The check on Claude Haiku 5.5 (paid only). API errors are thrown for the caller to handle. */
export async function checkWithClaude(client: MessagesClient, input: CheckInput): Promise<ArtworkCheck> {
  const response = await client.messages.create({
    model: CLAUDE_MODEL,
    max_tokens: 2048,
    output_config: { effort: "low", format: OUTPUT_FORMAT },
    system: SYSTEM_PROMPT,
    messages: [
      {
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: input.image.mediaType, data: input.image.data } },
          { type: "text", text: studentText(input) },
        ],
      },
    ],
  });

  const text = response.content.find((block) => block.type === "text")?.text ?? "";
  const ending = response.stop_reason === "refusal" ? "refused" : response.stop_reason === "end_turn" ? "done" : "cut";
  return readAnswer(text, ending, costUsd(CLAUDE_MODEL, response.usage));
}
