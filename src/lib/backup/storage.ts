/**
 * M13 (DB.7): backing up the files in Supabase Storage, which the nightly database dump does not hold: artworks'
 * pictures, drawing-process photos, students' own voice recordings and admins' narrations.
 *
 * Pure logic, shared by scripts/backup-storage.mts and scripts/restore-storage.mts (both run by Node directly, so this
 * file imports nothing through the "@/..." alias). Storage has no "list everything" call: list() returns one folder
 * level, at most `limit` entries at a time, and a sub-folder comes back as an entry without an id.
 */

/** One entry of storage.from(bucket).list(): a file has an id and metadata, a folder has neither. */
export type ListEntry = {
  name: string;
  id: string | null;
  metadata?: { size?: number; mimetype?: string } | null;
};

/** One page of one folder level, as storage.from(bucket).list(prefix, { limit, offset }) gives it. */
export type ListPage = (prefix: string, offset: number) => Promise<ListEntry[]>;

/** A file in the backup: where it lives, how big it is and what it is, so a restore can upload it as it was. */
export type StoredFile = { bucket: string; path: string; size: number; contentType: string };

/** What the backup writes next to the files: every file, by bucket, for the restore and for checking the backup. */
export type Manifest = { createdAt: string; project: string; buckets: string[]; files: StoredFile[] };

/** Storage's own page size for list(); asking for more still returns at most this many. */
export const PAGE_SIZE = 1000;

/** Buckets the site cannot work without: a backup missing one of them is broken, not just empty. */
export const REQUIRED_BUCKETS = ["artworks", "originals"] as const;

/**
 * Every file under `prefix` in one bucket, sub-folders included, in a stable order. Pages through each level until a
 * page comes back short, so a folder with more than PAGE_SIZE entries is still read whole.
 */
export async function listFiles(bucket: string, listPage: ListPage, prefix = ""): Promise<StoredFile[]> {
  const files: StoredFile[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const page = await listPage(prefix, offset);
    for (const entry of page) {
      // Supabase keeps a placeholder in folders that were made empty; it is not a file of the site.
      if (entry.name === ".emptyFolderPlaceholder") continue;
      const path = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.id === null) files.push(...(await listFiles(bucket, listPage, path)));
      else
        files.push({
          bucket,
          path,
          size: entry.metadata?.size ?? 0,
          contentType: entry.metadata?.mimetype ?? "application/octet-stream",
        });
    }
    if (page.length < PAGE_SIZE) break;
  }
  return files.sort((a, b) => a.path.localeCompare(b.path));
}

/**
 * Where a file goes on disk inside the backup folder: `<bucket>/<path>`. Refuses a path that would leave that folder
 * (".." or an absolute path), since a restore reads these names back from a file anyone with the passphrase could edit.
 */
export function localPath(file: Pick<StoredFile, "bucket" | "path">): string {
  const parts = [file.bucket, ...file.path.split("/")];
  if (file.path.startsWith("/") || parts.some((part) => part === "" || part === "." || part === "..")) {
    throw new Error(`Unsafe path in the backup: ${file.bucket}/${file.path}`);
  }
  return parts.join("/");
}

/** Files and bytes per bucket, for the log of a backup or a restore. */
export function summarize(files: readonly StoredFile[]): { bucket: string; files: number; bytes: number }[] {
  const byBucket = new Map<string, { files: number; bytes: number }>();
  for (const file of files) {
    const row = byBucket.get(file.bucket) ?? { files: 0, bytes: 0 };
    row.files += 1;
    row.bytes += file.size;
    byBucket.set(file.bucket, row);
  }
  return [...byBucket].map(([bucket, row]) => ({ bucket, ...row })).sort((a, b) => a.bucket.localeCompare(b.bucket));
}

/**
 * Why a backup cannot be trusted, or null when it looks whole: a required bucket missing from the project or empty
 * (the wrong project, or a key that cannot read it), or files that could not be downloaded.
 */
export function backupProblem(buckets: readonly string[], files: readonly StoredFile[], failed: number): string | null {
  const missing = REQUIRED_BUCKETS.filter((bucket) => !buckets.includes(bucket));
  if (missing.length) return `bucket ${missing.join(", ")} not found: wrong project, or schema.sql has not run`;
  const empty = REQUIRED_BUCKETS.filter((bucket) => !files.some((file) => file.bucket === bucket));
  if (empty.length) return `bucket ${empty.join(", ")} is empty: wrong project, or the key cannot read it`;
  if (failed > 0) return `${failed} file(s) could not be downloaded`;
  return null;
}

/** What the restored database says is still to be kept: read by scripts/restore-storage.mts. */
export type Kept = {
  works: {
    id: string;
    code: string;
    owner_id: string | null;
    status: string;
    original_path: string | null;
    display_path: string | null;
  }[];
  /** Accounts that are locked: their public pictures are deleted until they are unlocked. */
  lockedOwners: ReadonlySet<string>;
  /** Audio files in use (narrations.audio_path). */
  narrationAudio: ReadonlySet<string>;
};

/**
 * The files a restore may put back: never a removed work's or a deleted account's, which a backup up to 90 days old
 * still holds, nor public pictures of a work that is not on show. Buckets without works (`sections`) are kept whole.
 */
export function restorable(files: readonly StoredFile[], kept: Kept): StoredFile[] {
  const originals = new Set<string>();
  const shown = new Set<string>();
  const folderOf = (path: string) => path.slice(0, path.lastIndexOf("/"));
  for (const work of kept.works) {
    if (work.status === "removed") continue;
    if (work.original_path) originals.add(folderOf(work.original_path));
    if (work.status !== "approved" || !work.display_path) continue;
    if (!work.owner_id || !kept.lockedOwners.has(work.owner_id)) shown.add(folderOf(work.display_path));
  }
  return files.filter((file) => {
    if (file.bucket === "originals") return originals.has(folderOf(file.path));
    if (file.bucket === "artworks") return shown.has(folderOf(file.path));
    if (file.bucket === "narrations") return kept.narrationAudio.has(file.path);
    return true;
  });
}
