import { z } from "zod";

/**
 * What every AI feature has in common: a system prompt, a JSON answer of a known shape, and the same three ways a reply
 * can end. A feature defines its task here and runs it with `geminiJson` (./gemini.ts) or `claudeJson` (./claude.ts),
 * which read and check the answer the same way, so a new feature is its prompt and its schema.
 */

/** How the model's turn ended, in terms both providers map onto. */
export type Ending = "done" | "cut" | "refused";

/**
 * refused: the model's safety check declined; unusable: the answer was cut off or did not pass the schema. The cost
 * is kept either way: the call was billed.
 */
export type AiFailure = { ok: false; error: "refused" | "unusable"; costUsd: number };
export type JsonResult<T> = { ok: true; data: T; costUsd: number } | AiFailure;

export type JsonTask<T> = {
  prompt: string;
  /** The shape the model is asked for (structured output): sent as JSON Schema to Gemini, as a format to Claude. */
  shape: z.ZodObject;
  /** How the answer is checked and cleaned before use. */
  read: z.ZodType<T>;
  maxTokens: number;
  timeoutMs: number;
  /** `shape` as Gemini takes it: without "$schema", which it refuses. */
  jsonSchema: Record<string, unknown>;
};

/**
 * A task whose answer is read with `read`, or with `shape` itself when the model's shape needs no cleaning.
 * Thinking is kept low for every task: each is one short, well-specified answer.
 */
export function jsonTask<S extends z.ZodObject, T = z.output<S>>(task: {
  prompt: string;
  shape: S;
  read?: z.ZodType<T>;
  maxTokens: number;
  timeoutMs: number;
}): JsonTask<T> {
  const jsonSchema: Record<string, unknown> = z.toJSONSchema(task.shape);
  delete jsonSchema.$schema;
  return { ...task, read: task.read ?? (task.shape as unknown as z.ZodType<T>), jsonSchema };
}

/** The answer from a finished reply; a refused, cut-off or malformed one gives none. */
export function readJson<T>(read: z.ZodType<T>, text: string, ending: Ending, costUsd: number): JsonResult<T> {
  if (ending === "refused") return { ok: false, error: "refused", costUsd };
  const answer = ending === "done" ? read.safeParse(parseJson(text)) : undefined;
  if (!answer?.success) return { ok: false, error: "unusable", costUsd };
  return { ok: true, data: answer.data, costUsd };
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
