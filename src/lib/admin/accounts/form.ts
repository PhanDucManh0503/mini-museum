import { z } from "zod";
import { displayNameSchema } from "@/lib/profile/fields";

/** Matches profiles.status_note in supabase/schema.sql: the reason a student sees on /account. */
export const LOCK_NOTE_MAX = 200;

/**
 * What an admin can do to an account on /admin/accounts (P3.5). The database checks again who may do what
 * (can_manage_account(), set_role() in supabase/schema.sql); this checks the form.
 */
/**
 * The name and bio waiting for review as the admin's page showed them (null: not asked for; bio "": remove it), sent
 * back as JSON with the decision: admin_review_profile() decides nothing when the student has asked for others since.
 */
const seenProfileSchema = z
  .string()
  .transform((text, ctx) => {
    try {
      return JSON.parse(text) as unknown;
    } catch {
      ctx.addIssue({ code: "custom", message: "Tải lại trang rồi thử lại." });
      return z.NEVER;
    }
  })
  .pipe(z.object({ name: z.string().nullable(), bio: z.string().nullable() }));

export const accountOpSchema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("confirm"), accountId: z.uuid() }),
  z.object({
    op: z.literal("lock"),
    accountId: z.uuid(),
    note: z
      .string()
      .trim()
      .min(1, { message: "Ghi lý do khoá: học sinh sẽ thấy lý do này." })
      .max(LOCK_NOTE_MAX, { message: `Lý do tối đa ${LOCK_NOTE_MAX} ký tự.` }),
  }),
  z.object({ op: z.literal("unlock"), accountId: z.uuid() }),
  z.object({ op: z.literal("rename"), accountId: z.uuid(), name: displayNameSchema }),
  z.object({ op: z.literal("accept_profile"), accountId: z.uuid(), seen: seenProfileSchema }),
  z.object({ op: z.literal("reject_profile"), accountId: z.uuid(), seen: seenProfileSchema }),
  z.object({ op: z.literal("make_admin"), accountId: z.uuid() }),
  z.object({ op: z.literal("make_student"), accountId: z.uuid() }),
  // The second step of deleting: the admin types the account's display name.
  z.object({ op: z.literal("delete"), accountId: z.uuid(), confirmName: z.string().trim() }),
]);
export type AccountOp = z.output<typeof accountOpSchema>;
export type AccountOpName = AccountOp["op"];

/** Reads the form of one action. The first problem, in words for the admin, or the operation. */
export function readAccountOp(form: FormData): { op: AccountOp } | { error: string } {
  const fields: Record<string, unknown> = {};
  for (const key of ["op", "accountId", "note", "name", "confirmName", "seen"]) {
    const value = form.get(key);
    if (typeof value === "string") fields[key] = value;
  }
  const parsed = accountOpSchema.safeParse(fields);
  if (parsed.success) return { op: parsed.data };
  const issue = parsed.error.issues[0];
  // A bad op or id only comes from a stale or edited page; anything else is the admin's typing.
  if (["op", "accountId", "seen"].includes(String(issue.path[0]))) return { error: "Tải lại trang rồi thử lại." };
  return { error: issue.message };
}

export const OP_DONE: Record<AccountOpName, string> = {
  confirm: "Đã xác nhận: em ấy đăng được tranh từ bây giờ.",
  lock: "Đã khoá tài khoản.",
  unlock: "Đã mở khoá.",
  rename: "Đã đổi tên hiển thị.",
  accept_profile: "Đã duyệt tên và giới thiệu mới.",
  reject_profile: "Đã bỏ tên và giới thiệu mới, giữ bản cũ.",
  make_admin: "Đã cấp quyền admin.",
  make_student: "Đã thu quyền admin, hoặc không cấp quyền theo yêu cầu.",
  delete: "Đã xoá tài khoản, tranh và ảnh của em ấy.",
};

/** After locking, when some public pictures could not be deleted. */
export const LOCKED_PICTURES_LEFT =
  "Đã khoá tài khoản, nhưng vài ảnh công khai chưa xoá được. Mở khoá rồi khoá lại để thử lần nữa.";

/** After deleting, when a file that arrived at the last moment could not be deleted. */
export const DELETED_FILES_LEFT =
  "Đã xoá tài khoản và tranh, nhưng có thể còn sót file trong kho ảnh. Báo người giữ Supabase xem log để xoá nốt.";
export const HALF_DELETED =
  "Chưa xoá xong: tài khoản đã bị khoá và tranh đã rời triển lãm, nhưng ảnh hoặc tài khoản chưa xoá hết. Bấm xoá lại sau ít phút.";

/** Why the database said no to an operation that the page offered (P0002: nothing to do any more). */
export const OP_STALE: Record<AccountOpName, string> = {
  confirm: "Tài khoản này đã được xác nhận rồi.",
  lock: "Tài khoản này đang bị khoá rồi.",
  unlock: "Tài khoản này không bị khoá.",
  rename: "Không đổi được tên.",
  accept_profile: "Không còn thay đổi nào đang chờ duyệt.",
  reject_profile: "Không còn thay đổi nào đang chờ duyệt.",
  make_admin: "Chỉ tài khoản đã xác nhận, hoặc đã xin quyền quản trị, mới cấp quyền admin được.",
  make_student: "Tài khoản này không phải admin và không xin quyền quản trị.",
  delete: "Không tìm thấy tài khoản này.",
};

/** Changes that show on public pages (names, works, profiles), so the exhibition is refreshed after them. */
export const CHANGES_PUBLIC_PAGES: ReadonlySet<AccountOpName> = new Set([
  "confirm",
  "lock",
  "unlock",
  "rename",
  "accept_profile",
  "delete",
]);
