import type { SupabaseClient } from "@supabase/supabase-js";

/** Every file under a folder of a bucket, however deep (storage lists one level at a time). */
export async function listFiles(
  client: Pick<SupabaseClient, "storage">,
  bucket: string,
  prefix: string,
): Promise<{ files: string[] } | { error: { message: string } }> {
  const files: string[] = [];
  const folders = [prefix];
  while (folders.length > 0) {
    const folder = folders.pop()!;
    const { data, error } = await client.storage.from(bucket).list(folder, { limit: 1000 });
    if (error) return { error };
    for (const entry of data ?? []) {
      // Folders have no id; files do.
      if (entry.id === null) folders.push(`${folder}/${entry.name}`);
      else files.push(`${folder}/${entry.name}`);
    }
  }
  return { files };
}
