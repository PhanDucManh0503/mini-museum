import "server-only";
import { adminSupabase } from "@/lib/supabase/admin";

/**
 * Adds AI calls to the month's sum (table ai_spend, P1.24), which /admin compares with the AI budget. `task` is the
 * label the call is logged under. Never throws and never holds an answer back: a call that could not be counted is
 * logged, and its cost is in the log too.
 */
export async function countAiCalls(task: string, costUsd: number, calls = 1): Promise<void> {
  try {
    const supabase = adminSupabase();
    if (!supabase) return;
    const { error } = await supabase.rpc("count_ai_calls", { task, cost_usd: costUsd, calls });
    if (error) throw new Error(error.message);
  } catch (e) {
    console.error(JSON.stringify({ ai: task, costUsd, spend: "not_counted", error: e instanceof Error ? e.message : String(e) }));
  }
}
