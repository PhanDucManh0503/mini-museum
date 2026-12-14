import { z } from "zod";
import { REVIEW_NOTE_MAX } from "@/lib/admin/review/form";

export const EDIT_DECISIONS = ["accept", "refuse"] as const;
export type EditDecision = (typeof EDIT_DECISIONS)[number];

/**
 * An admin's decision on a student's edit of a work on show (P2.11), named by the work and the edit's submitted_at:
 * an edit the student replaced meanwhile is not decided by mistake. Refusing tells the student why, so it needs a
 * note. review_artwork_edit() in the database checks the same again.
 */
export const editReviewSchema = z
  .object({
    artworkId: z.uuid({ message: "Không rõ là tranh nào, tải lại trang rồi thử lại." }),
    submittedAt: z.iso.datetime({ offset: true, message: "Không rõ là bản sửa nào, tải lại trang rồi thử lại." }),
    decision: z.enum(EDIT_DECISIONS, { message: "Chọn Duyệt bản sửa hoặc Không nhận." }),
    note: z
      .string()
      .trim()
      .max(REVIEW_NOTE_MAX, { message: `Lời nhắn tối đa ${REVIEW_NOTE_MAX} ký tự.` })
      .optional()
      .transform((note) => note || undefined),
  })
  .refine((r) => r.decision === "accept" || r.note, {
    message: "Ghi lời nhắn cho học sinh: vì sao chưa nhận bản sửa.",
    path: ["note"],
  });
export type EditReview = z.output<typeof editReviewSchema>;

/** What the admin sees after deciding. */
export const EDIT_DONE: Record<EditDecision, string> = {
  accept: "Đã duyệt bản sửa: triển lãm hiện bản mới.",
  refuse: "Đã không nhận bản sửa: triển lãm giữ bản cũ.",
};
