import { z } from "zod";

/** Matches review_note and audit_log.note in supabase/schema.sql. */
export const REVIEW_NOTE_MAX = 300;

export const DECISIONS = ["approve", "request_changes", "reject"] as const;
export type Decision = (typeof DECISIONS)[number];

/**
 * An admin's decision on a work waiting for review (P3.3). Asking for changes or refusing tells the student why,
 * so it needs a note; approving needs none. review_artwork() in the database checks the same again. `seen` ties the
 * decision to the copy of the work the admin looked at: a work its student changed since is not decided.
 */
export const reviewSchema = z
  .object({
    artworkId: z.uuid({ message: "Không rõ là tranh nào, tải lại trang rồi thử lại." }),
    /** The work's edited_at as the queue showed it, passed back as it came: review_artwork() compares it. */
    seen: z.string().min(1, { message: "Tải lại trang rồi thử lại." }).max(40),
    decision: z.enum(DECISIONS, { message: "Chọn Duyệt, Yêu cầu sửa hoặc Từ chối." }),
    note: z
      .string()
      .trim()
      .max(REVIEW_NOTE_MAX, { message: `Lời nhắn tối đa ${REVIEW_NOTE_MAX} ký tự.` })
      .optional()
      .transform((note) => note || undefined),
  })
  .refine((r) => r.decision === "approve" || r.note, {
    message: "Ghi lời nhắn cho học sinh: em cần sửa gì, hoặc vì sao tranh không được đăng.",
    path: ["note"],
  });
export type Review = z.output<typeof reviewSchema>;

/** What the admin sees after deciding. */
export const DONE_MESSAGE: Record<Decision, string> = {
  approve: "Đã duyệt: tranh đã lên triển lãm.",
  request_changes: "Đã gửi lời nhắn: tranh chờ học sinh sửa.",
  reject: "Đã từ chối.",
};

/** After approving a work whose student's account is locked: it has no page to open yet. */
export const APPROVED_WHILE_LOCKED =
  "Đã duyệt, nhưng tài khoản của học sinh đang khoá: mở khoá thì tranh mới lên triển lãm.";
