import { describe, expect, it, vi } from "vitest";
import { deleteAudio, saveNarration, startAudioUpload, storeAudio } from "./apply";
import type { NarrationForm } from "./form";

const narration: NarrationForm = {
  code: "abc123",
  narration: "Lời dẫn",
  narrationEn: "",
  audioPath: "abc123/f1.mp3",
  dropOwnAudio: false,
  base: "",
  reset: false,
};

const rpcClient = (answer: { data: unknown; error: { code: string; message: string } | null }) => {
  const rpc = vi.fn(async (name: string, args: Record<string, unknown>) => {
    void name;
    void args;
    return answer;
  });
  return { rpc, client: { rpc } as unknown as Parameters<typeof saveNarration>[0] };
};

const storageClient = (answer: { data: unknown; error: { message: string } | null }) => {
  const createSignedUploadUrl = vi.fn(async (path: string) => {
    void path;
    return answer;
  });
  const remove = vi.fn(async (paths: string[]) => {
    void paths;
    return answer;
  });
  const upload = vi.fn(async (path: string, bytes: Uint8Array, options: Record<string, unknown>) => {
    void path;
    void bytes;
    void options;
    return answer;
  });
  const from = vi.fn((bucket: string) => {
    void bucket;
    return { createSignedUploadUrl, remove, upload };
  });
  const client = { storage: { from } } as unknown as Parameters<typeof deleteAudio>[0];
  return { from, createSignedUploadUrl, remove, upload, client };
};

describe("saving a commentary", () => {
  it("asks to drop the work's own recording only when the admin did (P1.19)", async () => {
    const { client, rpc } = rpcClient({ data: { saved_at: null, replaced_audio: null }, error: null });
    await saveNarration(client, { ...narration, audioPath: "" });
    expect(rpc.mock.calls[0][1]).not.toHaveProperty("drop_own_audio");
    await saveNarration(client, { ...narration, audioPath: "", dropOwnAudio: true });
    expect(rpc.mock.calls[1][1]).toMatchObject({ audio_path: "", drop_own_audio: true });
  });

  it("sends it in one call, with no base for a work that had none, and says which file it replaced", async () => {
    const data = { saved_at: "2026-12-13T05:30:00.1+00:00", replaced_audio: "abc123/old.mp3" };
    const supabase = rpcClient({ data, error: null });
    expect(await saveNarration(supabase.client, narration)).toEqual({
      ok: true,
      savedAt: "2026-12-13T05:30:00.1+00:00",
      replacedAudio: "abc123/old.mp3",
    });
    expect(supabase.rpc).toHaveBeenCalledWith("admin_save_narration", {
      work_code: "abc123",
      narration: "Lời dẫn",
      narration_en: "",
      audio_path: "abc123/f1.mp3",
      base: null,
      reset: false,
    });
  });

  it("reads a reset: no save time, nothing replaced", async () => {
    const supabase = rpcClient({ data: { saved_at: null, replaced_audio: null }, error: null });
    const reset = { ...narration, base: "2026-12-13T05:30:00.1+00:00", reset: true };
    expect(await saveNarration(supabase.client, reset)).toEqual({ ok: true, savedAt: null, replacedAudio: null });
    expect(supabase.rpc.mock.calls[0][1]).toMatchObject({ base: "2026-12-13T05:30:00.1+00:00", reset: true });
  });

  it.each([
    ["42501", "not_allowed"],
    ["40001", "stale"],
    ["P0002", "no_file"],
    ["22023", "invalid"],
    ["23514", "invalid"],
  ])("turns database error %s into %s", async (code, reason) => {
    const supabase = rpcClient({ data: null, error: { code, message: "no" } });
    expect(await saveNarration(supabase.client, narration)).toEqual({ ok: false, reason });
  });

  it("keeps any other error for the log", async () => {
    const supabase = rpcClient({ data: null, error: { code: "08006", message: "connection lost" } });
    expect(await saveNarration(supabase.client, narration)).toEqual({
      ok: false,
      reason: "failed",
      error: "connection lost",
    });
  });
});

describe("audio files", () => {
  it("asks for an upload link to a new path of the work's, in the narrations bucket", async () => {
    const storage = storageClient({ data: { token: "t0k", path: "abc123/1f2e.mp3" }, error: null });
    expect(await startAudioUpload(storage.client, "abc123", "audio/mpeg", "1F2E")).toEqual({
      path: "abc123/1f2e.mp3",
      token: "t0k",
    });
    expect(storage.from).toHaveBeenCalledWith("narrations");
    expect(storage.createSignedUploadUrl).toHaveBeenCalledWith("abc123/1f2e.mp3");
  });

  it("reports a refused upload link", async () => {
    const storage = storageClient({ data: null, error: { message: "new row violates row-level security policy" } });
    expect(await startAudioUpload(storage.client, "abc123", "audio/mpeg")).toEqual({
      error: "new row violates row-level security policy",
    });
  });

  it("keeps audio the server made at a new path of the work's, never over another file", async () => {
    const storage = storageClient({ data: { path: "abc123/9a.mp3" }, error: null });
    const bytes = new Uint8Array([1, 2, 3]);
    expect(await storeAudio(storage.client, "abc123", { bytes, type: "audio/mpeg" }, "9A")).toEqual({
      path: "abc123/9a.mp3",
    });
    expect(storage.from).toHaveBeenCalledWith("narrations");
    expect(storage.upload).toHaveBeenCalledWith("abc123/9a.mp3", bytes, { contentType: "audio/mpeg", upsert: false });
  });

  it("reports audio that could not be kept", async () => {
    const storage = storageClient({ data: null, error: { message: "row-level security" } });
    const audio = { bytes: new Uint8Array([1]), type: "audio/wav" };
    expect(await storeAudio(storage.client, "abc123", audio)).toEqual({ error: "row-level security" });
  });

  it("deletes files no commentary uses, and does nothing for none", async () => {
    const storage = storageClient({ data: [], error: null });
    await deleteAudio(storage.client, []);
    expect(storage.remove).not.toHaveBeenCalled();
    await deleteAudio(storage.client, ["abc123/old.mp3"]);
    expect(storage.remove).toHaveBeenCalledWith(["abc123/old.mp3"]);
  });
});
