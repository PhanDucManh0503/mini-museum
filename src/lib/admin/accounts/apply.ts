import type { SupabaseClient } from "@supabase/supabase-js";
import { forgetResizedPictures } from "@/lib/artworks/image-cache";
import { PUBLIC_BUCKET } from "@/lib/artworks/published";
import { listFiles } from "@/lib/supabase/storage";
import type { AccountOp } from "./form";
import { restorePictures, withdrawPictures } from "./pictures";

/**
 * Carries out an admin's change to an account (P3.5). `asAdmin` acts as the signed-in admin: every change is one call
 * to a function in supabase/schema.sql that checks again who may do it and writes audit_log.
 *
 * Locking also deletes the public pictures of the works on show, and unlocking makes them again (./pictures.ts).
 *
 * Deleting also needs `secret` (the secret key, src/lib/supabase/admin.ts): only it can remove a Google sign-in and
 * every file of the account. The admin's own client first checks they may (admin_account_for_deletion()) and locks the
 * account, so its works leave the site and nothing new is sent; then the files go (originals and public pictures), then
 * the sign-in, which takes the profile and the works with it (`on delete cascade`), then any file that arrived
 * meanwhile. Stopped half-way, the account stays locked and deleting it again goes on from there. As the rules page
 * promises, nothing of the student is kept.
 */
export type ManageResult =
  /** `picturesLeft`: the account is locked (or deleted), but some of its pictures could not be deleted. */
  | { ok: true; picturesLeft?: true }
  /** Deleting stopped half-way: the account is locked and some of its files may be gone. */
  | { ok: false; reason: "half_deleted"; step: string; error?: string }
  | { ok: false; reason: "stale" }
  | { ok: false; reason: "changed" }
  | { ok: false; reason: "not_allowed" }
  | { ok: false; reason: "wrong_name" }
  | { ok: false; reason: "no_secret_key" }
  | { ok: false; reason: "failed"; step: string; error?: string };

type Client = Pick<SupabaseClient, "rpc" | "from" | "storage">;
type SecretClient = Pick<SupabaseClient, "storage" | "auth" | "from">;

const RPC: Record<Exclude<AccountOp["op"], "delete">, (op: AccountOp) => [string, Record<string, unknown>]> = {
  // `expected`: confirming is for an account that waits, unlocking for a locked one, which gets back the status it
  // had before (so unlocking never confirms). A page showing anything else is stale.
  confirm: (op) => [
    "admin_set_account_status",
    { account_id: op.accountId, new_status: "active", expected: "pending" },
  ],
  unlock: (op) => [
    "admin_set_account_status",
    { account_id: op.accountId, new_status: "active", expected: "locked" },
  ],
  lock: (op) => [
    "admin_set_account_status",
    { account_id: op.accountId, new_status: "locked", note: op.op === "lock" ? op.note : null },
  ],
  rename: (op) => ["admin_rename_account", { account_id: op.accountId, new_name: op.op === "rename" ? op.name : "" }],
  // `seen`: the name and bio the admin's page showed; a request changed since is not decided.
  accept_profile: (op) => ["admin_review_profile", { account_id: op.accountId, accept: true, seen: seenOf(op) }],
  reject_profile: (op) => ["admin_review_profile", { account_id: op.accountId, accept: false, seen: seenOf(op) }],
  make_admin: (op) => ["set_role", { account_id: op.accountId, new_role: "admin" }],
  make_student: (op) => ["set_role", { account_id: op.accountId, new_role: "student" }],
};

function seenOf(op: AccountOp): { name: string | null; bio: string | null } | null {
  return op.op === "accept_profile" || op.op === "reject_profile" ? op.seen : null;
}

export async function manageAccount(
  asAdmin: Client,
  secret: SecretClient | null,
  op: AccountOp,
  adminId: string,
): Promise<ManageResult> {
  if (op.op === "delete") return deleteAccount(asAdmin, secret, op, adminId);
  if (op.op === "unlock") return unlockAccount(asAdmin, op);
  const done = await call(asAdmin, op);
  if (!done.ok || op.op !== "lock") return done;
  // Locked first, so the works are off the site whatever happens to the files.
  const withdrawn = await withdrawPictures(asAdmin, op.accountId);
  if (withdrawn.ok) return done;
  console.error(`[accounts] lock: ${withdrawn.step} failed`, withdrawn.error?.message ?? "");
  return { ok: true, picturesLeft: true };
}

async function call(asAdmin: Client, op: Exclude<AccountOp, { op: "delete" }>): Promise<ManageResult> {
  const [fn, args] = RPC[op.op](op);
  const { error } = await asAdmin.rpc(fn, args);
  return error ? refusal(fn, error) : { ok: true };
}

/**
 * The pictures first, then the account: its works never come back to the site with broken pictures. If anything
 * fails it stays locked, without public pictures, and the admin can press again.
 */
async function unlockAccount(asAdmin: Client, op: Extract<AccountOp, { op: "unlock" }>): Promise<ManageResult> {
  const { data: may, error: mayError } = await asAdmin.rpc("can_manage_account", { target: op.accountId });
  if (mayError) return refusal("can_manage_account", mayError);
  if (may !== true) return { ok: false, reason: "not_allowed" };
  const before = await statusOf(asAdmin, op.accountId);
  if ("error" in before) return failed("read account", before.error);
  if (before.status !== "locked") return { ok: false, reason: "stale" };

  const restored = await restorePictures(asAdmin, op.accountId);
  const result = restored.ok ? await call(asAdmin, op) : failed(restored.step, restored.error);
  if (result.ok) return result;
  // Still locked (not unlocked meanwhile by someone else, whose pictures these are too): no public pictures.
  const after = await statusOf(asAdmin, op.accountId);
  if ("status" in after && after.status === "locked") {
    const withdrawn = await withdrawPictures(asAdmin, op.accountId);
    if (!withdrawn.ok) console.error(`[accounts] unlock: ${withdrawn.step} failed`, withdrawn.error?.message ?? "");
  }
  return result;
}

async function statusOf(
  asAdmin: Client,
  accountId: string,
): Promise<{ status: string | null } | { error: { message: string; code?: string } }> {
  const { data, error } = await asAdmin
    .from("profiles")
    .select("status")
    .eq("id", accountId)
    .maybeSingle<{ status: string }>();
  return error ? { error } : { status: data?.status ?? null };
}

async function deleteAccount(
  asAdmin: Client,
  secret: SecretClient | null,
  op: Extract<AccountOp, { op: "delete" }>,
  adminId: string,
): Promise<ManageResult> {
  const { data, error } = await asAdmin
    .rpc("admin_account_for_deletion", { account_id: op.accountId })
    .maybeSingle<{ public_code: string; display_name: string; codes: string[] }>();
  if (error) return refusal("admin_account_for_deletion", error);
  if (!data) return { ok: false, reason: "stale" };
  if (op.confirmName.normalize("NFC") !== data.display_name.normalize("NFC")) return { ok: false, reason: "wrong_name" };
  if (!secret) return { ok: false, reason: "no_secret_key" };

  const { error: lockError } = await asAdmin.rpc("admin_set_account_status", {
    account_id: op.accountId,
    new_status: "locked",
    note: "Tài khoản đang được xoá.",
  });
  // P0002: locked already.
  if (lockError && lockError.code !== "P0002") return refusal("lock before deleting", lockError);

  const folders = [
    ...data.codes.map((code) => ({ bucket: PUBLIC_BUCKET, prefix: code })),
    { bucket: "originals", prefix: op.accountId },
  ];
  const problem = await emptyFolders(secret, folders);
  if (problem) return halfDeleted(problem.step, problem.error);
  const { error: deleteError } = await secret.auth.admin.deleteUser(op.accountId);
  if (deleteError) return halfDeleted("delete sign-in", deleteError);
  // An upload under way while the files were being deleted: no row points at it any more, so it goes now or never.
  const late = await emptyFolders(secret, folders);
  if (late) console.error(`[accounts] delete: ${late.step} after the sign-in failed`, late.error.message);
  // The account is gone, so the line names it by its public code only, which never identified the child.
  const { error: logError } = await secret
    .from("audit_log")
    .insert({ actor_id: adminId, action: "delete_account", note: `hồ sơ ${data.public_code}` });
  if (logError) console.error("[accounts] audit line for a deletion failed", logError.message);
  return late ? { ok: true, picturesLeft: true } : { ok: true };
}

type FolderProblem = { step: string; error: { message: string; code?: string } };

/** Deletes every file in the folders; the first problem, or null when they are all empty. */
async function emptyFolders(
  secret: SecretClient,
  folders: { bucket: string; prefix: string }[],
): Promise<FolderProblem | null> {
  for (const { bucket, prefix } of folders) {
    const listed = await listFiles(secret, bucket, prefix);
    if ("error" in listed) return { step: `list ${bucket}`, error: listed.error };
    if (listed.files.length === 0) continue;
    const { error } = await secret.storage.from(bucket).remove(listed.files);
    if (error) return { step: `remove ${bucket}`, error };
    if (bucket === PUBLIC_BUCKET) await forgetResizedPictures(listed.files);
  }
  return null;
}

function halfDeleted(step: string, error: { message: string; code?: string }): ManageResult {
  return { ok: false, reason: "half_deleted", step, error: `${error.code ?? ""} ${error.message}`.trim() };
}

function refusal(fn: string, error: { code?: string; message: string }): ManageResult {
  if (error.code === "42501") return { ok: false, reason: "not_allowed" };
  if (error.code === "P0002") return { ok: false, reason: "stale" };
  if (error.code === "P0004") return { ok: false, reason: "changed" };
  return failed(fn, error);
}

function failed(step: string, error?: { message: string; code?: string } | null): ManageResult {
  return { ok: false, reason: "failed", step, error: error ? `${error.code ?? ""} ${error.message}`.trim() : undefined };
}
