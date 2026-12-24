/**
 * Whether the posting form sends again what it sent before (P1.18): after a lost answer the drawing may already be in,
 * so the form asks for that one first instead of posting a second copy.
 */
export type Sending = { fields: Record<string, string>; picture: File; frames: Blob[]; voice: Blob | null };

/** The same picked file: a form's FormData may hand out a new File object for it each time. */
export function samePicture(a: File, b: File): boolean {
  return a.name === b.name && a.size === b.size && a.type === b.type && a.lastModified === b.lastModified;
}

export function sameSending(a: Sending, b: Sending): boolean {
  const keys = new Set([...Object.keys(a.fields), ...Object.keys(b.fields)]);
  return (
    samePicture(a.picture, b.picture) &&
    [...keys].every((k) => a.fields[k] === b.fields[k]) &&
    a.frames.length === b.frames.length &&
    a.frames.every((frame, i) => frame === b.frames[i]) &&
    a.voice === b.voice
  );
}
