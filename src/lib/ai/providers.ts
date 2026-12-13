/** The AI services the server can call, and their names on the admin pages. No server code: client pages import it. */
export type AiProvider = "gemini" | "claude";

export const PROVIDER_NAMES: Record<AiProvider, string> = { gemini: "Gemini", claude: "Claude" };
