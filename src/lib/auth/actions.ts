"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { avatarSchema, bioSchema, displayNameSchema } from "@/lib/profile/fields";
import { getCurrentProfile, getCurrentUserId, safeNext } from "@/lib/auth/session";
import { accountGone } from "@/lib/auth/account-gone";
import { landingFor } from "@/lib/auth/roles";
import { RULES_VERSION } from "@/lib/auth/rules";
import { needsRulesConsent, RULES_REFUSAL } from "@/lib/auth/rules-consent";
import { serverSupabase } from "@/lib/supabase/server";
import { siteUrl } from "@/lib/site";

/** Starts "Sign in with Google": Supabase sends the browser to Google, then back to /auth/callback. */
export async function signInWithGoogle(formData: FormData) {
  const supabase = await serverSupabase();
  if (!supabase) redirect("/login?error=config");

  // Empty when the sign-in page was opened without a page to return to: the callback then picks the person's home.
  const next = safeNext(formData.get("next"), "");
  // Come back to the address the page was opened on (localhost in dev, the real domain in production).
  // It must be listed under Authentication → URL Configuration → Redirect URLs in Supabase.
  const origin = (await headers()).get("origin") ?? siteUrl();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${origin}/auth/callback${next ? `?next=${encodeURIComponent(next)}` : ""}`,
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

/** "Use another Gmail" on /welcome: signs out and goes straight back to the sign-in page. */
export async function switchAccount() {
  const supabase = await serverSupabase();
  await supabase?.auth.signOut();
  redirect("/login");
}

/** The account was deleted while its owner was still signed in (see accountGone): sign out and say so. */
export async function signOutDeletedAccount(): Promise<never> {
  const supabase = await serverSupabase();
  await supabase?.auth.signOut();
  redirect("/login?error=deleted");
}

const welcomeSchema = z.object({
  displayName: displayNameSchema,
  // P3.12: a teacher or school staff member asks for admin rights here; the super admin grants them.
  accountType: z.enum(["student", "teacher"]).default("student"),
  acceptRules: z.literal("on", { error: "Em cần đồng ý quy định để tiếp tục." }),
  next: z.string().optional(),
});

/** After an error, what the person had filled in: React empties the form when the action returns. */
export type WelcomeState = { error?: string; displayName?: string; accountType?: "student" | "teacher" };

/** The welcome step: creates the profile once the person has picked a name and accepted the rules. */
export async function completeWelcome(_prev: WelcomeState, formData: FormData): Promise<WelcomeState> {
  const userId = await getCurrentUserId();
  if (!userId) redirect("/login?next=/welcome");

  const parsed = welcomeSchema.safeParse(Object.fromEntries(formData));
  const typed = String(formData.get("displayName") ?? "");
  const accountType = formData.get("accountType") === "teacher" ? "teacher" : "student";
  if (!parsed.success) return { error: parsed.error.issues[0].message, displayName: typed, accountType };
  const teacher = accountType === "teacher";
  // A new account has no rights yet: a teacher waits on /account for the super admin, and nobody may go on to a page of
  // the admin area, which would be a 404.
  const next = teacher ? "/account" : landingFor(null, safeNext(parsed.data.next));

  if (!(await getCurrentProfile())) {
    const supabase = await serverSupabase();
    const { error } = await supabase!.from("profiles").insert({
      id: userId,
      display_name: parsed.data.displayName,
      rules_version: RULES_VERSION,
      // Only sent when asked, so students can still sign up if schema.sql has not run again yet.
      ...(teacher ? { wants_admin: true } : {}),
    });
    // 23505 is a duplicate: usually the form sent twice, and then the profile exists and all is well. It could
    // also be the rare clash of two random public codes, so check rather than assume.
    // The account was deleted by an admin after this session began: saving can never work, so sign out.
    if (accountGone(error)) await signOutDeletedAccount();
    if (error && !(error.code === "23505" && (await profileExists(userId)))) {
      return { error: "Chưa lưu được, em thử lại sau ít phút nhé.", displayName: typed, accountType };
    }
  }
  redirect(next);
}

async function profileExists(userId: string): Promise<boolean> {
  const supabase = await serverSupabase();
  const { data } = await supabase!.from("profiles").select("id").eq("id", userId).maybeSingle();
  return data !== null;
}

const profileSchema = z.object({
  displayName: displayNameSchema,
  bio: bioSchema,
  avatar: avatarSchema,
});

export type ProfileFormState = { error?: string; saved?: boolean; values?: Record<string, string> };

/**
 * Saves the profile form (P2.3). The avatar changes at once (it comes from a fixed set); a new name or bio waits
 * for a teacher in pending_display_name / pending_bio, and the public page keeps the approved ones meanwhile.
 * Sending back the approved value withdraws a change that was waiting.
 */
export async function updateProfile(_prev: ProfileFormState, formData: FormData): Promise<ProfileFormState> {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login?next=/account/profile");
  const values = Object.fromEntries([...formData].map(([k, v]) => [k, String(v)]));
  if (profile.status === "locked") return { error: "Tài khoản đang bị khoá nên chưa sửa được hồ sơ.", values };
  if (needsRulesConsent(profile)) return { error: RULES_REFUSAL, values };

  const parsed = profileSchema.safeParse(values);
  if (!parsed.success) return { error: parsed.error.issues[0].message, values };
  const { displayName, bio, avatar } = parsed.data;

  const supabase = await serverSupabase();
  const { error } = await supabase!
    .from("profiles")
    .update({
      avatar,
      pending_display_name: displayName === profile.displayName ? null : displayName,
      pending_bio: bio === (profile.bio ?? "") ? null : bio,
    })
    .eq("id", profile.id);
  if (error) return { error: "Chưa lưu được, em thử lại sau ít phút nhé.", values };

  // Profiles are read per request, never cached: re-render this page so it shows the new avatar and what waits.
  refresh();
  return { saved: true };
}
