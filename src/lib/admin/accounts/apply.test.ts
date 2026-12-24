import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { manageAccount } from "./apply";

const accountId = "10000000-0000-4000-8000-00000000000b";
const adminId = "10000000-0000-4000-8000-00000000000a";

/** The admin's own client: answers every function call with `answer`; the account has no works. */
function asAdmin(answer: { data?: unknown; error?: { code: string; message: string } | null } = {}) {
  const result = { data: answer.data ?? null, error: answer.error ?? null };
  const rpc = vi.fn(() => Object.assign(Promise.resolve(result), { maybeSingle: async () => result }));
  const from = () => ({ select: () => ({ eq: () => ({ eq: () => ({ overrideTypes: async () => ({ data: [], error: null }) }) }) }) });
  return { client: { rpc, from } as unknown as Parameters<typeof manageAccount>[0], rpc };
}

/** The secret-key client: a storage tree (bucket → folder → entries) and the sign-in to delete. */
function secretKey(
  tree: Record<string, Record<string, { name: string; id: string | null }[]>>,
  { userError = null as { message: string } | null, removeError = null as { message: string } | null, late = "" } = {},
) {
  const removed: string[] = [];
  const gone = new Set<string>();
  const deleteUser = vi.fn(async () => {
    // An upload that lands while the account is being deleted.
    if (late) tree.originals[`${accountId}/w1`].push({ name: late, id: "late" });
    return { data: {}, error: userError };
  });
  const insert = vi.fn(async () => ({ error: null }));
  const client = {
    storage: {
      from: (bucket: string) => ({
        list: async (folder: string) => ({
          data: (tree[bucket]?.[folder] ?? []).filter((e) => !gone.has(`${bucket}/${folder}/${e.name}`)),
          error: null,
        }),
        remove: async (paths: string[]) => {
          if (removeError) return { data: null, error: removeError };
          for (const p of paths) gone.add(`${bucket}/${p}`);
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
    [
      { op: "confirm" as const, accountId },
      "admin_set_account_status",
      { account_id: accountId, new_status: "active", expected: "pending" },
    ],
    [
      { op: "lock" as const, accountId, note: "Lý do" },
      "admin_set_account_status",
      { account_id: accountId, new_status: "locked", note: "Lý do" },
    ],
    [{ op: "rename" as const, accountId, name: "Minh Anh" }, "admin_rename_account", { account_id: accountId, new_name: "Minh Anh" }],
    // With the name and bio the admin's page showed: a request changed since is not decided.
    [
      { op: "accept_profile" as const, accountId, seen: { name: "Minh Anh", bio: null } },
      "admin_review_profile",
      { account_id: accountId, accept: true, seen: { name: "Minh Anh", bio: null } },
    ],
    [
      { op: "reject_profile" as const, accountId, seen: { name: null, bio: "" } },
      "admin_review_profile",
      { account_id: accountId, accept: false, seen: { name: null, bio: "" } },
    ],
    [{ op: "make_admin" as const, accountId }, "set_role", { account_id: accountId, new_role: "admin" }],
  ])("calls the checked database function for %o", async (op, fn, args) => {
    const { client, rpc } = asAdmin();
    expect(await manageAccount(client, null, op, adminId)).toEqual({ ok: true });
    expect(rpc).toHaveBeenCalledWith(fn, args);
  });

  it.each([
    ["42501", "not_allowed"],
    ["P0002", "stale"],
    ["P0004", "changed"],
  ])("reads the database's refusal %s", async (code, reason) => {
    const { client } = asAdmin({ error: { code, message: "no" } });
    expect(await manageAccount(client, null, { op: "confirm", accountId }, adminId)).toEqual({ ok: false, reason });
  });
});

/** An admin's client over one account with one work on show, and its files in the public bucket. */
async function withWork({ status = "locked", may = true, download = true, unlockError = null as null | { code: string; message: string } } = {}) {
  const picture = await sharp({ create: { width: 80, height: 60, channels: 3, background: "#cc3366" } }).png().toBuffer();
  const files = new Set(status === "locked" ? [] : ["abc123/v2/display.webp", "abc123/v2/voice.webm"]);
  const calls: string[] = [];
  const work = {
    code: "abc123",
    original_path: "u/1/original.png",
    image_version: 2,
    display_path: "abc123/v2/display.webp",
    process_steps: 1,
    audio_path: "u/1/voice.webm",
  };
  const client = {
    rpc: async (name: string, args: Record<string, unknown>) => {
      if (name === "can_manage_account") return { data: may, error: null };
      calls.push(`${args.new_status} (${files.size} files)`);
      return { data: null, error: unlockError };
    },
    from: (table: string) => ({
      select: () => ({
        eq: () =>
          table === "profiles"
            ? { maybeSingle: async () => ({ data: { status }, error: null }) }
            : { eq: () => ({ overrideTypes: async () => ({ data: [work], error: null }) }) },
      }),
    }),
    storage: {
      from: () => ({
        download: async () =>
          download ? { data: new Blob([new Uint8Array(picture)]), error: null } : { data: null, error: { message: "gone" } },
        upload: async (path: string) => {
          files.add(path);
          return { data: { path }, error: null };
        },
        list: async (folder: string) =>
          folder === "abc123"
            ? { data: files.size ? [{ name: "v2", id: null }] : [], error: null }
            : { data: [...files].map((f) => ({ name: f.split("/").pop(), id: f })), error: null },
        remove: async (paths: string[]) => {
          for (const p of paths) files.delete(p);
          return { data: [], error: null };
        },
      }),
    },
  } as unknown as Parameters<typeof manageAccount>[0];
  return { client, files, calls };
}

describe("locking and unlocking an account with works on show", () => {
  const unlock = { op: "unlock" as const, accountId };

  it("locks first, then deletes the public pictures", async () => {
    const { client, files, calls } = await withWork({ status: "active" });
    expect(await manageAccount(client, null, { op: "lock", accountId, note: "Lý do" }, adminId)).toEqual({ ok: true });
    expect(calls).toEqual(["locked (2 files)"]);
    expect([...files]).toEqual([]);
  });

  it("makes the same pictures again before unlocking", async () => {
    const { client, files, calls } = await withWork();
    expect(await manageAccount(client, null, unlock, adminId)).toEqual({ ok: true });
    expect(calls).toEqual(["active (5 files)"]);
    expect([...files].sort()).toEqual(
      ["display.webp", "process-1.webp", "share.jpg", "texture.webp", "voice.webm"].map((f) => `abc123/v2/${f}`),
    );
  });

  it("stays locked without public pictures when one cannot be made, or the unlock is not recorded", async () => {
    const broken = await withWork({ download: false });
    expect(await manageAccount(broken.client, null, unlock, adminId)).toMatchObject({ ok: false, reason: "failed" });
    expect(broken.calls).toEqual([]);
    expect([...broken.files]).toEqual([]);
    const refused = await withWork({ unlockError: { code: "42501", message: "no" } });
    expect(await manageAccount(refused.client, null, unlock, adminId)).toEqual({ ok: false, reason: "not_allowed" });
    expect([...refused.files]).toEqual([]);
  });

  it("makes nothing for an account the admin may not change, or one already unlocked", async () => {
    const other = await withWork({ may: false });
    expect(await manageAccount(other.client, null, unlock, adminId)).toEqual({ ok: false, reason: "not_allowed" });
    const active = await withWork({ status: "active" });
    expect(await manageAccount(active.client, null, unlock, adminId)).toEqual({ ok: false, reason: "stale" });
    expect([other.calls, active.calls, [...other.files]]).toEqual([[], [], []]);
  });
});

describe("deleting an account", () => {
  const info = { public_code: "k3j9x2", display_name: "Minh Anh", codes: ["abc123"] };
  const tree = () => ({
    artworks: { abc123: [{ name: "v1", id: null }], "abc123/v1": [{ name: "display.webp", id: "1" }, { name: "share.jpg", id: "2" }] },
    originals: { [accountId]: [{ name: "w1", id: null }], [`${accountId}/w1`]: [{ name: "original.jpg", id: "3" }] },
  });
  const byName = { op: "delete" as const, accountId, confirmName: "Minh Anh" };

  it("locks the account, removes the files, then the sign-in (with the profile and works), and logs it by public code", async () => {
    const { client, rpc } = asAdmin({ data: info });
    const secret = secretKey(tree());
    const result = await manageAccount(client, secret.client, { op: "delete", accountId, confirmName: "Minh Anh" }, adminId);
    expect(result).toEqual({ ok: true });
    expect(rpc.mock.calls.map((c) => (c as unknown[])[0])).toEqual(["admin_account_for_deletion", "admin_set_account_status"]);
    expect(secret.removed).toEqual([
      "artworks/abc123/v1/display.webp",
      "artworks/abc123/v1/share.jpg",
      `originals/${accountId}/w1/original.jpg`,
    ]);
    expect(secret.deleteUser).toHaveBeenCalledWith(accountId);
    expect(secret.insert).toHaveBeenCalledWith({ actor_id: adminId, action: "delete_account", note: "hồ sơ k3j9x2" });
  });

  it("also removes a file that arrived while the account was being deleted", async () => {
    const secret = secretKey(tree(), { late: "voice.webm" });
    expect(await manageAccount(asAdmin({ data: info }).client, secret.client, byName, adminId)).toEqual({ ok: true });
    expect(secret.removed.at(-1)).toBe(`originals/${accountId}/w1/voice.webm`);
  });

  it("says when it stopped half-way, so the admin deletes again", async () => {
    const files = secretKey(tree(), { removeError: { message: "storage" } });
    expect(await manageAccount(asAdmin({ data: info }).client, files.client, byName, adminId)).toMatchObject({
      ok: false,
      reason: "half_deleted",
      step: "remove artworks",
    });
    expect(files.deleteUser).not.toHaveBeenCalled();
    const signIn = secretKey(tree(), { userError: { message: "auth" } });
    expect(await manageAccount(asAdmin({ data: info }).client, signIn.client, byName, adminId)).toMatchObject({
      reason: "half_deleted",
      step: "delete sign-in",
    });
    expect(signIn.insert).not.toHaveBeenCalled();
  });

  it("goes on with an account locked already, and touches nothing when it cannot be locked", async () => {
    const locking = (error: { code: string; message: string }) => {
      const first = { data: info, error: null };
      return {
        rpc: (name: string) =>
          name === "admin_account_for_deletion" ? { maybeSingle: async () => first } : Promise.resolve({ data: null, error }),
      } as unknown as Parameters<typeof manageAccount>[0];
    };
    const again = secretKey(tree());
    expect(await manageAccount(locking({ code: "P0002", message: "locked" }), again.client, byName, adminId)).toEqual({ ok: true });
    const stuck = secretKey(tree());
    expect(await manageAccount(locking({ code: "XX000", message: "down" }), stuck.client, byName, adminId)).toMatchObject({
      reason: "failed",
    });
    expect(stuck.removed).toEqual([]);
  });

  it("deletes nothing unless the admin typed the account's name, and may", async () => {
    const secret = secretKey(tree());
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
