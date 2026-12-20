import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { EMBEDDING_DIMENSIONS, EMBEDDING_MODEL, type EmbedInput, type Embedding } from "../ai/embedding.ts";
import type { PublishedRow } from "./published.ts";

/**
 * Keeps one embedding per work on show (P4.8, table artwork_embeddings in supabase/schema.sql), for "Tranh tương tự"
 * on a work's page. Made from the work's 1024 px picture and its words; a work is embedded again when either changes
 * (its source hash no longer matches), and a work no longer on show is simply never suggested (similar_artworks()).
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

export type SyncResult = {
  /** Works given a new embedding. */
  embedded: number;
  failed: number;
  /** Stale works left for the next run (over `limit`). */
  left: number;
  costUsd: number;
};

type Admin = Pick<SupabaseClient, "rpc" | "from" | "storage">;

/**
 * Embeds up to `limit` works whose embedding is missing or stale, one at a time. A work that fails (picture missing,
 * AI error) is counted and left for the next run. Throws only when the list of works or embeddings cannot be read.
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
  const [works, sections, mediums, made] = await Promise.all([
    supabase.rpc("list_public_artworks"),
    supabase.from("themes").select("id, label"),
    supabase.from("mediums").select("id, label"),
    supabase.from("artwork_embeddings").select("code, source_hash"),
  ]);
  for (const r of [works, sections, mediums, made]) if (r.error) throw new Error(r.error.message);

  const names = (rows: { id: string; label: string }[] | null) => new Map((rows ?? []).map((r) => [r.id, r.label]));
  const stale = staleSources(
    toSources((works.data ?? []) as PublishedRow[], names(sections.data), names(mediums.data)),
    (made.data ?? []) as { code: string; source_hash: string }[],
  );

  const result: SyncResult = { embedded: 0, failed: 0, left: Math.max(stale.length - limit, 0), costUsd: 0 };
  for (const work of stale.slice(0, limit)) {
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
      result.failed++;
      console.error(JSON.stringify({ embedding: work.code, error: e instanceof Error ? e.message : String(e) }));
    }
  }
  return result;
}
