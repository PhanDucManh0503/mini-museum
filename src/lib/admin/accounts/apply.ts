import type { SupabaseClient } from "@supabase/supabase-js";
import { PUBLIC_BUCKET } from "@/lib/artworks/published";
import { listFiles } from "@/lib/supabase/storage";
import type { AccountOp } from "./form";

/**
 * Carries out an admin's change to an account (P3.5). `asAdmin` acts as the signed-in admin: every change is one call
 * to a function in supabase/schema.sql that checks again who may do it and writes audit_log.
 *
 * Deleting also needs `secret` (the secret key, src/lib/supabase/admin.ts): only it can remove a Google sign-in and
 * every file of the account. The admin's own client first checks they may (admin_account_for_deletion()); then the
 * files go (originals and public pictures), then the sign-in, which takes the profile and the works with it
 * (`on delete cascade`). As the rules page promises, nothing of the student is kept.
 */
export type ManageResult =
  | { ok: true }
  | { ok: false; reason: "stale" }
  | { ok: false; reason: "changed" }
  | { ok: false; reason: "not_allowed" }
  | { ok: false; reason: "wrong_name" }
  | { ok: false; reason: "no_secret_key" }
  | { ok: false; reason: "failed"; step: string; error?: string };

type Client = Pick<SupabaseClient, "rpc">;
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
  const [fn, args] = RPC[op.op](op);
  const { error } = await asAdmin.rpc(fn, args);
  return error ? refusal(fn, error) : { ok: true };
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

  const folders = [
    ...data.codes.map((code) => ({ bucket: PUBLIC_BUCKET, prefix: code })),
    { bucket: "originals", prefix: op.accountId },
  ];
  for (const { bucket, prefix } of folders) {
    const listed = await listFiles(secret, bucket, prefix);
    if ("error" in listed) return failed(`list ${bucket}`, listed.error);
    if (listed.files.length === 0) continue;
    const { error: removeError } = await secret.storage.from(bucket).remove(listed.files);
    if (removeError) return failed(`remove ${bucket}`, removeError);
  }

  const { error: deleteError } = await secret.auth.admin.deleteUser(op.accountId);
  if (deleteError) return failed("delete sign-in", deleteError);
  // The account is gone, so the line names it by its public code only, which never identified the child.
  const { error: logError } = await secret
    .from("audit_log")
    .insert({ actor_id: adminId, action: "delete_account", note: `hồ sơ ${data.public_code}` });
  if (logError) console.error("[accounts] audit line for a deletion failed", logError.message);
  return { ok: true };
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
