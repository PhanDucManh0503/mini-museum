"use server";

import { redirect } from "next/navigation";
import { RULES_VERSION } from "@/lib/auth/rules";
import { rulesAcceptPath } from "@/lib/auth/rules-consent";
import { getCurrentProfile, safeNext } from "@/lib/auth/session";
import { serverSupabase } from "@/lib/supabase/server";

export type AcceptRulesState = { error?: string };

/**
 * /rules/accept (P2.2): records that the signed-in person accepts the current rules (accept_rules() in schema.sql,
 * which also logs it), then goes back to the page that asked (`next`).
 */
export async function acceptRules(_: AcceptRulesState, form: FormData): Promise<AcceptRulesState> {
  const next = safeNext(form.get("next"));
  if (!(await getCurrentProfile())) redirect(`/login?next=${encodeURIComponent(rulesAcceptPath(next))}`);
  if (form.get("accept") !== "on") return { error: "Em cần đánh dấu ô đồng ý để tiếp tục." };

  const supabase = await serverSupabase();
  const { error } = supabase
    ? await supabase.rpc("accept_rules", { version: RULES_VERSION })
    : { error: { message: "Supabase is not configured" } };
  if (error) {
    console.error("[rules] accept failed", error.message);
    return { error: "Chưa lưu được, em thử lại sau ít phút nhé." };
  }
  redirect(next);
}
