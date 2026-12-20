import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { loadNotes, noteOf, runReviewCheck, type ReviewChecker } from "./ai";

const artworkId = "10000000-0000-4000-8000-000000000001";
const suggestion = { theme: "game" as const, medium: "chi-mau" as const, title: "Furina", fandom: "Genshin Impact" };

/** A fake admin session: one work, maybe its waiting edit, its original, and what saving answers. */
async function fakeAdmin({
  work = { status: "pending", title: "Furina", description: "Vẽ tặng bạn", original_path: "u/1/original.png" } as
    | Record<string, unknown>
    | null,
  edit = null as Record<string, unknown> | null,
  saveError = null as { code: string; message: string } | null,
} = {}) {
  const original = await sharp({ create: { width: 2400, height: 1600, channels: 3, background: "#3366aa" } })
    .png()
    .toBuffer();
  const rpc = vi.fn(async (name: string, args: Record<string, unknown>) => {
    void name;
    void args;
    return { data: null, error: saveError };
  });
  const client = {
    from: (table: string) => {
      const row = table === "artwork_edits" ? edit : work;
      const query = { eq: () => query, maybeSingle: async () => ({ data: row, error: null }) };
      return { select: () => query };
    },
    storage: {
      from: () => ({ download: async () => ({ data: new Blob([new Uint8Array(original)]), error: null }) }),
    },
    rpc,
  } as unknown as Parameters<typeof runReviewCheck>[0];
  return { client, rpc };
}

const answers =
  (result: Awaited<ReturnType<ReviewChecker>>): ReviewChecker =>
  async () =>
    result;

describe("runReviewCheck", () => {
  it("sends a small copy with the student's words, and keeps the flag for that picture", async () => {
    const { client, rpc } = await fakeAdmin();
    const check = vi.fn(
      answers({
        provider: "gemini",
        result: { ok: true, suggestion, flag: { needsReview: true, reason: "Có số điện thoại" }, costUsd: 0.0002 },
      }),
    );
    expect(await runReviewCheck(client, artworkId, check)).toEqual({
      ok: true,
      note: { state: "flagged", reason: "Có số điện thoại", suggestion },
    });

    const [, input] = check.mock.calls[0];
    expect(input).toMatchObject({ title: "Furina", description: "Vẽ tặng bạn", image: { mediaType: "image/webp" } });
    const sent = await sharp(Buffer.from(input.image.data, "base64")).metadata();
    expect([sent.width, sent.height]).toEqual([1024, 683]);

    expect(rpc).toHaveBeenCalledWith("admin_save_artwork_check", {
      artwork_id: artworkId,
      original_path: "u/1/original.png",
      outcome: "ok",
      needs_review: true,
      reason: "Có số điện thoại",
      suggestion,
      provider: "gemini",
      cost_usd: 0.0002,
    });
  });

  it("keeps a refusal as needing a close look", async () => {
    const { client, rpc } = await fakeAdmin();
    const check = answers({ provider: "claude", result: { ok: false, error: "refused", costUsd: 0.001 } });
    expect(await runReviewCheck(client, artworkId, check)).toEqual({ ok: true, note: { state: "refused" } });
    expect(rpc.mock.calls[0][1]).toMatchObject({ outcome: "refused", needs_review: null, suggestion: null });
  });

  it("keeps nothing when AI is off, over its limits or failed, so the next visit asks again", async () => {
    const { client, rpc } = await fakeAdmin();
    expect(await runReviewCheck(client, artworkId, answers(null))).toEqual({ ok: false, reason: "unavailable" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("looks only at works still waiting for review, or at a new picture an edit waits with", async () => {
    const check = vi.fn(answers(null));
    const approved = { status: "approved", title: "X", description: null, original_path: "u/1/o.png" };
    for (const [work, edit] of [
      [null, null],
      [approved, null],
      // An edit that keeps the picture: nothing new to look at.
      [approved, { title: "Y", description: null, original_path: null }],
      [{ ...approved, status: "hidden" }, { title: "Y", description: null, original_path: "u/1/original-x.png" }],
    ]) {
      const { client } = await fakeAdmin({ work, edit });
      expect(await runReviewCheck(client, artworkId, check)).toEqual({ ok: false, reason: "stale" });
    }
    expect(check).not.toHaveBeenCalled();
  });

  it("looks at the new picture of an edit of a work on show, with the edit's words (P2.11)", async () => {
    const { client, rpc } = await fakeAdmin({
      work: { status: "approved", title: "Furina", description: null, original_path: "u/1/original.png" },
      edit: { title: "Furina mới", description: "Vẽ lại", original_path: "u/1/original-abc123def456.png" },
    });
    const check = vi.fn(
      answers({ provider: "gemini", result: { ok: true, suggestion, flag: { needsReview: false }, costUsd: 0 } }),
    );
    expect(await runReviewCheck(client, artworkId, check)).toEqual({ ok: true, note: { state: "fine", suggestion } });
    const [key, input] = check.mock.calls[0];
    // Its own limit: a student swapping pictures on show gets no more looks a day than a waiting work.
    expect(key).toBe(`edit:${artworkId}`);
    expect(input).toMatchObject({ title: "Furina mới", description: "Vẽ lại" });
    expect(rpc.mock.calls[0][1]).toMatchObject({ artwork_id: artworkId, original_path: "u/1/original-abc123def456.png" });
  });

  it("answers stale when the work was decided while the AI was looking", async () => {
    const { client } = await fakeAdmin({ saveError: { code: "P0002", message: "not waiting" } });
    const check = answers({
      provider: "gemini",
      result: { ok: true, suggestion, flag: { needsReview: false }, costUsd: 0 },
    });
    expect(await runReviewCheck(client, artworkId, check)).toEqual({ ok: false, reason: "stale" });
  });
});

describe("the kept looks", () => {
  it("keeps any medium id, not only the first five (P3.14)", () => {
    const waxed = { ...suggestion, medium: "mau-sap" };
    expect(noteOf({ outcome: "ok", needs_review: false, reason: null, suggestion: waxed })).toEqual({
      state: "fine",
      suggestion: waxed,
    });
  });

  it("reads a stored look as the queue shows it", () => {
    expect(noteOf({ outcome: "ok", needs_review: false, reason: null, suggestion })).toEqual({
      state: "fine",
      suggestion,
    });
    expect(noteOf({ outcome: "ok", needs_review: true, reason: null, suggestion: { theme: "Không gian" } })).toEqual({
      state: "flagged",
      reason: undefined,
      suggestion: undefined,
    });
    expect(noteOf({ outcome: "unusable", needs_review: null, reason: null, suggestion: null })).toEqual({
      state: "unusable",
    });
  });

  it("drops a look at an older picture, and does without when the table cannot be read", async () => {
    const refused = { outcome: "refused", needs_review: null, reason: null, suggestion: null };
    const rows = [
      { artwork_id: "a", original_path: "u/a/new.png", ...refused },
      { artwork_id: "b", original_path: "u/b/old.png", ...refused },
    ];
    const reading = (answer: unknown) =>
      ({
        from: () => ({ select: () => ({ in: () => ({ overrideTypes: async () => answer }) }) }),
      }) as unknown as Parameters<typeof loadNotes>[0];
    const works = [
      { id: "a", originalPath: "u/a/new.png" },
      { id: "b", originalPath: "u/b/new.png" },
    ];
    const notes = await loadNotes(reading({ data: rows, error: null }), works);
    expect(notes).toEqual(new Map([["a", { state: "refused" }]]));
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await loadNotes(reading({ data: null, error: { message: "missing" } }), works)).toEqual(new Map());
    spy.mockRestore();
  });
});
