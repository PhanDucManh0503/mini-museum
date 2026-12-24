import { z } from "zod";
import { submissionSchema } from "@/lib/artworks/submission";
import { REVIEW_NOTE_MAX } from "@/lib/admin/review/form";

/**
 * What an admin can do to a posted work on /admin/artworks (P3.4). The database checks again who may and from which
 * status (admin_set_artwork_status(), admin_edit_artwork() in supabase/schema.sql); this checks the form.
 */
const note = z
  .string()
  .trim()
  .max(REVIEW_NOTE_MAX, { message: `Lý do tối đa ${REVIEW_NOTE_MAX} ký tự.` })
  .optional()
  .transform((s) => s || undefined);

/** The same checks as the posting form, so a correction cannot put in what a student could not. */
const details = submissionSchema.pick({ title: true, theme: true, medium: true, fandom: true, description: true });

export const workOpSchema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("hide"), artworkId: z.uuid(), note }),
  z.object({ op: z.literal("show"), artworkId: z.uuid() }),
  z.object({
    op: z.literal("remove"),
    artworkId: z.uuid(),
    note,
    // Removing is final: the admin ticks a box saying so.
    sure: z.literal("on", { message: "Đánh dấu ô xác nhận: gỡ rồi thì không hiện lại được." }),
  }),
  z.object({ op: z.literal("edit"), artworkId: z.uuid() }).extend(details.shape),
]);
export type WorkOp = z.output<typeof workOpSchema>;
export type WorkOpName = WorkOp["op"];

const FIELDS = ["op", "artworkId", "note", "sure", "title", "theme", "medium", "fandom", "description"];

/** Reads the form of one action: the first problem, in words for the admin, or the operation. */
export function readWorkOp(form: FormData): { op: WorkOp } | { error: string } {
  const fields: Record<string, unknown> = {};
  for (const key of FIELDS) {
    const value = form.get(key);
    if (typeof value === "string") fields[key] = value;
  }
  const parsed = workOpSchema.safeParse(fields);
  if (parsed.success) return { op: parsed.data };
  const issue = parsed.error.issues[0];
  // A bad op or id only comes from a stale or edited page; anything else is the admin's typing.
  if (issue.path[0] === "op" || issue.path[0] === "artworkId") return { error: "Tải lại trang rồi thử lại." };
  return { error: issue.message };
}

/** Numbers follow the hanging order (repository.getExhibitionOrder), so a work leaving or coming back moves the rest. */
export const NUMBERS_MOVED = "Số của các tranh phía sau có thể đổi: in lại nhãn của chúng.";

export const WORK_DONE: Record<WorkOpName, string> = {
  hide: "Đã ẩn: link và mã QR của tranh hiện thông báo tranh không còn trưng bày. " + NUMBERS_MOVED,
  show: "Đã hiện lại trong triển lãm. " + NUMBERS_MOVED,
  remove: "Đã gỡ hẳn và xoá mọi file của tranh. " + NUMBERS_MOVED,
  edit: "Đã lưu thông tin mới.",
};

/** After showing a work again whose student's account is locked. */
export const SHOWN_WHILE_LOCKED =
  "Đã hiện lại, nhưng tài khoản của học sinh đang khoá: mở khoá thì tranh mới lên triển lãm.";

/** After removing, when some files could not be deleted at once. */
export const REMOVED_FILES_LEFT =
  "Đã gỡ hẳn. Vài file của tranh chưa xoá được, trang web sẽ tự xoá tiếp trong đêm nay. " + NUMBERS_MOVED;

export const WORK_STALE: Record<WorkOpName, string> = {
  hide: "Chỉ tranh đang triển lãm mới ẩn được.",
  show: "Chỉ tranh đang ẩn mới hiện lại được.",
  remove: "Tranh này đã gỡ rồi, hoặc chưa được duyệt.",
  edit: "Tranh đã gỡ thì không sửa được.",
};
