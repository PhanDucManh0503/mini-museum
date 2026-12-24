"use client";

import { useActionState, type ReactNode } from "react";
import { changeAccount, type AccountState } from "@/lib/admin/accounts/actions";
import { LOCK_NOTE_MAX } from "@/lib/admin/accounts/form";
import { DISPLAY_NAME_MAX } from "@/lib/profile/fields";
import { useActionNotice } from "../action-notices";

type Props = {
  accountId: string;
  displayName: string;
  status: "pending" | "active" | "locked";
  role: "student" | "admin" | "super_admin";
  /** The name and bio waiting for review, as this page shows them; null when nothing waits. */
  waiting: { name: string | null; bio: string | null } | null;
  canSetRole: boolean;
  /** Asked for admin rights at the welcome step (P3.12): answered by the super admin, not confirmed as a student. */
  wantsAdmin: boolean;
};

const PRIMARY =
  "rounded-full bg-accent px-4 py-1.5 text-sm font-semibold text-white transition hover:bg-accent/90 disabled:opacity-60";
const SECONDARY =
  "rounded-full border border-ink/15 px-4 py-1.5 text-sm font-semibold transition hover:bg-wall-deep disabled:opacity-60";
const FIELD = "mt-1 w-full rounded-lg border border-ink/20 bg-white px-3 py-2 text-sm";

/**
 * The changes an admin can make to one account (P3.5). Each button is its own small form; anything that needs words
 * (a lock reason, a new name) or care (roles, deleting) opens first, so one stray click changes nothing. A change that
 * takes the account out of the tab shown (confirming one in "Chờ xác nhận", deleting) takes this card with it, so the
 * confirmation also goes to ActionNotices above the list (../action-notices.tsx).
 */
export function AccountControls({ accountId, displayName, status, role, waiting, canSetRole, wantsAdmin }: Props) {
  const notify = useActionNotice(accountId);
  const [state, action, pending] = useActionState<AccountState, FormData>(async (previous, form) => {
    const next = await changeAccount(previous, form);
    if (next.done) notify({ title: displayName, message: next.done.message });
    return next;
  }, {});

  return (
    <div className="mt-4">
      {state.done && (
        <p role="status" className="mb-3 rounded-lg bg-wall-deep px-3 py-2 text-sm">
          {state.done.message}
        </p>
      )}
      {state.error && (
        <p role="alert" className="mb-3 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {state.error}
        </p>
      )}

      {wantsAdmin && status === "pending" && (
        <div className="mb-3 rounded-lg bg-wall-deep px-3 py-2 text-sm">
          <p className="font-semibold">Người này xin quyền quản trị (giáo viên, cán bộ nhà trường).</p>
          {canSetRole ? (
            <>
              <p className="mt-1 text-ink-soft">
                Chỉ cấp khi chắc đây là giáo viên của trường: đối chiếu tên và email Google ở trên. Cấp quyền thì tài
                khoản được xác nhận luôn; không cấp thì thành tài khoản học sinh chờ xác nhận.
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Op op="make_admin" action={action} accountId={accountId}>
                  <button type="submit" disabled={pending} className={PRIMARY}>
                    Cấp quyền quản trị
                  </button>
                </Op>
                <Op op="make_student" action={action} accountId={accountId}>
                  <button type="submit" disabled={pending} className={SECONDARY}>
                    Không cấp
                  </button>
                </Op>
              </div>
            </>
          ) : (
            <p className="mt-1 text-ink-soft">Chỉ người giữ quyền cao nhất trả lời được yêu cầu này.</p>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-start gap-2">
        {status === "pending" && !wantsAdmin && (
          <Op op="confirm" action={action} accountId={accountId}>
            <button type="submit" disabled={pending} className={PRIMARY}>
              Xác nhận
            </button>
          </Op>
        )}
        {status === "locked" && (
          <Op op="unlock" action={action} accountId={accountId}>
            <button type="submit" disabled={pending} className={SECONDARY}>
              Mở khoá
            </button>
          </Op>
        )}
        {waiting && (
          <>
            <Op op="accept_profile" action={action} accountId={accountId}>
              <input type="hidden" name="seen" value={JSON.stringify(waiting)} />
              <button type="submit" disabled={pending} className={PRIMARY}>
                Duyệt tên, giới thiệu mới
              </button>
            </Op>
            <Op op="reject_profile" action={action} accountId={accountId}>
              <input type="hidden" name="seen" value={JSON.stringify(waiting)} />
              <button type="submit" disabled={pending} className={SECONDARY}>
                Bỏ, giữ bản cũ
              </button>
            </Op>
          </>
        )}
      </div>

      <div className="mt-3 space-y-2 text-sm">
        <More summary="Đổi tên hiển thị">
          <Op op="rename" action={action} accountId={accountId}>
            <label className="block">
              Tên hiển thị mới
              <input name="name" required maxLength={DISPLAY_NAME_MAX} defaultValue={displayName} className={FIELD} />
            </label>
            <button type="submit" disabled={pending} className={`${SECONDARY} mt-2`}>
              Lưu tên
            </button>
          </Op>
        </More>

        {status !== "locked" && (
          <More summary="Khoá tài khoản">
            <Op op="lock" action={action} accountId={accountId}>
              <p className="mb-2 text-ink-soft">
                Tranh của em ấy rời khỏi triển lãm và ảnh công khai bị xoá. Mở khoá thì ảnh được tạo lại từ ảnh gốc.
              </p>
              <label className="block">
                Lý do <span className="text-ink-soft">(em ấy sẽ thấy ở trang tài khoản)</span>
                <textarea name="note" required rows={2} maxLength={LOCK_NOTE_MAX} className={FIELD} />
              </label>
              <button type="submit" disabled={pending} className={`${SECONDARY} mt-2`}>
                Khoá
              </button>
            </Op>
          </More>
        )}

        {canSetRole && (role === "admin" || status === "active") && (
          <More summary={role === "admin" ? "Thu quyền admin" : "Cấp quyền admin"}>
            <Op op={role === "admin" ? "make_student" : "make_admin"} action={action} accountId={accountId}>
              <p className="text-ink-soft">
                {role === "admin"
                  ? "Tài khoản này sẽ thành tài khoản học sinh, không vào được khu quản trị nữa."
                  : "Admin duyệt tranh, xác nhận và khoá tài khoản học sinh. Chỉ cấp cho giáo viên."}
              </p>
              <button type="submit" disabled={pending} className={`${SECONDARY} mt-2`}>
                {role === "admin" ? "Thu quyền admin" : "Cấp quyền admin"}
              </button>
            </Op>
          </More>
        )}

        <More summary="Xoá tài khoản">
          <Op op="delete" action={action} accountId={accountId}>
            <p>
              Xoá hẳn tài khoản, mọi tranh em ấy đã gửi (cả tranh đang triển lãm) và mọi ảnh. Không lấy lại được. Mã QR
              của các tranh đó sẽ báo không tìm thấy.
            </p>
            <label className="mt-2 block">
              Gõ tên hiển thị <strong>{displayName}</strong> để xác nhận
              <input name="confirmName" required autoComplete="off" className={FIELD} />
            </label>
            <button
              type="submit"
              disabled={pending}
              className="mt-2 rounded-full bg-red-700 px-4 py-1.5 text-sm font-semibold text-white transition hover:bg-red-800 disabled:opacity-60"
            >
              Xoá vĩnh viễn
            </button>
          </Op>
        </More>
      </div>
    </div>
  );
}

/** A form for one operation on the account. */
function Op({
  op,
  action,
  accountId,
  children,
}: {
  op: string;
  action: (form: FormData) => void;
  accountId: string;
  children: ReactNode;
}) {
  return (
    <form action={action}>
      <input type="hidden" name="op" value={op} />
      <input type="hidden" name="accountId" value={accountId} />
      {children}
    </form>
  );
}

function More({ summary, children }: { summary: string; children: ReactNode }) {
  return (
    <details className="group rounded-lg border border-ink/10 bg-white/50 px-3 py-2">
      <summary className="cursor-pointer font-semibold text-ink-soft group-open:text-ink">{summary}</summary>
      <div className="mt-2">{children}</div>
    </details>
  );
}
