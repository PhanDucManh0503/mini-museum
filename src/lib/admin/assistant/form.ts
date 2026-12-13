import { z } from "zod";

/** Long enough for any real question; short enough that a pasted document is not sent to the AI. */
export const QUESTION_MAX = 300;

const QuestionSchema = z
  .string("Hãy gõ câu hỏi.")
  .trim()
  .min(3, "Hãy gõ câu hỏi.")
  .max(QUESTION_MAX, `Câu hỏi dài quá ${QUESTION_MAX} ký tự, hãy hỏi ngắn hơn.`);

/** The question for the admin assistant (P4.7), or the problem with it in words for the admin. */
export function readQuestion(value: unknown): { question: string } | { error: string } {
  const parsed = QuestionSchema.safeParse(value);
  return parsed.success ? { question: parsed.data.replace(/\s+/g, " ") } : { error: parsed.error.issues[0].message };
}
