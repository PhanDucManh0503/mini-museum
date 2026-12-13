import { cacheLife } from "next/cache";
import { aiProvider, summarizeStats, type AiProvider } from "@/lib/ai";
import { groundedIn, type SummaryInput } from "./summary";

/** A paragraph the AI wrote from the facts, and which service wrote it. */
export type WrittenSummary = { text: string; provider: AiProvider };

/**
 * The statistics in a short paragraph (P4.6), or null when AI is off or gave no paragraph to trust. Kept per set of
 * facts for a few hours: the same numbers are not sent twice, and new numbers (a new day, a new period) get a new
 * paragraph. A failed or untrusted answer is not kept, so the next visit tries again.
 */
export async function writtenSummary(input: SummaryInput): Promise<WrittenSummary | null> {
  if (!aiProvider()) return null;
  try {
    return await keptSummary(input);
  } catch {
    return null;
  }
}

async function keptSummary(input: SummaryInput): Promise<WrittenSummary> {
  "use cache";
  cacheLife("hours");

  const answer = await summarizeStats(input);
  if (!answer?.result.ok) throw new Error("no summary");
  // A number the facts do not have means the AI counted or guessed: show the facts alone rather than that.
  if (!groundedIn(answer.result.text, input)) {
    console.warn(JSON.stringify({ ai: "stats-summary", provider: answer.provider, dropped: "number not in facts" }));
    throw new Error("summary not grounded");
  }
  return { text: answer.result.text, provider: answer.provider };
}
