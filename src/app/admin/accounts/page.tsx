import type { Metadata } from "next";
import Link from "next/link";
import { ProfileAvatar } from "@/components/profile-avatar";
import { requireAdmin } from "@/lib/admin/access";
import {
  ACCOUNT_VIEWS,
  accountsInView,
  hasProfileChanges,
  loadAccounts,
  parseAccountView,
  viewCounts,
  type Account,
} from "@/lib/admin/accounts/read";
import { avatarOf } from "@/lib/profile/fields";
import { day } from "@/lib/admin/format";
import { ActionNotices } from "../action-notices";
import { AccountControls } from "./account-controls";
import { pageOf, parsePage, parsePageSize, sizeParam, type PageSize } from "@/lib/admin/paging";
import { Pager } from "../pager";

/** Accounts per page. */
const ACCOUNTS_PAGE_SIZE: PageSize = 20;

export const metadata: Metadata = { title: "Tài khoản · Quản trị", robots: { index: false } };

/** Reads the session and may redirect or answer 404 before anything renders, so the page blocks rather than streams. */
export const instant = false;

/**
 * P3.5: accounts. Teachers confirm a student once the school has the parents' consent form (D5), lock and unlock,
 * pick display names and approve name and bio changes (P2.3); the super_admin also makes and unmakes admins, and
 * answers teachers who asked for admin rights at the welcome step (P3.12).
 */
export default async function AccountsPage({
  searchParams,
}: {
  searchParams: Promise<{ xem?: string | string[]; trang?: string | string[]; so?: string | string[] }>;
}) {
  const me = await requireAdmin("/admin/accounts");
  const params = await searchParams;
  const view = parseAccountView(params.xem);
  const accounts = await loadAccounts();
  const counts = viewCounts(accounts);
  const size = parsePageSize(params.so, ACCOUNTS_PAGE_SIZE);
  const so = sizeParam(size, ACCOUNTS_PAGE_SIZE);
  const shown = pageOf(accountsInView(accounts, view), parsePage(params.trang), size);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-8 sm:py-10">
      <h1 className="font-display text-3xl font-bold">Tài khoản</h1>

      <p className="mt-6 text-sm text-ink-soft">
        Chỉ xác nhận khi nhà trường đã nhận giấy đồng ý của bố mẹ em đó: đối chiếu tên và email Google (chỉ admin
        thấy) với danh sách lớp. Tên hiển thị là tên mọi người thấy trên tranh.
      </p>

      <nav aria-label="Lọc tài khoản" className="mt-6 flex flex-wrap gap-2 text-sm">
        {ACCOUNT_VIEWS.map((v) => (
          <Link
            key={v.id}
            href={`/admin/accounts?xem=${v.id}${so ? `&so=${so}` : ""}`}
            aria-current={v.id === view ? "page" : undefined}
            className="rounded-full border border-ink/15 px-3 py-1 transition hover:bg-wall-deep aria-[current=page]:border-accent aria-[current=page]:font-semibold aria-[current=page]:text-accent"
          >
            {v.label} <span className="tabular-nums">({counts[v.id]})</span>
          </Link>
        ))}
      </nav>

      <div className="mt-6">
        <ActionNotices>
          {shown.total === 0 ? (
            <p className="text-ink-soft">Không có tài khoản nào ở đây.</p>
          ) : (
            <>
              <ul className="space-y-4">
                {shown.items.map((a) => (
                  <AccountCard key={a.id} account={a} isMe={a.id === me.id} />
                ))}
              </ul>
              <Pager
                base="/admin/accounts"
                query={{ xem: view }}
                {...shown}
                size={size}
                defaultSize={ACCOUNTS_PAGE_SIZE}
              />
            </>
          )}
        </ActionNotices>
      </div>
    </div>
  );
}

const STATUS = {
  pending: { label: "Chờ xác nhận", className: "bg-amber-100 text-amber-900" },
  active: { label: "Đang hoạt động", className: "bg-emerald-100 text-emerald-900" },
  locked: { label: "Đang khoá", className: "bg-red-100 text-red-900" },
} as const;

const ROLE = { student: null, admin: "Admin", super_admin: "Quyền cao nhất" } as const;

function AccountCard({ account: a, isMe }: { account: Account; isMe: boolean }) {
  const status = STATUS[a.status];
  return (
    <li className="rounded-2xl border border-ink/10 bg-white/70 p-4">
      <div className="flex flex-wrap items-start gap-3">
        <ProfileAvatar avatar={avatarOf(a)} size={48} />
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-lg font-semibold">
            {a.displayName}
            {isMe && <span className="ml-2 text-sm font-normal text-ink-soft">(bạn)</span>}
          </h2>
          <p className="mt-1 flex flex-wrap gap-1.5 text-xs">
            <span className={`rounded-full px-2 py-0.5 font-semibold ${status.className}`}>{status.label}</span>
            {ROLE[a.role] && <span className="rounded-full bg-ink px-2 py-0.5 font-semibold text-white">{ROLE[a.role]}</span>}
            {a.wantsAdmin && a.status === "pending" && (
              <span className="rounded-full bg-accent-soft px-2 py-0.5 font-semibold text-accent">Xin quyền quản trị</span>
            )}
          </p>
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-sm">
            <dt className="text-ink-soft">Google</dt>
            <dd className="break-all">{[a.googleName, a.email].filter(Boolean).join(" · ") || "Không rõ"}</dd>
            <dt className="text-ink-soft">Tham gia</dt>
            <dd>{day(a.createdAt)}</dd>
            <dt className="text-ink-soft">Tranh đã gửi</dt>
            <dd className="tabular-nums">
              {a.works}
              {a.status === "active" && (
                <>
                  {" · "}
                  <Link href={`/artists/${a.publicCode}`} className="underline underline-offset-2">
                    trang công khai
                  </Link>
                </>
              )}
            </dd>
            {a.status === "locked" && a.statusNote && (
              <>
                <dt className="text-ink-soft">Lý do khoá</dt>
                <dd>{a.statusNote}</dd>
              </>
            )}
            {a.bio && (
              <>
                <dt className="text-ink-soft">Giới thiệu</dt>
                <dd>{a.bio}</dd>
              </>
            )}
          </dl>
          {hasProfileChanges(a) && (
            <div className="mt-3 rounded-lg bg-wall-deep px-3 py-2 text-sm">
              <p className="font-semibold">Em ấy muốn đổi:</p>
              {a.pendingDisplayName !== null && <p>Tên hiển thị: {a.pendingDisplayName}</p>}
              {a.pendingBio !== null && <p>Giới thiệu: {a.pendingBio === "" ? "(xoá phần giới thiệu)" : a.pendingBio}</p>}
            </div>
          )}

          {a.canManage ? (
            <AccountControls
              accountId={a.id}
              displayName={a.displayName}
              status={a.status}
              role={a.role}
              waiting={hasProfileChanges(a) ? { name: a.pendingDisplayName, bio: a.pendingBio } : null}
              canSetRole={a.canSetRole}
              wantsAdmin={a.wantsAdmin}
            />
          ) : (
            !isMe && (
              <p className="mt-3 text-sm text-ink-soft">Tài khoản admin: chỉ người giữ quyền cao nhất đổi được.</p>
            )
          )}
        </div>
      </div>
    </li>
  );
}
