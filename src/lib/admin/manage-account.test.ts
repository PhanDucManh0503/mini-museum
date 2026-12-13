import { describe, expect, it, vi } from "vitest";
import { listFiles, manageAccount } from "./manage-account";

const accountId = "10000000-0000-4000-8000-00000000000b";
const adminId = "10000000-0000-4000-8000-00000000000a";

/** The admin's own client: answers every function call with `answer`. */
function asAdmin(answer: { data?: unknown; error?: { code: string; message: string } | null } = {}) {
  const result = { data: answer.data ?? null, error: answer.error ?? null };
  const rpc = vi.fn(() => Object.assign(Promise.resolve(result), { maybeSingle: async () => result }));
  return { client: { rpc } as unknown as Parameters<typeof manageAccount>[0], rpc };
}

/** The secret-key client: a storage tree (bucket → folder → entries) and the sign-in to delete. */
function secretKey(tree: Record<string, Record<string, { name: string; id: string | null }[]>>) {
  const removed: string[] = [];
  const deleteUser = vi.fn(async () => ({ data: {}, error: null }));
  const insert = vi.fn(async () => ({ error: null }));
  const client = {
    storage: {
      from: (bucket: string) => ({
        list: async (folder: string) => ({ data: tree[bucket]?.[folder] ?? [], error: null }),
        remove: async (paths: string[]) => {
          removed.push(...paths.map((p) => `${bucket}/${p}`));
          return { data: [], error: null };
        },
      }),
    },
    auth: { admin: { deleteUser } },
    from: () => ({ insert }),
  } as unknown as NonNullable<Parameters<typeof manageAccount>[1]>;
  return { client, removed, deleteUser, insert };
}

describe("manageAccount", () => {
  it.each([
    [{ op: "confirm" as const, accountId }, "admin_set_account_status", { account_id: accountId, new_status: "active" }],
    [
      { op: "lock" as const, accountId, note: "Lý do" },
      "admin_set_account_status",
      { account_id: accountId, new_status: "locked", note: "Lý do" },
    ],
    [{ op: "rename" as const, accountId, name: "Minh Anh" }, "admin_rename_account", { account_id: accountId, new_name: "Minh Anh" }],
    [{ op: "reject_profile" as const, accountId }, "admin_review_profile", { account_id: accountId, accept: false }],
    [{ op: "make_admin" as const, accountId }, "set_role", { account_id: accountId, new_role: "admin" }],
  ])("calls the checked database function for %o", async (op, fn, args) => {
    const { client, rpc } = asAdmin();
    expect(await manageAccount(client, null, op, adminId)).toEqual({ ok: true });
    expect(rpc).toHaveBeenCalledWith(fn, args);
  });

  it.each([
    ["42501", "not_allowed"],
    ["P0002", "stale"],
  ])("reads the database's refusal %s", async (code, reason) => {
    const { client } = asAdmin({ error: { code, message: "no" } });
    expect(await manageAccount(client, null, { op: "unlock", accountId }, adminId)).toEqual({ ok: false, reason });
  });
});

describe("deleting an account", () => {
  const info = { public_code: "k3j9x2", display_name: "Minh Anh", codes: ["abc123"] };
  const tree = {
    artworks: { abc123: [{ name: "v1", id: null }], "abc123/v1": [{ name: "display.webp", id: "1" }, { name: "share.jpg", id: "2" }] },
    originals: { [accountId]: [{ name: "w1", id: null }], [`${accountId}/w1`]: [{ name: "original.jpg", id: "3" }] },
  };

  it("removes the files, then the sign-in (which takes the profile and works), and logs it by public code", async () => {
    const { client } = asAdmin({ data: info });
    const secret = secretKey(tree);
    const result = await manageAccount(client, secret.client, { op: "delete", accountId, confirmName: "Minh Anh" }, adminId);
    expect(result).toEqual({ ok: true });
    expect(secret.removed).toEqual([
      "artworks/abc123/v1/display.webp",
      "artworks/abc123/v1/share.jpg",
      `originals/${accountId}/w1/original.jpg`,
    ]);
    expect(secret.deleteUser).toHaveBeenCalledWith(accountId);
    expect(secret.insert).toHaveBeenCalledWith({ actor_id: adminId, action: "delete_account", note: "hồ sơ k3j9x2" });
  });

  it("deletes nothing unless the admin typed the account's name, and may", async () => {
    const secret = secretKey(tree);
    const wrong = await manageAccount(
      asAdmin({ data: info }).client,
      secret.client,
      { op: "delete", accountId, confirmName: "Minh" },
      adminId,
    );
    expect(wrong).toEqual({ ok: false, reason: "wrong_name" });
    const refused = await manageAccount(
      asAdmin({ error: { code: "42501", message: "no" } }).client,
      secret.client,
      { op: "delete", accountId, confirmName: "Minh Anh" },
      adminId,
    );
    expect(refused).toEqual({ ok: false, reason: "not_allowed" });
    expect(secret.removed).toEqual([]);
    expect(secret.deleteUser).not.toHaveBeenCalled();
  });

  it("needs the secret key", async () => {
    const result = await manageAccount(
      asAdmin({ data: info }).client,
      null,
      { op: "delete", accountId, confirmName: "Minh Anh" },
      adminId,
    );
    expect(result).toEqual({ ok: false, reason: "no_secret_key" });
  });
});

describe("listFiles", () => {
  it("walks every level of a folder", async () => {
    const { client } = secretKey({
      b: { a: [{ name: "x", id: null }, { name: "f1", id: "1" }], "a/x": [{ name: "y", id: null }], "a/x/y": [{ name: "f2", id: "2" }] },
    });
    expect(await listFiles(client, "b", "a")).toEqual({ files: ["a/f1", "a/x/y/f2"] });
  });
});
