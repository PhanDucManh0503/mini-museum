/**
 * P1.13: English descriptions and narrations, for visitors who switch the site to English.
 *
 * Sends each approved drawing whose `description` or `narration` has no English version yet to Gemini
 * (src/lib/ai/translate.ts) and writes the answer into `descriptionEn` / `narrationEn` in sample.json, saving after
 * each drawing. A field that already has English (a translation fixed by hand) is never replaced: to redo one, empty it.
 *
 *   npm run translate                    # every approved drawing still missing English
 *   npm run translate -- n6c2go abc123   # only these codes
 *   npm run translate -- --dry-run       # list what would be sent, send nothing
 *
 * Needs AI_ENABLED=1 (off since P4.9). GEMINI_API_KEY is read from .env.local. Only approved drawings are sent: their texts are already public, so sending
 * them on Gemini's free tier (where Google may use them to improve its products) shows Google nothing the site does not.
 * Read the result before pushing: the English is shown and spoken as the student's own words.
 */
import { GoogleGenAI } from "@google/genai";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GEMINI_MODEL } from "../src/lib/ai/gemini.ts";
import { aiEnabled, SCRIPT_OFF } from "../src/lib/ai/switch.ts";
import { translateWithGemini, untranslated, withTranslation, type ArtworkTexts } from "../src/lib/ai/translate.ts";

type Artwork = ArtworkTexts & { code: string; title: string; status: string };

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const codes = new Set(args.filter((a) => !a.startsWith("-")));
const apiKey = process.env.GEMINI_API_KEY;
if (!dryRun && !aiEnabled()) {
  console.error(SCRIPT_OFF);
  process.exit(1);
}
if (!dryRun && !apiKey) {
  console.error("GEMINI_API_KEY is not set (put it in .env.local). Nothing was sent.");
  process.exit(1);
}
// The free tier allows only a few requests a minute: space the calls out instead of hitting the limit.
const GAP_MS = 6000;

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const file = path.join(root, "src/lib/artworks/sample.json");
const catalog = JSON.parse(await readFile(file, "utf8")) as { artworks: Artwork[] };
const unknown = [...codes].filter((code) => !catalog.artworks.some((a) => a.code === code));
if (unknown.length) console.warn(`No drawing with code ${unknown.join(", ")}`);

const todo = catalog.artworks.filter(
  (a) => a.status === "approved" && (codes.size === 0 || codes.has(a.code)) && untranslated(a),
);
console.log(`${GEMINI_MODEL}, ${todo.length} drawing${todo.length === 1 ? "" : "s"} to translate\n`);
if (dryRun) {
  for (const a of todo) console.log(`${a.code}  ${a.title}: ${Object.keys(untranslated(a) ?? {}).join(", ")}`);
  process.exit(0);
}

const client = new GoogleGenAI({ apiKey });
let done = 0;
let cost = 0;
for (const [i, a] of todo.entries()) {
  if (i > 0) await new Promise((resolve) => setTimeout(resolve, GAP_MS));
  let result;
  try {
    result = await translateWithGemini(client, untranslated(a) ?? {});
  } catch (error) {
    console.log(`${a.code}  failed: ${error instanceof Error ? error.message : String(error)}`);
    continue;
  }
  cost += result.costUsd;
  if (!result.ok) {
    console.log(`${a.code}  ${result.error}`);
    continue;
  }
  // Read the file again before writing: it may have been edited by hand while the calls ran.
  const latest = JSON.parse(await readFile(file, "utf8")) as { artworks: Artwork[] };
  const index = latest.artworks.findIndex((x) => x.code === a.code);
  if (index < 0) continue;
  latest.artworks[index] = withTranslation(latest.artworks[index], result.translation);
  await writeFile(file, `${JSON.stringify(latest, null, 2)}\n`);
  done++;
  for (const [field, text] of Object.entries(result.translation)) console.log(`${a.code}  ${field}: ${text}`);
}
console.log(`\n${done}/${todo.length} translated, ${cost.toFixed(4)} USD at paid prices (0 on the free tier)`);
