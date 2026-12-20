import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { T } from "@/components/i18n/t";
import { RULES_CHANGES, RULES_DRAFT } from "@/lib/auth/rules";
import { needsRulesConsent, rulesAcceptPath } from "@/lib/auth/rules-consent";
import { getCurrentProfile, getCurrentUserId, safeNext } from "@/lib/auth/session";
import { AcceptForm } from "./accept-form";

export const metadata: Metadata = { title: "Quy định mới", robots: { index: false } };

/** Reads the session and may redirect before anything renders, so the page blocks rather than streams. */
export const instant = false;

/**
 * P2.2: a student who accepted earlier rules reads what changed and accepts the new ones, then goes back to the page
 * that sent them here (`next`). Anyone with nothing to accept goes straight on.
 */
export default async function AcceptRulesPage({ searchParams }: PageProps<"/rules/accept">) {
  const next = safeNext((await searchParams).next);
  if (!(await getCurrentUserId())) redirect(`/login?next=${encodeURIComponent(rulesAcceptPath(next))}`);
  const profile = await getCurrentProfile();
  if (!profile) redirect(`/welcome?next=${encodeURIComponent(next)}`);
  if (!needsRulesConsent(profile)) redirect(next);

  return (
    <div className="mx-auto max-w-lg px-4 py-12 sm:py-16">
      <h1 className="font-display text-3xl font-bold">
        <T vi="Quy định đã thay đổi" en="The rules have changed" />
      </h1>
      <T
        as="div"
        className="mt-3 text-ink-soft"
        vi="Em đã đồng ý một bản quy định trước đây. Trước khi đăng tranh, sửa tranh hay đổi hồ sơ, em đọc những điểm mới và đồng ý bản mới nhé."
        en="You accepted an earlier version of the rules. Before you post, edit a work or change your profile, read what is new and accept the new version."
      />

      <section aria-labelledby="changes" className="mt-8 rounded-xl border border-ink/10 bg-white/60 p-5">
        <h2 id="changes" className="font-semibold">
          <T vi="Điểm mới" en="What is new" />
        </h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-ink-soft">
          {RULES_CHANGES.map((change) => (
            <li key={change}>{change}</li>
          ))}
        </ul>
        {RULES_DRAFT && (
          <p className="mt-3 text-sm text-ink-soft">
            <T
              vi="Quy định vẫn là bản nháp, đang chờ giáo viên duyệt."
              en="The rules are still a draft, waiting for a teacher's review."
            />
          </p>
        )}
        <a
          href="/rules"
          target="_blank"
          rel="noopener"
          className="mt-4 inline-block text-sm font-semibold text-accent underline underline-offset-2"
        >
          <T vi="Đọc đầy đủ quy định (mở tab mới)" en="Read the full rules (opens a new tab)" />
        </a>
      </section>

      <AcceptForm next={next} />

      <p className="mt-6 text-sm text-ink-soft">
        <T
          vi="Chưa muốn đồng ý? Em vẫn xem được tranh của mình, xoá tranh chưa trưng bày hay xin gỡ tranh. Muốn xoá cả tài khoản thì xem "
          en="Not ready to accept? You can still see your works, delete those not on show or ask for one to be taken down. To delete your account, see "
        />
        <Link href="/rules#xoa-du-lieu" className="underline underline-offset-2">
          <T vi="cách xin xoá dữ liệu" en="how to ask for deletion" />
        </Link>
        .
      </p>
    </div>
  );
}
