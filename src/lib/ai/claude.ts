import type Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { asCheck, checkTask, studentText, type ArtworkCheck, type CheckInput } from "./artwork-check.ts";
import { costUsd, type AiModel } from "./pricing.ts";
import { readJson, type Ending, type JsonResult, type JsonTask } from "./task.ts";

export const CLAUDE_MODEL: AiModel = "claude-haiku-5-5";

export type MessagesClient = { messages: Pick<Anthropic["messages"], "create"> };

/**
 * One task on Claude Haiku 5.5 (paid only): `input` is the user message, as text or as blocks (an image, then text).
 * `create`, not `parse`: `parse` throws on a cut-off or refused answer, and those must come back as results here.
 * API errors are thrown for the caller to handle.
 */
export async function claudeJson<T>(
  client: MessagesClient,
  task: JsonTask<T>,
  input: string | Anthropic.ContentBlockParam[],
): Promise<JsonResult<T>> {
  const response = await client.messages.create(
    {
      model: CLAUDE_MODEL,
      max_tokens: task.maxTokens,
      output_config: { effort: "low", format: zodOutputFormat(task.shape) },
      system: task.prompt,
      messages: [{ role: "user", content: typeof input === "string" ? [{ type: "text", text: input }] : input }],
    },
    { timeout: task.timeoutMs },
  );
  const text = response.content.find((block) => block.type === "text")?.text ?? "";
  const ending: Ending =
    response.stop_reason === "refusal" ? "refused" : response.stop_reason === "end_turn" ? "done" : "cut";
  return readJson(task.read, text, ending, costUsd(CLAUDE_MODEL, response.usage));
}

/** The upload check (P4.2, P4.3) on Claude: the drawing, then the student's own words. */
export async function checkWithClaude(client: MessagesClient, input: CheckInput): Promise<ArtworkCheck> {
  const { mediaType, data } = input.image;
  const image = { type: "image" as const, source: { type: "base64" as const, media_type: mediaType, data } };
  const task = checkTask(input.sections, input.mediums);
  return asCheck(await claudeJson(client, task, [image, { type: "text", text: studentText(input) }]));
}
