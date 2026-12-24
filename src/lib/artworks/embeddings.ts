import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { EMBEDDING_DIMENSIONS, EMBEDDING_MODEL, type EmbedInput, type Embedding } from "../ai/embedding.ts";
import { needsRulesConsent } from "../auth/rules-consent.ts";
import type { Profile } from "../auth/session.ts";
import { readAll } from "../supabase/read-all.ts";
import type { PublishedRow } from "./published.ts";

/**
 * Keeps one embedding per work on show (P4.8, table artwork_embeddings in supabase/schema.sql), for "Tranh tương tự"
 * on a work's page. Made from the work's 1024 px picture and its words; a work is embedded again when either changes
 * (its source hash no longer matches), and a work no longer on show is simply never suggested (similar_artworks()).
 *
 * A student's work is sent to the AI only once its owner has accepted the current rules, which say so
 * (src/lib/auth/rules.ts): one approved under earlier rules waits until they do.
 *
 * Runs with the secret key, from the server after a change to the public pages (src/lib/ai/index.ts) and from
 * `npm run embed:missing`; relative imports, so that script runs it with plain Node.
 */

/** A work on show as it is embedded. */
export type EmbeddingSource = {
  code: string;
  texturePath: string;
  title: string;
  section: string;
  medium: string | null;
  fandom: string | null;
  description: string | null;
};

/** The words sent with the picture: what the work is, as a visitor reads it. No artist: nothing about the child. */
export function embeddingText(w: Omit<EmbeddingSource, "code" | "texturePath">): string {
  return [
    w.title,
    `Khu: ${w.section}`,
    w.medium && `Chất liệu: ${w.medium}`,
    w.fandom && `Nhân vật từ: ${w.fandom}`,
    w.description,
  ]
    .filter(Boolean)
    .join("\n");
}

/** What an embedding was made from: the model and its size, the picture (each version has its own path), the words. */
export function sourceHash(w: EmbeddingSource): string {
  const parts = [EMBEDDING_MODEL, String(EMBEDDING_DIMENSIONS), w.texturePath, embeddingText(w)];
  return createHash("sha256").update(parts.join("\n")).digest("hex");
}

/** The works on show from list_public_artworks(), with their section's and medium's names. */
export function toSources(
  rows: PublishedRow[],
  sections: Map<string, string>,
  mediums: Map<string, string>,
): EmbeddingSource[] {
  return rows.flatMap((r) =>
    r.status === "approved" && r.texture_path && r.title && r.theme
      ? [
          {
            code: r.code,
            texturePath: r.texture_path,
            title: r.title,
            section: sections.get(r.theme) ?? r.theme,
            medium: r.medium ? (mediums.get(r.medium) ?? r.medium) : null,
            fandom: r.fandom,
            description: r.description,
          },
        ]
      : [],
  );
}

/** Works without an embedding, or whose embedding was made from something that has since changed. */
export function staleSources(sources: EmbeddingSource[], made: { code: string; source_hash: string }[]) {
  const hashes = new Map(made.map((m) => [m.code, m.source_hash]));
  return sources.filter((s) => hashes.get(s.code) !== sourceHash(s));
}

/** A work on show and, unless it was imported from Drive, its owner, as read from the database. */
export type OwnedWork = {
  code: string;
  owner_id: string | null;
  owner: { role: Profile["role"]; status: Profile["status"]; rules_version: string } | null;
};

/** The works that may be sent to the AI: imported ones, and those whose owner accepted the current rules. */
export function consentedCodes(works: OwnedWork[]): Set<string> {
  const mayBeSent = ({ owner_id, owner }: OwnedWork) =>
    owner_id === null ||
    (owner !== null && !needsRulesConsent({ role: owner.role, status: owner.status, rulesVersion: owner.rules_version }));
  return new Set(works.filter(mayBeSent).map((w) => w.code));
}

/** At most `limit` works, from a random place in the list, so works that fail every time never hold up the others. */
function pick(works: EmbeddingSource[], limit: number): EmbeddingSource[] {
  if (works.length <= limit) return works;
  const start = Math.floor(Math.random() * works.length);
  return [...works.slice(start), ...works.slice(0, start)].slice(0, limit);
}

/**
 * The AI turned the account down (key, billing, region: 401, 403) or its quota is used up (429): the next work would
 * be refused too, so the run stops instead of asking again and again.
 */
function refusesAccount(error: unknown): boolean {
  const status = error instanceof Error && "status" in error ? error.status : undefined;
  return status === 401 || status === 403 || status === 429;
}

export type SyncResult = {
  /** Works given a new embedding. */
  embedded: number;
  failed: number;
  /** Stale works not tried, left for the next run: over `limit`, or after the AI refused. */
  left: number;
  /** Stale works not sent because their owner has not accepted the current rules. */
  withheld: number;
  /** Why the run stopped early, when the AI refused the account. */
  refused?: string;
  costUsd: number;
};

type Admin = Pick<SupabaseClient, "rpc" | "from" | "storage">;

/**
 * Embeds up to `limit` works whose embedding is missing or stale, one at a time. A work that fails (picture missing,
 * AI error) is counted and left for a later run; one the AI refuses for the whole account ends the run. Throws only
 * when the works, their owners or the embeddings cannot be read.
 */
export async function syncEmbeddings({
  supabase,
  embed,
  limit,
}: {
  supabase: Admin;
  embed: (input: EmbedInput) => Promise<Embedding>;
  limit: number;
}): Promise<SyncResult> {
  const [works, owners, sections, mediums, made] = await Promise.all([
    readAll<PublishedRow>((from, to) =>
      supabase.rpc("list_public_artworks").order("code").range(from, to),
    ),
    readAll<OwnedWork>((from, to) =>
      supabase
        .from("artworks")
        .select("code, owner_id, owner:profiles!owner_id(role, status, rules_version)")
        .eq("status", "approved")
        .order("code")
        .range(from, to),
    ),
    supabase.from("themes").select("id, label"),
    supabase.from("mediums").select("id, label"),
    readAll<{ code: string; source_hash: string }>((from, to) =>
      supabase.from("artwork_embeddings").select("code, source_hash").order("code").range(from, to),
    ),
  ]);
  for (const r of [works, owners, sections, mediums, made]) if (r.error) throw new Error(r.error.message);

  const names = (rows: { id: string; label: string }[] | null) => new Map((rows ?? []).map((r) => [r.id, r.label]));
  const stale = staleSources(
    toSources(works.data ?? [], names(sections.data), names(mediums.data)),
    made.data ?? [],
  );

  const consented = consentedCodes(owners.data ?? []);
  const ready = stale.filter((w) => consented.has(w.code));

  const result: SyncResult = {
    embedded: 0,
    failed: 0,
    left: ready.length,
    withheld: stale.length - ready.length,
    costUsd: 0,
  };
  for (const work of pick(ready, limit)) {
    result.left--;
    try {
      const { data: file, error } = await supabase.storage.from("artworks").download(work.texturePath);
      if (error || !file) throw new Error(`picture: ${error?.message ?? "missing"}`);
      const jpeg = await sharp(new Uint8Array(await file.arrayBuffer())).jpeg({ quality: 85 }).toBuffer();
      const embedding = await embed({ text: embeddingText(work), jpeg: new Uint8Array(jpeg) });
      result.costUsd += embedding.costUsd;
      const { error: saveError } = await supabase.from("artwork_embeddings").upsert({
        code: work.code,
        model: EMBEDDING_MODEL,
        source_hash: sourceHash(work),
        embedding: JSON.stringify(embedding.values),
        embedded_at: new Date().toISOString(),
      });
      if (saveError) throw new Error(`save: ${saveError.message}`);
      result.embedded++;
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      result.failed++;
      console.error(JSON.stringify({ embedding: work.code, error: message }));
      if (refusesAccount(e)) {
        result.refused = message;
        break;
      }
    }
  }
  return result;
}
