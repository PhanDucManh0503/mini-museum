import { describe, expect, it } from "vitest";
import {
  allVoicePaths,
  checkVoice,
  MAX_VOICE_BYTES,
  publicVoicePath,
  publicVoicePathFor,
  voiceContentType,
  voicePath,
  voiceTypeOf,
} from "./voice";

const withHead = (head: number[], size = 4096) => {
  const bytes = new Uint8Array(size);
  bytes.set(head);
  return bytes;
};
const webm = [0x1a, 0x45, 0xdf, 0xa3];
const mp4 = [0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70];
const ogg = [0x4f, 0x67, 0x67, 0x53];

describe("a student's recording (3D.7)", () => {
  it("keeps the type browsers record, without codec parameters", () => {
    expect(voiceTypeOf("audio/webm;codecs=opus")).toBe("audio/webm");
    expect(voiceTypeOf("audio/mp4")).toBe("audio/mp4");
    expect(voiceTypeOf("Audio/Ogg; codecs=opus")).toBe("audio/ogg");
    expect(voiceTypeOf("audio/wav")).toBeNull();
    expect(voiceTypeOf("")).toBeNull();
  });

  it("keeps it next to the picture, then next to the public pictures of a version", () => {
    expect(voicePath("u1", "w1", "audio/mp4")).toBe("u1/w1/voice.m4a");
    expect(allVoicePaths("u1", "w1")).toEqual(["u1/w1/voice.webm", "u1/w1/voice.m4a", "u1/w1/voice.ogg"]);
    expect(publicVoicePath("abc123", 2, "u1/w1/voice.webm")).toBe("abc123/v2/voice.webm");
    expect(publicVoicePathFor("abc123/v2/display.webp", "m4a")).toBe("abc123/v2/voice.m4a");
    expect(voiceContentType("u1/w1/voice.m4a")).toBe("audio/mp4");
    expect(voiceContentType("u1/w1/voice.mp3")).toBeNull();
  });

  it("takes a file by its first bytes, not by the type the browser sent", () => {
    expect(checkVoice(withHead(webm), "audio/webm")).toEqual({ ok: true });
    expect(checkVoice(withHead(mp4), "audio/mp4")).toEqual({ ok: true });
    expect(checkVoice(withHead(ogg), "audio/ogg")).toEqual({ ok: true });
    expect(checkVoice(withHead(webm), "audio/mp4").ok).toBe(false);
    // A picture sent as a recording.
    expect(checkVoice(withHead([0xff, 0xd8, 0xff, 0xe0]), "audio/webm").ok).toBe(false);
  });

  it("refuses a file too small to hold speech or too big to be 90 seconds", () => {
    expect(checkVoice(withHead(webm, 200), "audio/webm").ok).toBe(false);
    expect(checkVoice(withHead(webm, MAX_VOICE_BYTES + 1), "audio/webm").ok).toBe(false);
  });
});
