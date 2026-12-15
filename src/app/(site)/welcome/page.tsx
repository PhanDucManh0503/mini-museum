import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { T } from "@/components/i18n/t";
import { landingFor } from "@/lib/auth/roles";
import { getCurrentProfile, getCurrentUserId, safeNext } from "@/lib/auth/session";
import { RULES_SUMMARY } from "@/lib/auth/rules";
import { WelcomeForm } from "./welcome-form";

export const metadata: Metadata = { title: "Chào mừng", robots: { index: false } };

/** Reads the session and may redirect before anything renders, so the page blocks rather than streams. */
export const instant = false;

/**
 * First sign-in only: pick a display name, say who you are (a student, or a teacher asking for admin rights, P3.12)
 * and accept the rules, which creates the profile.
 */
export default async function WelcomePage({ searchParams }: PageProps<"/welcome">) {
  const next = safeNext((await searchParams).next);
  if (!(await getCurrentUserId())) redirect(`/login?next=${encodeURIComponent(next)}`);
  const profile = await getCurrentProfile();
  if (profile) redirect(landingFor(profile, next));

  return (
    <div className="mx-auto max-w-lg px-4 py-12 sm:py-16">
      <h1 className="font-display text-3xl font-bold">
        <T vi="Chào mừng đến Mini Museum" en="Welcome to Mini Museum" />
      </h1>
      <T
        as="div"
        className="mt-3 text-ink-soft"
        vi="Trước khi bắt đầu: chọn một tên hiển thị, cho biết bạn là học sinh hay giáo viên, và đọc quy định."
        en="Before you start: pick a display name, tell us whether you are a student or a teacher, and read the rules."
      />

      <section aria-labelledby="rules" className="mt-8 rounded-xl border border-ink/10 bg-white/60 p-5">
        <h2 id="rules" className="font-semibold">
          Quy định tóm tắt
        </h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-ink-soft">
          {RULES_SUMMARY.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
        {/* A new tab, so the name typed below is not lost. */}
        <a
          href="/rules"
          target="_blank"
          rel="noopener"
          className="mt-4 inline-block text-sm font-semibold text-accent underline underline-offset-2"
        >
          Đọc đầy đủ quy định (mở tab mới)
        </a>
      </section>

      <WelcomeForm next={next} />
    </div>
  );
}
