/**
 * P4.4: how often the AI check gets the section and medium right, and how often it flags a drawing that is fine.
 *
 * Runs the same call as the upload form (src/lib/ai) on every approved drawing in sample.json, whose section and
 * medium come from the Drive folders, and prints the accuracy to record in docs/PLAN.md. Every approved drawing is fine
 * to show, so each flag counts as a false alarm.
 *
 *   npm run ai:eval                # Gemini if GEMINI_API_KEY is set (free tier), otherwise Claude
 *   npm run ai:eval -- claude 5    # Claude, first 5 drawings only
 *
 * A busy model, a rate limit or a slow network is tried again three times (15, 30, 60 s) before the run stops.
 *
 * Needs AI_ENABLED=1 (off since P4.9). Keys are read from .env.local. Only approved drawings are sent: they are already public, so sending them on Gemini's
 * free tier (where Google may use them to improve its products) shows Google nothing the site does not.
 */
import Anthropic from "@anthropic-ai/sdk";
import { GoogleGenAI } from "@google/genai";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { CheckInput } from "../src/lib/ai/artwork-check.ts";
import { checkWithClaude, CLAUDE_MODEL } from "../src/lib/ai/claude.ts";
import { checkWithGemini, GEMINI_MODEL } from "../src/lib/ai/gemini.ts";
import { aiEnabled, SCRIPT_OFF } from "../src/lib/ai/switch.ts";
import { DEFAULT_MEDIUMS } from "../src/lib/artworks/mediums.ts";
import { SectionSchema } from "../src/lib/artworks/sections.ts";

type Artwork = { code: string; title: string; theme: string; medium?: string; textureUrl: string; status: string };

if (!aiEnabled()) {
  console.error(SCRIPT_OFF);
  process.exit(1);
}

const args = process.argv.slice(2);
const provider =
  args.find((a) => a === "gemini" || a === "claude") ?? (process.env.GEMINI_API_KEY ? "gemini" : "claude");
const limit = Number(args.find((a) => /^\d+$/.test(a))) || Infinity;
const callOnce =
  provider === "gemini"
    ? (input: CheckInput) => checkWithGemini(new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY }), input)
    : (input: CheckInput) => checkWithClaude(new Anthropic(), input);

/** Errors that pass by themselves: the network timing out, the model busy (503), too many requests (429), 5xx. */
function isPassing(error: unknown): boolean {
  const status = (error as { status?: number }).status;
  if (status === 429 || (typeof status === "number" && status >= 500)) return true;
  return error instanceof TypeError && error.message === "fetch failed";
}

/** One drawing, tried again after 15, 30 and 60 seconds when the error passes by itself; any other error stops. */
async function check(input: CheckInput) {
  for (const waitS of [15, 30, 60, 0]) {
    try {
      return await callOnce(input);
    } catch (error) {
      if (!waitS || !isPassing(error)) throw error;
      const why = (error as { status?: number }).status ?? "network";
      console.log(`  (${why}, trying again in ${waitS} s)`);
      await new Promise((resolve) => setTimeout(resolve, waitS * 1000));
    }
  }
  throw new Error("unreachable");
}
// The free tier allows only a few requests a minute: space Gemini calls out instead of hitting the limit.
const gapMs = provider === "gemini" ? 6000 : 0;

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const catalog = JSON.parse(await readFile(path.join(root, "src/lib/artworks/sample.json"), "utf8"));
const artworks = (catalog.artworks as Artwork[]).filter((a) => a.status === "approved").slice(0, limit);
// The sample's sections, as the upload form offers them (the open ones).
const sections = SectionSchema.array()
  .parse(catalog.sections)
  .filter((s) => s.accepting);
// The mediums the table starts with (sample.json keeps none).
const mediums = DEFAULT_MEDIUMS;

let themeRight = 0;
let mediumRight = 0;
let mediumKnown = 0;
let flagged = 0;
let failed = 0;
let cost = 0;

console.log(`${provider === "gemini" ? GEMINI_MODEL : CLAUDE_MODEL}, ${artworks.length} drawings\n`);
for (const [i, a] of artworks.entries()) {
  if (i > 0 && gapMs) await new Promise((resolve) => setTimeout(resolve, gapMs));
  // The 1024 px copy made for the 3D room: about the size the upload form sends after compressing in the browser.
  const image = await readFile(path.join(root, "public", a.textureUrl));
  const result = await check({ image: { data: image.toString("base64"), mediaType: "image/webp" }, sections, mediums });
  cost += result.costUsd;
  if (!result.ok) {
    failed++;
    console.log(`${a.code}  ${result.error}`);
    continue;
  }
  const { suggestion, flag } = result;
  const misses: string[] = [];
  if (suggestion.theme === a.theme) themeRight++;
  else misses.push(`section ${suggestion.theme}, should be ${a.theme}`);
  if (a.medium) {
    mediumKnown++;
    if (suggestion.medium === a.medium) mediumRight++;
    else misses.push(`medium ${suggestion.medium ?? "none"}, should be ${a.medium}`);
  }
  if (flag.needsReview) {
    flagged++;
    misses.push(`flagged: ${flag.reason}`);
  }
  const verdict = misses.length ? `  ✗ ${misses.join("; ")}` : "";
  console.log(`${a.code}  "${suggestion.title}" (was "${a.title}")${verdict}`);
}

const pct = (n: number, of: number) => `${n}/${of} (${of ? Math.round((100 * n) / of) : 0}%)`;
// A drawing without an answer says nothing about how good the answers are: it has its own line.
const answered = artworks.length - failed;
console.log(`
Section right:        ${pct(themeRight, answered)} of drawings answered
Medium right:         ${pct(mediumRight, mediumKnown)} of drawings with a known medium
Flagged by mistake:   ${pct(flagged, answered)} of drawings answered
No answer:            ${pct(failed, artworks.length)}
Cost:                 ${cost.toFixed(4)} USD${provider === "gemini" ? " at paid rates (0 on the free tier)" : ""}`);
