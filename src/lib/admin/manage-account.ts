import type { SupabaseClient } from "@supabase/supabase-js";
import { PUBLIC_BUCKET } from "@/lib/artworks/published";
import type { AccountOp } from "./account-ops";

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
  | { ok: false; reason: "not_allowed" }
  | { ok: false; reason: "wrong_name" }
  | { ok: false; reason: "no_secret_key" }
  | { ok: false; reason: "failed"; step: string; error?: string };

type Client = Pick<SupabaseClient, "rpc">;
type SecretClient = Pick<SupabaseClient, "storage" | "auth" | "from">;

const RPC: Record<Exclude<AccountOp["op"], "delete">, (op: AccountOp) => [string, Record<string, unknown>]> = {
  confirm: (op) => ["admin_set_account_status", { account_id: op.accountId, new_status: "active" }],
  unlock: (op) => ["admin_set_account_status", { account_id: op.accountId, new_status: "active" }],
  lock: (op) => [
    "admin_set_account_status",
    { account_id: op.accountId, new_status: "locked", note: op.op === "lock" ? op.note : null },
  ],
  rename: (op) => ["admin_rename_account", { account_id: op.accountId, new_name: op.op === "rename" ? op.name : "" }],
  accept_profile: (op) => ["admin_review_profile", { account_id: op.accountId, accept: true }],
  reject_profile: (op) => ["admin_review_profile", { account_id: op.accountId, accept: false }],
  make_admin: (op) => ["set_role", { account_id: op.accountId, new_role: "admin" }],
  make_student: (op) => ["set_role", { account_id: op.accountId, new_role: "student" }],
};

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

/** Every file under a folder of a bucket, however deep (storage lists one level at a time). */
export async function listFiles(
  client: Pick<SupabaseClient, "storage">,
  bucket: string,
  prefix: string,
): Promise<{ files: string[] } | { error: { message: string } }> {
  const files: string[] = [];
  const folders = [prefix];
  while (folders.length > 0) {
    const folder = folders.pop()!;
    const { data, error } = await client.storage.from(bucket).list(folder, { limit: 1000 });
    if (error) return { error };
    for (const entry of data ?? []) {
      // Folders have no id; files do.
      if (entry.id === null) folders.push(`${folder}/${entry.name}`);
      else files.push(`${folder}/${entry.name}`);
    }
  }
  return { files };
}

function refusal(fn: string, error: { code?: string; message: string }): ManageResult {
  if (error.code === "42501") return { ok: false, reason: "not_allowed" };
  if (error.code === "P0002") return { ok: false, reason: "stale" };
  return failed(fn, error);
}

function failed(step: string, error?: { message: string; code?: string } | null): ManageResult {
  return { ok: false, reason: "failed", step, error: error ? `${error.code ?? ""} ${error.message}`.trim() : undefined };
}
