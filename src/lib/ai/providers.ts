/** The AI services the server can call, and their names on the admin pages. No server code: client pages import it. */
export type AiProvider = "gemini" | "claude";

export const PROVIDER_NAMES: Record<AiProvider, string> = { gemini: "Gemini", claude: "Claude" };

/** The AI voices (3D.8) an admin can pick, each with Google's word for its style. The first is the default. */
export const VOICES = [
  { id: "Sulafat", label: "Ấm áp" },
  { id: "Achernar", label: "Nhẹ nhàng" },
  { id: "Iapetus", label: "Rõ ràng" },
  { id: "Puck", label: "Vui tươi" },
] as const;
export type VoiceId = (typeof VOICES)[number]["id"];

export function isVoice(value: unknown): value is VoiceId {
  return VOICES.some((v) => v.id === value);
}
