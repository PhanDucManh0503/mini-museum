"use server";

import { headers } from "next/headers";
import { getArtworkByCode } from "@/lib/artworks/repository";
import { checkReportLimit } from "@/lib/limits";
import { adminSupabase } from "@/lib/supabase/admin";
import { isReportReason } from "./reasons";

/**
 * A visitor reports a work on show (P2.8). No account needed and nothing about the sender kept (see "reports" in
 * supabase/schema.sql). Answers in both languages: the artwork page is bilingual.
 */

export type ReportResult = { ok: true } | { error: { vi: string; en: string } };

const TRY_LATER = { vi: "Chưa gửi được, bạn thử lại sau nhé.", en: "Could not send it. Please try again later." };

/** The limit is per network address, so whoever reads this may not have sent any report themselves. */
const TOO_MANY = {
  vi: "Mạng bạn đang dùng vừa gửi nhiều báo cáo. Bạn thử lại sau khoảng một tiếng, hoặc báo cho giáo viên nhé.",
  en: "Many reports have just come from the network you are on. Please try again in about an hour, or tell a teacher.",
};

export async function reportArtwork(code: string, reason: string): Promise<ReportResult> {
  if (!isReportReason(reason)) return { error: { vi: "Bạn hãy chọn một lý do.", en: "Please pick a reason." } };
  // Only works on show: the same answer as the page, so codes of works waiting for review give nothing away.
  const found = await getArtworkByCode(code);
  if (found.kind !== "found") return { error: TRY_LATER };

  // The first address in x-forwarded-for is the visitor's on Vercel. Held only as a hash in memory (limits.ts).
  const address = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || null;
  if (!checkReportLimit(address)) return { error: TOO_MANY };

  const secret = adminSupabase();
  if (!secret) return { error: TRY_LATER };
  // The secret key only for this one function, which can do nothing but add a report (supabase/schema.sql).
  const { error } = await secret.rpc("report_artwork", { work_code: code, reason });
  if (error) {
    console.error(JSON.stringify({ report: "not_saved", error: error.message }));
    return { error: TRY_LATER };
  }
  return { ok: true };
}
