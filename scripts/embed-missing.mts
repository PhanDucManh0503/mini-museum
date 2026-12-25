/**
 * P4.8: gives every work on show that has no embedding, or a stale one, a new one now, for "Tranh tương tự" on its
 * page. The site does the same by itself after each change to the public pages and once a day (src/lib/ai/index.ts);
 * this is for the works already on show when the feature arrives, or after changing the embedding model.
 *
 *   npm run embed:missing
 *
 * Needs AI_ENABLED=1 (off since P4.9), NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY and GEMINI_API_KEY (from .env.local, or the environment), and
 * schema.sql run on the project. Sends each work's 1024 px picture and its words (no artist) to Gemini, except works
 * whose owner has not accepted the current rules. Stops when Gemini refuses the account (key, billing, quota). Pages
 * show the new neighbours once their cache expires (within hours) or after the next change an admin makes.
 */
import { GoogleGenAI } from "@google/genai";
import { createClient } from "@supabase/supabase-js";
import { embedWithGemini } from "../src/lib/ai/embedding.ts";
import { aiEnabled, SCRIPT_OFF } from "../src/lib/ai/switch.ts";
import { syncEmbeddings } from "../src/lib/artworks/embeddings.ts";

if (!aiEnabled()) {
  console.error(SCRIPT_OFF);
  process.exit(1);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
const geminiKey = process.env.GEMINI_API_KEY;
if (!url || !key || !geminiKey) {
  console.error("NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY or GEMINI_API_KEY is not set. Nothing was embedded.");
  process.exit(1);
}
const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const gemini = new GoogleGenAI({ apiKey: geminiKey });

const result = await syncEmbeddings({
  supabase,
  embed: (input) => embedWithGemini(gemini, input),
  limit: Number.POSITIVE_INFINITY,
});
if (result.embedded > 0) {
  // The month's AI cost on /admin (ai_spend).
  const { error } = await supabase.rpc("count_ai_calls", {
    task: "embeddings",
    cost_usd: result.costUsd,
    calls: result.embedded,
  });
  if (error) console.error(`Cost not added to this month's: ${error.message}`);
}
const cost = result.costUsd.toFixed(4);
console.log(`Embedded ${result.embedded} work(s), ${result.failed} failed; ${cost} USD at the paid price.`);
if (result.withheld > 0) {
  console.log(`${result.withheld} not sent: their owners have not accepted the current rules yet.`);
}
if (result.refused) {
  console.error(`Stopped, ${result.left} not tried: Gemini refused this account. ${result.refused}`);
}
if (result.failed > 0) process.exit(1);
