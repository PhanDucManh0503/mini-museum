import { z } from "zod";

/**
 * A student's own recording about their work (docs/PLAN.md, 3D.7): made in the browser while posting, kept private
 * next to the picture until an admin approves the work, then copied next to its public pictures, where the work page
 * and the 3D room's guide play it. Where it is kept, and what a file must look like, is decided here.
 */

/** What browsers record: Chrome and Edge WebM, Safari MP4 (AAC), Firefox Ogg. Types without codec parameters. */
export const VOICE_TYPES = { "audio/webm": "webm", "audio/mp4": "m4a", "audio/ogg": "ogg" } as const;
export type VoiceType = keyof typeof VOICE_TYPES;
export const voiceTypeSchema = z.enum(Object.keys(VOICE_TYPES) as [VoiceType, ...VoiceType[]]);

/** The recorder stops itself here: enough to say what the work is about, short enough to listen to in front of it. */
export const MAX_VOICE_SECONDS = 90;
/** 90 seconds in the largest of these formats (Safari's AAC) is under 2 MB: anything bigger is not a recording. */
export const MAX_VOICE_BYTES = 3 * 1024 * 1024;
/** Under this a file holds no speech: a recorder stopped at once. */
const MIN_VOICE_BYTES = 1024;

/** A MediaRecorder type ("audio/webm;codecs=opus") as one of ours, or null if it is not one we keep. */
export function voiceTypeOf(mediaType: string): VoiceType | null {
  const base = mediaType.split(";")[0].trim().toLowerCase();
  return base in VOICE_TYPES ? (base as VoiceType) : null;
}

/** The private recording, next to the work's picture in the originals bucket: {owner}/{id}/voice.{ext}. */
export function voicePath(ownerId: string, artworkId: string, type: VoiceType): string {
  return `${ownerId}/${artworkId}/voice.${VOICE_TYPES[type]}`;
}

/** Every path a work's recording could have, to clear what an earlier attempt left. */
export function allVoicePaths(ownerId: string, artworkId: string): string[] {
  return (Object.keys(VOICE_TYPES) as VoiceType[]).map((type) => voicePath(ownerId, artworkId, type));
}

/** The file type a stored recording is served with, from its name; null if it is not one of ours. */
export function voiceContentType(path: string): VoiceType | null {
  const ext = path.slice(path.lastIndexOf(".") + 1);
  const found = Object.entries(VOICE_TYPES).find(([, e]) => e === ext);
  return found ? (found[0] as VoiceType) : null;
}

/** The public copy, in the same version folder as the display picture: {code}/v{n}/voice.{ext}. */
export function publicVoicePath(code: string, version: number, privatePath: string): string {
  return `${code}/v${version}/voice${privatePath.slice(privatePath.lastIndexOf("."))}`;
}

/** The public copy of a shown work's recording, found from its display picture's path and the file's extension. */
export function publicVoicePathFor(displayPath: string, ext: string): string {
  return `${displayPath.slice(0, displayPath.lastIndexOf("/"))}/voice.${ext}`;
}

/**
 * The file the browser uploaded is a recording of the type it said, by its first bytes, not its name or the type the
 * browser sent (anyone can send anything there), and of a sensible size.
 */
export function checkVoice(bytes: Uint8Array, type: VoiceType): { ok: true } | { ok: false; message: string } {
  if (bytes.length < MIN_VOICE_BYTES) return { ok: false, message: "Bản ghi âm ngắn quá, em thu lại nhé." };
  if (bytes.length > MAX_VOICE_BYTES) return { ok: false, message: "Bản ghi âm dài quá, em thu lại ngắn hơn nhé." };
  if (sniffVoice(bytes) !== type) return { ok: false, message: "Bản ghi âm không mở được, em thu lại nhé." };
  return { ok: true };
}

function sniffVoice(b: Uint8Array): VoiceType | null {
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return "audio/webm"; // EBML header
  if (b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) return "audio/mp4"; // "ftyp" box
  if (b[0] === 0x4f && b[1] === 0x67 && b[2] === 0x67 && b[3] === 0x53) return "audio/ogg"; // "OggS"
  return null;
}
