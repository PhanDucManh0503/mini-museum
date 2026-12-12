"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getCurrentProfile, getCurrentUserId, safeNext } from "@/lib/auth/session";
import { RULES_VERSION } from "@/lib/auth/rules";
import { serverSupabase } from "@/lib/supabase/server";
import { siteUrl } from "@/lib/site";

/** Starts "Sign in with Google": Supabase sends the browser to Google, then back to /auth/callback. */
export async function signInWithGoogle(formData: FormData) {
  const supabase = await serverSupabase();
  if (!supabase) redirect("/login?error=config");

  const next = safeNext(formData.get("next"));
  // Come back to the address the page was opened on (localhost in dev, the real domain in production).
  // It must be listed under Authentication → URL Configuration → Redirect URLs in Supabase.
  const origin = (await headers()).get("origin") ?? siteUrl();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}`,
      // Always show Google's account picker: on a shared school computer the last person's account
      // must not be reused silently.
      queryParams: { prompt: "select_account" },
    },
  });
  if (error || !data.url) redirect("/login?error=start");
  redirect(data.url);
}

export async function signOut() {
  const supabase = await serverSupabase();
  await supabase?.auth.signOut();
  redirect("/");
}

const welcomeSchema = z.object({
  displayName: z
    .string()
    .transform((s) => s.normalize("NFC").replace(/\s+/g, " ").trim())
    .pipe(z.string().min(2, "Tên hiển thị cần ít nhất 2 ký tự.").max(40, "Tên hiển thị tối đa 40 ký tự.")),
  acceptRules: z.literal("on", { error: "Em cần đồng ý quy định để tiếp tục." }),
  next: z.string().optional(),
});

export type WelcomeState = { error?: string; displayName?: string };

/** The welcome step: creates the profile once the person has picked a name and accepted the rules. */
export async function completeWelcome(_prev: WelcomeState, formData: FormData): Promise<WelcomeState> {
  const userId = await getCurrentUserId();
  if (!userId) redirect("/login?next=/welcome");

  const parsed = welcomeSchema.safeParse(Object.fromEntries(formData));
  const typed = String(formData.get("displayName") ?? "");
  if (!parsed.success) return { error: parsed.error.issues[0].message, displayName: typed };
  const next = safeNext(parsed.data.next);

  if (!(await getCurrentProfile())) {
    const supabase = await serverSupabase();
    const { error } = await supabase!
      .from("profiles")
      .insert({ id: userId, display_name: parsed.data.displayName, rules_version: RULES_VERSION });
    // 23505: the profile already exists (the form was sent twice): carry on as if this one succeeded.
    if (error && error.code !== "23505") {
      return { error: "Chưa lưu được, em thử lại sau ít phút nhé.", displayName: typed };
    }
  }
  redirect(next);
}
