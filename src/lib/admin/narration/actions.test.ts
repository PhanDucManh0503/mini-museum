import { beforeEach, describe, expect, it, vi } from "vitest";
import { VOICES } from "@/lib/ai/providers";
import { makeAiVoiceAction, saveNarrationAction } from "./actions";

const mocks = vi.hoisted(() => ({
  deleteAudio: vi.fn(async () => {}),
  saveNarration: vi.fn(),
  fetchNarrations: vi.fn(),
}));
vi.mock("next/cache", () => ({ refresh: () => {} }));
vi.mock("@/lib/admin/access", () => ({ currentAdmin: async () => ({ id: "admin" }) }));
vi.mock("@/lib/ai", () => ({
  speakNarration: async () => ({ ok: true, audio: new Uint8Array(8), type: "audio/wav", costUsd: 0 }),
}));
vi.mock("@/lib/artworks/public-pages", () => ({ publicPagesChanged: () => {} }));
vi.mock("@/lib/supabase/server", () => ({
  serverSupabase: async () => ({}),
  supabaseConfig: () => ({ url: "https://example.test", key: "k" }),
}));
vi.mock("@/lib/artworks/narrations", () => ({
  fetchNarrations: mocks.fetchNarrations,
  narrationAudioUrl: (url: string, path: string) => `${url}/${path}`,
}));
vi.mock("./apply", () => ({
  deleteAudio: mocks.deleteAudio,
  saveNarration: mocks.saveNarration,
  startAudioUpload: vi.fn(),
  storeAudio: async () => ({ path: "abc123/new.wav" }),
}));

const PATH = "abc123/made.wav";
function form(audioKind: string) {
  const f = new FormData();
  const fields = { code: "abc123", narration: "Lời", narrationEn: "", audioPath: PATH, audioKind, base: "", reset: "" };
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  mocks.fetchNarrations.mockResolvedValue(new Map());
});

describe("a commentary that could not be saved", () => {
  it("keeps the AI voice for the next try, and deletes an uploaded file, which is sent again", async () => {
    mocks.saveNarration.mockResolvedValue({ ok: false, reason: "failed", error: "timeout" });
    expect(await saveNarrationAction(form("ai"))).toHaveProperty("error");
    expect(mocks.deleteAudio).not.toHaveBeenCalled();
    await saveNarrationAction(form("new"));
    expect(mocks.deleteAudio).toHaveBeenCalledWith({}, [PATH]);
  });

  it("deletes even the AI voice when the page has to be reloaded", async () => {
    mocks.saveNarration.mockResolvedValue({ ok: false, reason: "stale" });
    await saveNarrationAction(form("ai"));
    expect(mocks.deleteAudio).toHaveBeenCalledWith({}, [PATH]);
  });

  it("never deletes the file the work uses, or one it cannot check", async () => {
    mocks.saveNarration.mockResolvedValue({ ok: false, reason: "failed", error: "timeout" });
    mocks.fetchNarrations.mockResolvedValue(new Map([["abc123", { audioPath: PATH }]]));
    await saveNarrationAction(form("saved"));
    mocks.fetchNarrations.mockRejectedValue(new Error("no answer"));
    expect(await saveNarrationAction(form("new"))).toEqual({ error: "Chưa lưu được, thử lại sau ít phút." });
    expect(mocks.deleteAudio).not.toHaveBeenCalled();
  });
});

describe("making the AI voice again", () => {
  it("still gives the new voice when the old one cannot be checked", async () => {
    mocks.fetchNarrations.mockRejectedValue(new Error("no answer"));
    const made = await makeAiVoiceAction("abc123", "Lời", VOICES[0].id, PATH);
    expect(made).toEqual({ path: "abc123/new.wav", url: "https://example.test/abc123/new.wav" });
    expect(mocks.deleteAudio).not.toHaveBeenCalled();
  });
});
