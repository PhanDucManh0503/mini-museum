import { readAll } from "@/lib/supabase/read-all";
import { serverSupabase } from "@/lib/supabase/server";

/** One row of admin_list_accounts() (supabase/schema.sql), for /admin/accounts (P3.5). */
export type Account = {
  id: string;
  publicCode: string;
  displayName: string;
  role: "student" | "admin" | "super_admin";
  status: "pending" | "active" | "locked";
  statusNote: string | null;
  avatar: string | null;
  bio: string | null;
  pendingDisplayName: string | null;
  pendingBio: string | null;
  createdAt: string;
  /** The Google sign-in's email and name: only admins see them, to match against the class list (D5). */
  email: string | null;
  googleName: string | null;
  /** Drawings sent (not counting abandoned drafts). */
  works: number;
  /** Whether the signed-in admin may change this account, and its role. */
  canManage: boolean;
  canSetRole: boolean;
  /** A new account that chose "Giáo viên, cán bộ nhà trường" at the welcome step and waits for admin rights (P3.12). */
  wantsAdmin: boolean;
};

/** Every status an account can have, as the dashboards name it. */
export const ACCOUNT_STATUSES = [
  { id: "active", label: "Đang hoạt động" },
  { id: "pending", label: "Chờ xác nhận" },
  { id: "locked", label: "Đang khoá" },
] as const satisfies readonly { id: Account["status"]; label: string }[];

export const ACCOUNT_VIEWS = [
  { id: "cho-xac-nhan", label: "Chờ xác nhận" },
  { id: "xin-quyen", label: "Xin quyền quản trị" },
  { id: "cho-duyet-ho-so", label: "Đổi tên, giới thiệu" },
  { id: "dang-khoa", label: "Đang khoá" },
  { id: "admin", label: "Admin" },
  { id: "tat-ca", label: "Tất cả" },
] as const;
export type AccountView = (typeof ACCOUNT_VIEWS)[number]["id"];

export function parseAccountView(value: unknown): AccountView {
  return ACCOUNT_VIEWS.find((v) => v.id === value)?.id ?? "cho-xac-nhan";
}

export function hasProfileChanges(a: Pick<Account, "pendingDisplayName" | "pendingBio">): boolean {
  return a.pendingDisplayName !== null || a.pendingBio !== null;
}

/** The accounts of one tab: waiting ones oldest first (first come, first confirmed), the others newest first. */
export function accountsInView(accounts: Account[], view: AccountView): Account[] {
  const oldestFirst = (list: Account[]) => [...list].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  switch (view) {
    case "cho-xac-nhan":
      return oldestFirst(accounts.filter((a) => a.status === "pending" && !a.wantsAdmin));
    case "xin-quyen":
      return oldestFirst(accounts.filter((a) => a.status === "pending" && a.wantsAdmin));
    case "cho-duyet-ho-so":
      return oldestFirst(accounts.filter(hasProfileChanges));
    case "dang-khoa":
      return accounts.filter((a) => a.status === "locked");
    case "admin":
      return accounts.filter((a) => a.role !== "student");
    case "tat-ca":
      return accounts;
  }
}

/** How many accounts each tab has, for its label. */
export function viewCounts(accounts: Account[]): Record<AccountView, number> {
  return Object.fromEntries(ACCOUNT_VIEWS.map((v) => [v.id, accountsInView(accounts, v.id).length])) as Record<
    AccountView,
    number
  >;
}

type Row = {
  id: string;
  public_code: string;
  display_name: string;
  role: Account["role"];
  status: Account["status"];
  status_note: string | null;
  avatar: string | null;
  bio: string | null;
  pending_display_name: string | null;
  pending_bio: string | null;
  created_at: string;
  email: string | null;
  google_name: string | null;
  works: number;
  can_manage: boolean;
  can_set_role: boolean;
  wants_admin: boolean | null;
};

/** Every account, newest first, read as the signed-in admin (the database refuses anyone else). Call after requireAdmin(). */
export async function loadAccounts(): Promise<Account[]> {
  const supabase = await serverSupabase();
  if (!supabase) return [];
  const { data, error } = await readAll<Row>((from, to) =>
    supabase.rpc("admin_list_accounts").order("created_at", { ascending: false }).order("id").range(from, to),
  );
  if (error) throw new Error(`Could not list accounts: ${error.message}`);
  return data.map((r) => ({
    id: r.id,
    publicCode: r.public_code,
    displayName: r.display_name,
    role: r.role,
    status: r.status,
    statusNote: r.status_note,
    avatar: r.avatar,
    bio: r.bio,
    pendingDisplayName: r.pending_display_name,
    pendingBio: r.pending_bio,
    createdAt: r.created_at,
    email: r.email,
    googleName: r.google_name,
    works: r.works,
    canManage: r.can_manage,
    canSetRole: r.can_set_role,
    wantsAdmin: r.wants_admin === true,
  }));
}
