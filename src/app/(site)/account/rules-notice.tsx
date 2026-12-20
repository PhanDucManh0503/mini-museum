"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { T } from "@/components/i18n/t";
import { rulesAcceptPath } from "@/lib/auth/rules-consent";

/**
 * Under the student's tabs while new rules wait to be accepted (P2.2): they may still look around and delete or take
 * down their works, but posting, editing and the profile ask first. Comes back to this page after accepting.
 */
export function RulesNotice() {
  const pathname = usePathname();
  return (
    <div className="mx-auto max-w-6xl px-4 pt-4 sm:px-6">
      <p role="status" className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">
        <T
          vi="Quy định của Mini Museum vừa thay đổi. Em đọc và đồng ý quy định mới để đăng tranh, sửa tranh hay đổi hồ sơ."
          en="The Mini Museum rules have changed. Read and accept the new rules to post, edit a work or change your profile."
        />{" "}
        <Link href={rulesAcceptPath(pathname)} className="font-semibold underline underline-offset-2">
          <T vi="Đọc và đồng ý" en="Read and accept" />
        </Link>
      </p>
    </div>
  );
}
